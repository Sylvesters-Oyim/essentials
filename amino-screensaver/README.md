# Amino acid screensaver

The 20 amino acids as a screensaver you can learn from. Linux, Windows and macOS.

Each amino acid gets one slide, about 45 seconds, that fills in as you watch:

- **The 3D molecule**, turning slowly. It pauses face-on while the amino group,
  carboxyl group and side chain are labelled.
- **The 2D structure**, with the side chain in colour, and what that side chain does.
- **The numbers:** hydropathy, mass, charge, isoelectric point, how common it is and
  its codons, with one reason it matters in medicine.

After each family, all 20 appear together in one chart, grouped as nonpolar,
nonpolar aromatic, polar aromatic, polar uncharged and polar charged.

To just look at it, open `app/index.html` in a browser. Right and left arrows change
slide, space pauses, `O` shows the full chart. `?start=W`, `?start=chart` and
`?speed=2` work in the address.

## Install

**Linux (GNOME)**

```
./linux/screensaver.py --window        # preview
./linux/screensaver.py --install -m 5  # show after 5 idle minutes
./linux/screensaver.py --uninstall
```

Needs GTK and WebKit (`sudo apt install python3-gi gir1.2-webkit2-4.1`). GNOME no
longer supports screensavers, so a small background script watches the idle time.
It stays away while a video or call is keeping the screen awake. If GNOME is set
to blank the screen sooner, GNOME wins. Keep this folder where it is after
installing.

Closing it locks the computer, so you type your password to get back in. Add
`--no-lock` to `--install` if you would rather it did not.

**Windows 10 and 11**

Run `windows\install.bat`, or `windows\install.bat 10` for 10 minutes. It builds a
real `.scr` with the compiler already in Windows and shows the page in Edge. After
that it is in the normal Screen Saver Settings window. `windows\uninstall.bat`
removes it.

**macOS 13 or later**

```
xcode-select --install   # once, if you do not have it
./macos/install.sh
```

Then choose *Amino Acids* in System Settings > Screen Saver.

On Windows and macOS the installer also turns on asking for the password when the
screensaver closes. Both are normal settings you can turn off again: *Screen Saver
Settings* on Windows, *Lock Screen* in System Settings on macOS.

## Where the content comes from

- **Structures:** PubChem 2D and 3D records. `build_data.py` converts them from the
  neutral form to the main form at pH 7.4, then checks mass, valence, charge, bond
  lengths, atom clashes and that every chiral one is the L-form.
- **Hydropathy:** Kyte and Doolittle, 1982.
- **pI and pKa:** standard textbook values for the free amino acids. Inside a
  protein they shift.
- **In proteins:** approximate share of residues in UniProtKB/Swiss-Prot.
- **Histidine** is grouped as charged, as on most charts, but its side chain is only
  about 4% protonated at pH 7.4. The slides say so.

All the text is in `app/facts.js`.

The typeface is Inter, under the SIL Open Font License (`app/fonts/OFL.txt`).
