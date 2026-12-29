#!/usr/bin/python3
"""Amino acid screensaver for GNOME (Wayland or X11).

    ./screensaver.py                 show it now, fullscreen; any input closes it
    ./screensaver.py --window        preview in a normal window
    ./screensaver.py --watch [-m 5]  wait in the background, show after 5 idle minutes
    ./screensaver.py --install [-m 5]   start --watch now and at every login
    ./screensaver.py --uninstall
"""
import argparse, os, signal, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
NAME = "amino-screensaver"
CONFIG = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
ENTRY = CONFIG / "autostart" / f"{NAME}.desktop"
PIDFILE = Path(os.environ.get("XDG_RUNTIME_DIR") or "/tmp") / f"{NAME}.pid"


def show(windowed, query):
    import gi
    gi.require_version("Gdk", "3.0")
    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import Gdk, Gtk, WebKit2

    opened = time.monotonic()
    first = {}

    def leave(_w, event):
        # The window appearing under the pointer sends events of its own: wait a
        # moment, then ask for a real movement rather than a nudged desk.
        if time.monotonic() - opened < 1:
            return True
        if event.type == Gdk.EventType.MOTION_NOTIFY:
            x, y = first.setdefault("at", (event.x_root, event.y_root))
            if abs(event.x_root - x) + abs(event.y_root - y) < 12:
                return True
        Gtk.main_quit()
        return True

    def window(monitor, with_show):
        win = Gtk.Window(title="Amino acids")
        win.override_background_color(Gtk.StateFlags.NORMAL, Gdk.RGBA(0, 0, 0, 1))
        if with_show:
            view = WebKit2.WebView()
            view.set_background_color(Gdk.RGBA(0, 0, 0, 1))
            s = view.get_settings()
            s.set_enable_webgl(True)
            s.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.ALWAYS)
            view.connect("context-menu", lambda *_: True)
            view.load_uri((HERE.parent / "app" / "index.html").as_uri() + ("?" + query if query else ""))
            win.add(view)
        win.connect("destroy", Gtk.main_quit)
        if windowed:
            win.set_default_size(1280, 720)
        else:
            win.add_events(Gdk.EventMask.POINTER_MOTION_MASK | Gdk.EventMask.BUTTON_PRESS_MASK
                           | Gdk.EventMask.KEY_PRESS_MASK | Gdk.EventMask.SCROLL_MASK
                           | Gdk.EventMask.TOUCH_MASK)
            target = win.get_child() or win
            win.connect("key-press-event", leave)
            for sig in ("motion-notify-event", "button-press-event", "scroll-event", "touch-event"):
                target.connect(sig, leave)
            win.set_keep_above(True)
            win.fullscreen_on_monitor(Gdk.Screen.get_default(), monitor)
        win.show_all()
        if not windowed:
            blank = Gdk.Cursor.new_for_display(win.get_display(), Gdk.CursorType.BLANK_CURSOR)
            win.get_window().set_cursor(blank)
        return win

    display = Gdk.Display.get_default()
    main = next((i for i in range(display.get_n_monitors())
                 if display.get_monitor(i).is_primary()), 0)
    # Other monitors go black: one animated screen is enough for integrated graphics.
    keep = [] if windowed else [window(i, False) for i in range(display.get_n_monitors()) if i != main]
    keep.append(window(main, True))
    signal.signal(signal.SIGTERM, signal.SIG_DFL)
    Gtk.main()


def watch(minutes):
    from gi.repository import Gio, GLib
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)

    def ask(dest, path, iface, method, args=None):
        return bus.call_sync(dest, path, iface, method, args, None, 0, 2000, None).unpack()[0]

    def idle_ms():
        return ask("org.gnome.Mutter.IdleMonitor", "/org/gnome/Mutter/IdleMonitor/Core",
                   "org.gnome.Mutter.IdleMonitor", "GetIdletime")

    def busy():
        """True while the screen is locked, or an app (a video, a call) holds it awake."""
        try:
            return (ask("org.gnome.ScreenSaver", "/org/gnome/ScreenSaver",
                        "org.gnome.ScreenSaver", "GetActive")
                    or ask("org.gnome.SessionManager", "/org/gnome/SessionManager",
                           "org.gnome.SessionManager", "IsInhibited", GLib.Variant("(u)", (8,))))
        except GLib.Error:
            return False

    idle_ms()                               # fail now, loudly, if this is not GNOME
    PIDFILE.write_text(str(os.getpid()))
    limit = minutes * 60_000
    while True:
        try:
            left = limit - idle_ms()
            if left <= 0 and not busy():
                subprocess.run([sys.executable, str(HERE / "screensaver.py")])
                left = limit
        except GLib.Error as e:             # GNOME Shell restarting, or the session ending
            print(e, file=sys.stderr)
            if bus.is_closed():
                return
            left = 0
        time.sleep(min(max(left / 1000, 5), 60))


def running():
    """The watcher's pid, only if that pid really is our watcher."""
    try:
        pid = int(PIDFILE.read_text())
        cmd = Path(f"/proc/{pid}/cmdline").read_bytes()
        return pid if b"screensaver.py" in cmd and b"--watch" in cmd else None
    except (OSError, ValueError):
        return None


def stop():
    if pid := running():
        os.kill(pid, signal.SIGTERM)
    PIDFILE.unlink(missing_ok=True)


def install(minutes):
    stop()
    ENTRY.parent.mkdir(parents=True, exist_ok=True)
    script = str(HERE / "screensaver.py")
    ENTRY.write_text("[Desktop Entry]\nType=Application\nName=Amino acid screensaver\n"
                     f'Exec=/usr/bin/python3 "{script}" --watch -m {minutes:g}\n'
                     "OnlyShowIn=GNOME;\nX-GNOME-Autostart-enabled=true\n")
    subprocess.Popen(["/usr/bin/python3", script, "--watch", "-m", f"{minutes:g}"],
                     start_new_session=True, stdin=subprocess.DEVNULL,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"Installed. It appears after {minutes:g} idle minutes, now and after every login.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = p.add_mutually_exclusive_group()
    for flag in ("window", "watch", "install", "uninstall"):
        g.add_argument(f"--{flag}", action="store_true")
    p.add_argument("-m", "--minutes", type=float, default=5)
    p.add_argument("--query", default="", help="e.g. start=W or start=chart&speed=2")
    a = p.parse_args()
    if a.minutes <= 0:
        p.error("minutes must be more than 0")
    if a.install:
        install(a.minutes)
    elif a.uninstall:
        stop()
        ENTRY.unlink(missing_ok=True)
        print("Removed.")
    elif a.watch:
        watch(a.minutes)
    else:
        show(a.window, a.query)


if __name__ == "__main__":
    main()
