# Atari 800 memory guide: installed motherboard evidence

The app already uses [Evan-Amos's guide-installed motherboard photograph](https://commons.wikimedia.org/wiki/File:Atari-800-Motherboard-Flat-Top.jpg) (public domain as released by its author). The original 3420 × 4590 JPEG was pinned rather than treating dark pixel patterns in the app-size image as measurements. This is **not** the separate Dale Mahalko bare-board specimen. The source frame is equivalent to the app's 500 × 671 photo frame within rounding.

The exact app donor shows **four visible receptacles**, not five: from the rear lip toward the keyboard, three green RAM sockets followed by the darker ROM/OS socket closest to the keyboard. The Atari owner's guide and field manual agree on the slot roles and identify the OS connector as J107. The CPU connector is not exposed as a fifth user-visible slot in this installed guide. No individual J102–J104 identifiers are extrapolated onto this image.

On the green rows an optical intensity signature recovers 22 stations on each side of each throat; on the darker ROM row a warm metal contrast signature gives the two 22-position runs. All 176 positions repeated across three vertical band offsets. Maximum RAM band drift is 0.146 app-frame px, and the wider ROM signal has up to 2.193 px drift; paired station positions across the two ROM rows differ by at most 1.32 px. The detector deliberately records stations, not physical terminal widths, bore heights, explicit pin labels, or electrical continuity.

The candidate replaces the generic four equally styled slot proxies with three turquoise and one dark receptacle, and the photographed guide rails around the slot area. Measured stations become inset, static body markers with proxy heights. The lower shell and lid, cartridge cutouts, and alternate detached board views are untouched. There is still one logical click region and tooltip for the bank; rendered marker/guide detail does not intercept picking. This optical recreation is not a validated physical cage fit or assembled cards model.

Regenerate the JSON from the original Wikimedia full-size JPEG:

`python tools/measure_atari800_installed_guide.py motherboard-native.jpg > docs/pcb-evidence/atari800-installed-guide.json`

The placement values in the runtime module are checked against this evidence by `node --test tests/test_atari800_installed_guide.cjs`.
