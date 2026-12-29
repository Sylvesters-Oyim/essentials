// Windows screensaver host. Shows app\index.html fullscreen in Microsoft Edge
// (part of Windows 10 and 11) and closes it on any input.
// install.bat compiles this with the C# compiler that ships with Windows, so it
// stays within C# 5 and needs no downloads.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class AminoAcids
{
    [StructLayout(LayoutKind.Sequential)]
    struct LastInput { public uint Size; public uint Time; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput info);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    // A job object makes Windows close Edge with us, even if we are killed.
    [StructLayout(LayoutKind.Sequential)]
    struct JobLimits
    {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr MinWorkingSet, MaxWorkingSet;
        public uint ActiveProcesses;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
        public ulong Io1, Io2, Io3, Io4, Io5, Io6;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }
    const uint KillOnClose = 0x2000;
    const int ExtendedLimits = 9;
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref JobLimits info, int size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

    [STAThread]
    static void Main(string[] args)
    {
        // Windows calls: /s = show, /c[:hwnd] = settings, /p hwnd = thumbnail.
        string mode = args.Length > 0 ? args[0].ToLowerInvariant() : "/c";
        if (mode.StartsWith("/p")) return;
        if (!mode.StartsWith("/s"))
        {
            MessageBox.Show("Nothing to configure.\n\nSet the waiting time in the Screen Saver Settings window.",
                            "Amino acids", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        bool first;
        using (new Mutex(true, "AminoAcidsScreensaver", out first))
            if (first) Show();
    }

    static string FindBrowser()
    {
        foreach (string exe in new[] { "msedge.exe", "chrome.exe" })
            foreach (RegistryKey root in new[] { Registry.LocalMachine, Registry.CurrentUser })
                using (RegistryKey key = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe))
                {
                    string path = key == null ? null : key.GetValue(null) as string;
                    if (path != null && File.Exists(path.Trim('"'))) return path.Trim('"');
                }
        return null;
    }

    static void Show()
    {
        SetProcessDPIAware();
        string home = AppDomain.CurrentDomain.BaseDirectory;
        string browser = FindBrowser();
        if (browser == null) return;

        // Black out every screen first: no white flash while Edge starts, and the
        // other monitors stay dark.
        List<Form> covers = new List<Form>();
        foreach (Screen screen in Screen.AllScreens)
        {
            Form f = new Form();
            f.FormBorderStyle = FormBorderStyle.None;
            f.StartPosition = FormStartPosition.Manual;
            f.BackColor = Color.Black;
            f.ShowInTaskbar = false;
            f.Bounds = screen.Bounds;
            f.TopMost = !screen.Primary;
            f.Show();
            covers.Add(f);
        }
        Cursor.Hide();

        string page = new Uri(Path.Combine(home, @"app\index.html")).AbsoluteUri;
        ProcessStartInfo info = new ProcessStartInfo(browser,
            "--kiosk \"" + page + "\" --edge-kiosk-type=fullscreen --no-first-run --no-default-browser-check"
            + " --disable-sync --user-data-dir=\"" + Path.Combine(home, "profile") + "\"");
        info.UseShellExecute = false;

        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        JobLimits limits = new JobLimits();
        limits.Flags = KillOnClose;
        SetInformationJobObject(job, ExtendedLimits, ref limits, Marshal.SizeOf(typeof(JobLimits)));
        Process edge = Process.Start(info);
        AssignProcessToJobObject(job, edge.Handle);

        // Edge owns the keyboard and mouse, so watch system-wide input instead.
        Stopwatch shown = Stopwatch.StartNew();
        uint seen = InputTime();
        Point origin = Cursor.Position, last = origin;
        System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
        timer.Interval = 50;
        timer.Tick += delegate
        {
            uint now = InputTime();
            Point at = Cursor.Position;
            if (shown.ElapsedMilliseconds < 1000) { seen = now; origin = last = at; return; }
            bool pressed = now != seen && at == last;                       // key, click or wheel
            bool moved = Math.Abs(at.X - origin.X) + Math.Abs(at.Y - origin.Y) > 12;  // not just a nudged desk
            seen = now;
            last = at;
            if (pressed || moved) Application.Exit();
        };
        timer.Start();
        Application.Run();
        try { if (!edge.HasExited) edge.Kill(); } catch (Exception) { }
        // Returning ends this process, which closes the job and any Edge children.
    }

    static uint InputTime()
    {
        LastInput info = new LastInput();
        info.Size = (uint)Marshal.SizeOf(typeof(LastInput));
        GetLastInputInfo(ref info);
        return info.Time;
    }
}
