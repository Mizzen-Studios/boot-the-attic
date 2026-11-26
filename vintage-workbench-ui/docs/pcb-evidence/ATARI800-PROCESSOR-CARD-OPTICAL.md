# Atari 800 AB612981 processor-card optical exhibit

The installed processor card follows the actual Evan-Amos [Atari 800 CPU card](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-CPU.jpg) (public domain); the exact 960 × 679 working WebP has Git blob `db27ce66033d002cc9fd213279326bccd98a616d`. This is the pictured GTIA/6502B assembly AB612981. The ANTIC, GTIA and 6502B are still the three explanatory hotspots. The optical fitted-set addition has four correctly ordered DIP support packages Z301–Z304, 19 visible axial resistor/capacitor/diode packages and one visible trimmer body (24 additions, 27 rendered bodies including the three processor hotspots). The visible component bounds are hand-picked in the photo frame; leads, heights, labels for unnamed axial parts, and the board shape are display approximations. Visible J101 fingers reuse 28 photographed contours from the prior repeatable landmark study, with rough rendered widths.

The faint front trace layer is an appearance-only binary mask made from board-colour-restricted bright ridges at three scales. The app does not ship RGB photo data in this layer. Automated rejection of occluded, connector and conspicuous silkscreen regions reduces false shapes but does not guarantee each retained shape is copper; faint, obscured and rear tracks are omitted. The 8,294 foreground pixels are not a number of physical tracks, nets or verified connections. The scene clips the result to the raised PCB shape and does not let it intercept clicks or touches. No Sams artwork is incorporated.

Reproduce with the pinned original WebP, whose directory must also contain `j101-optical-proof.json` generated with the existing `extract_atari800_cpu_contacts.py` tool:

```sh
python tools/pack_atari800_cpu_optical.py /path/to/atari-cpu.webp src/atari800-cpu-optical-data.mjs --preview /tmp/atari-cpu-proof.png
node --test tests/test_atari800_cpu_optical.cjs tests/test_atari800_ram_optical.cjs tests/test_atari800_installed_guide.cjs
```

Unresolved: original underside of this same specimen, protected copper under fitted parts, physical board stackup, installed processor-card clearances and the other motherboard/card populations. Keep this a donor-based fitted appearance study, not a complete reconstruction of every Atari 800 card.

The processor packages now show distinct raised sockets and bent contact shoulders. The trimmer shows the two visible front lugs and the opposing strap as separate metal fittings at measured donor-picture centres. Socket heights, lead section and backside clearance remain approximations; the lugs are not a pinout or connectivity claim.
