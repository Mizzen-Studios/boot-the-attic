# PCB reconstruction source audit

**Status: 0 of 7 systems verified as complete.** The current teardown is an illustrative cutaway. It is suitable for locating the major parts it labels, not for learning exact routing, fault-finding, or inferring that an unmodeled part does not exist. Photo-derived path bundles are not verified electrical nets. Do not publish new approximations as a completed reconstruction.

## The seven targets

| Target | Evidence examined | What prevents exact reconstruction today |
|---|---|---|
| NES-001, NES-CPU-07 | [Evan-Amos populated board](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg), [revision component map](https://boardmaps.silvestron.com/nintendo-entertainment-system/NES-CPU-07), [research reconstruction and source breakdown](https://6502.dbhq.uk/machines/nes/) | The named reconstruction combines other revisions' board geometry and electrical drawings with CPU-07 parts. Do not transplant a CPU-10 scan or CPU-11 layout. Need registered CPU-07 bare copper on both sides, modulator and front-panel PCB evidence, dimensions and fitted parts. |
| Game Boy DMG-001, DMG-CPU-04 and DMG-LCD-06 | [Same-configuration hardware survey](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html), [Gekkio's traces and schematics](https://github.com/Gekkio/gb-schematics), [Natalie's board scans](https://github.com/nataliethenerd/boardscans) | CPU-06 artwork is not CPU-04 artwork. LCD-06 documentation helps validate electrical connections but not automatically all physical routes and placements. Need CPU-04 copper, exact LCD artwork and the fitted power board and headphone board. A separately identified CPU-06 specimen is a candidate if changing the exhibited revision, not a drop-in substitution. |
| Commodore 64, ASSY 250407 Rev. B | [Photographed specimen](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg), [bwack placement and copper candidate](https://github.com/bwack/C64-250407-Replica-KiCad), [DIY Chris independent scan-based recreation](https://diychris.com/commodore-64-replica-250407-04/) | Strong lead for both copper sides and fitted parts. Before import, align the exact artwork and manufacturing variant to the original on both sides, reconcile documented replica changes and the fitted jumpers/parts, and check modulator internals, shielding and exact package dimensions. Keep the two replicas distinct; respect the source-specific terms for redistribution. |
| ZX Spectrum 48K, Issue 4B | [Issue 4A/4B schematics](https://www.spectrumforeveryone.com/technical/zx-spectrum-pcb-schematics-layout/), [Ian Bremner's Issue 4B KiCad](https://github.com/iansbremner/ZX-Spectrum-Issue-4B-KiCAD), [author's footprint caveat](https://8bithardware.wixsite.com/website/product-page/zx-spectrum-issue-4b-kicad) | A candidate exists for the exact named issue, not a verified copy of an original. The author flags footprint uncertainty, especially around the coil and modulator. Need measured footprints and original two-sided registered artwork/comparison, fitted BOM and reuse permission before bundling CAD-derived assets. |
| IBM PC 5150, 16–64 KB planar | [IBM August 1981 Technical Reference](https://www.minuszerodegrees.net/manuals/IBM/IBM_5150_Technical_Reference_6025005_AUG81.pdf), [photographed planar](https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg), [MTM PC-Retro documentation](https://www.mtmscientific.com/pc-retro.html) | Schematic and placement drawings are not routing artwork. The later 64–256 KB board and PC-Retro 1982-derived kit are not interchangeable with the 16–64 KB planar. Need exact planar artwork and a defined specimen for installed cards, disk electronics and PSU. |
| Atari 800, motherboard, GTIA CPU and 16 KiB RAM cards | [Atari Field Service Manual](https://www.atariverse.com/files/technical/Atari%20400-800%20Field%20Service%20Manual%20%28Updated%29.pdf), [original populated board](https://commons.wikimedia.org/wiki/File:Atari-800-Motherboard-Flat-Top.jpg) | Lock to one actual board set and artwork revisions rather than treating all Atari 800 cards as interchangeable. Need bare copper/drills on each board, inspection under shields, and the matching personality ROM and power board as well as CPU and RAM cards. |
| Atari 2600A, NTSC four-switch Rev. 16 | [Atari Field Service Manual](https://www.atarimania.com/2600/files/vcs_domestic_field_service_manual.pdf), [populated board](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg) | Rev. 16+ schematic and silk placement help but do not prove every physical track or RF assembly detail. Need matched original populated and bare sides, drill and copper artwork, fitted component measurements and the shielded RF area. Do not substitute a six-switch or Junior layout. |

These are evidence and gaps identified in the current search, not a claim that no other scans exist. No replica files were imported or redistributed in this audit.

## Online source intake (25 November 2026)

Online sources contain enough to begin registered geometry work, but these four leads are not interchangeable with verified originals:

- **NES:** ArcadeTV publishes stripped [component-side](https://consolemods.org/wiki/index.php?title=File:NES-CPU-09_NTSC_UPPER_STRIPPED_PCB_SCAN_ATV.tif&oldid=97535) (4,860 × 3,048) and [solder-side](https://consolemods.org/wiki/index.php?title=File:NES-CPU-09_NTSC_BOTTOM_STRIPPED_PCB_SCAN_ATV.tif&oldid=97534) (4,792 × 2,996) TIFFs, alongside unpopulated views in the [same archive](https://consolemods.org/wiki/Category:PCB_Strip_Club). This is a materially better starting point for **NES-CPU-09**, not missing copper for CPU-07. Register both sides on through-hole centers; compare both against unstripped captures for scan damage. Pair with a populated CPU-09 specimen, matching schematic and matching RF/front-panel assemblies before proposing a named revision change. Do not use the OpenTendo design as original artwork: its author explicitly documents modifications.
- **Game Boy:** The [DMG-CPU-04 + DMG-LCD-06 component map](https://boardmaps.silvestron.com/nintendo-game-boy/DMG-01) identifies fits on the currently exhibited configuration, including LCD jumpers and jack-board parts. It is a placement and identity cross-check, not a trace source. For the alternative [G24364283 CPU-06 specimen](https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html), Gekkio's [pinned SVG](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-CPU-06/DMG-CPU-06.svg) (blob `581422f9d7203a4a69caaee05210652d2eea80e0`) has 102 vector path elements; this is **not** a trace count. Compare the vectors against the CPU-06 scan sets from [Natalie](https://github.com/nataliethenerd/boardscans/tree/main/DMG-CPU-06) and [ArcadeTV](https://consolemods.org/wiki/Category:PCB_Strip_Club). ArcadeTV’s scans were the basis of Gekkio’s drawing, so only Natalie’s separate scans provide independent geometry comparison. Verify LCD-06, Type A3 and JACK 03 separately. Do not transplant CPU-06 vectors to CPU-04.
- **ZX Spectrum:** Read Ian Bremner's [pinned Issue 4 schematic export](https://github.com/iansbremner/ZX-Spectrum-Issue-4B-KiCAD/blob/f011802faa84f648caadfcc677cacde6a33d442b/Issue%204.net) (blob `419b570eb0cfbe0b7ecb133aebe3df2ffae4c6b7`): 200 component records, 159 nets, 886 pin-membership records. Those are **candidate CAD counts**, not an OEM BOM or proof of copper geometry. Use the schematic export to check the candidate PCB's extraction and then compare against Sinclair's Issue 4B service drawings and matched original geometry; do not use exports from the same design as the only check.
- **C64:** Pin the [bwack v1.3 CAD](https://github.com/bwack/C64-250407-Replica-KiCad/tree/9bf17bb868248b12fb12210d66be3a37ec4ab832), not the moving branch. The board file is blob `bd4355dc7ec7cf56d472fe21215ea3969cdc7f8f`; the source identifies KU-derived layout work and conditional PAL/NTSC and PLA values. Compare to the original specimen and DIY Chris's donor-derived two-sided artwork, not the latter author's finished replica: that author added vias and changed mask openings. Neither a successful boot nor agreement between replicas proves the original routed geometry.

For the early IBM 5150 planar, Atari 800 board set and Atari 2600A Rev. 16, the online sources examined still supply service drawings and/or populated photos rather than complete layer and drill evidence. An Atari 800XL CAD file and a modern 2600 clone's Gerbers do not fill these gaps. The scan and CAD leads above have not been imported into the renderer. No new teardown is certified or deployed.

### Additional checks for IBM and Atari

- **IBM 5150:** The [16–64 KB keyboard-interface variant report and specimen photo](https://minuszerodegrees.net/patch_wires/patch_wires.htm) distinguish U82 pin 4 connected to +5 V from the later pin-4-to-pin-6 connection. Record the specific specimen and inspect both sides for fitted patch wires and cut traces. Do not infer a unique keyboard net from the capacity silkscreen.
- **Atari 800:** Sections 5.6 and 5.8 and figures 5-23 through 5-28 of [Atari's system service manual](https://www.atariverse.com/files/technical/Atari%20400-800%20Field%20Service%20Manual%20%28Updated%29.pdf) resolve the mounting topology. The bottom cover comes off first. Four nylon clips hold the motherboard to the lower shield, the CPU card locates in the aluminum casting, and the module assembly fastens to the upper cover. A device-specific teardown should expose that assembly rather than attach this board to the generic lower plastic shell. The power sideboard and installed ROM/RAM modules remain part of specimen verification.
- **Atari 2600A:** [Evan-Amos's public-domain solder-side photo](https://commons.wikimedia.org/w/index.php?title=File:Atari-2600-Four-Switch-Motherboard-04.jpg&oldid=1237027265) (4,880 × 3,080, published SHA-1 `054b500baf89986d7d42486aeba556c84b59bb37`) is a registration aid alongside the populated top view, [Atari's Rev. 16+ silkscreen (fig. 2-9) and schematic](https://ru.ifixit.com/Document/RFKgPiMcbvOKomaC/Atari_2600_VCS_Domestic_Field_Service_Manual.pdf). Confirm artwork marks and corresponding holes before treating the photographs as a matched pair. Do not derive scale from JPEG print DPI or infer copper obscured by parts or mask.

## First reproducible geometry input: DMG-CPU-06

From `vintage-workbench-ui/`, run `python tools/extract_dmg_reference.py <upstream.svg> <new-output.svg>` with the pinned Gekkio SVG linked above. The extractor verifies the input SHA-256, strips the externally linked raster, and preserves all 102 path elements and 11 vector groups. Output retains the source's drawing coordinates, paths, grouping, paint and transforms, with attribution. Output is not packaged as an app asset.

The original SVG and generated output were compared element by element; six offline regression tests passed (`python tests/test_extract_dmg_reference.py`). Input SHA-256: `527d2cc66b8b3bf4deea930e731985b27c2767ebc3f3d66facf33c7b7dc7040c`. Reference output SHA-256 with the tested extractor: `80f8a2e2e230e6a66ed5cab59295c4517b34b126b2ac081fb99715e3e93f4b79`.

Remaining: register the drawing views separately to a common physical datum, verify pad, via and mask geometry against independent captures, and validate connectivity and the precise installed components. The SVG includes the author's functional/annotation groups; neither a path nor a group is proof of a unique electrical net. Gekkio also provides a JACK 03 vector lead and documents why the Type A3 power-board routing cannot be inferred from Type A1/A2. [HDR's scan archive](https://github.com/HDR/Nintendo-Scans/tree/main/DMG-LCD-06) lists the correct LCD revision; layer and coverage have not been verified. Neither the existing DMG-CPU-04 exhibit nor the preview changes with this tooling.

### DMG-CPU-06 face isolation

Inspect the [source author's composite preview](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-CPU-06_trace.png) against Natalie's [component side](https://consolemods.org/wiki/File:Game_Boy_DMG-CPU-06_Motherboard_Front.png) and [solder side](https://consolemods.org/wiki/File:Game_Boy_DMG-CPU-06_Motherboard_Back.png). Visible identifiers, component silhouettes, edge fingers and large holes establish which face is which and that the two are presented in their respective photographed orientations. This is a side identification, not a measured alignment.

Append `--view component` or `--view solder` to isolate that face in the offline SVG. It clips in the original drawing coordinates, with the split at SVG x=1950. A path cannot be assigned to one face by ID or first coordinate: 59 of 102 paths have absolute subpath starts both below x=1800 and above x=2100. For example A0 starts at x=650.48, 2562.10, and 620.03; GND has 46 absolute starts. Clipping preserves all contour data and its winding, and leaves group/child translations intact, including the canceling translations on the Analog/SO1 and Analog/SO2 paths. Do not connect subpaths inferred from a shared label.

On pinned input, seven offline tests passed. Inkscape raster exports found a transparent gutter at the cut. Compared to the corresponding crops of the full extraction, fewer than 0.07% of pixels differed per face, with maximum alpha or premultiplied channel difference 10 on a 255-point scale. The unsplit SVG is unchanged. The isolated references deliberately keep source handedness and pixel origin; the next physical step is to mirror the solder-side view into a common datum and fit trusted mounting/drill landmarks against full-resolution independent source images. No measured millimeter alignment or net verification has been performed.

### DMG-LCD-06 electrical baseline

The [DMG-LCD-06 schematic by Gekkio](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-LCD-06/DMG-LCD-06.kicad_sch) is independent of the CPU-board revision, and the LCD-06 is documented in both the CPU-04 exhibit configuration and the CPU-06 candidate specimen. The author measured desoldered parts on this LCD revision. The KiCad file at that commit has Git blob `c4da527f89ac169ab1fa56dba51f01519dd8e9e1` and SHA-256 `a1a049e62d79587bec51eb90954b6319a5fbf912e12a15522f80a12f1232f1c7`. It is CC BY 4.0; the original source and images are not bundled here.

Export it offline with `kicad-cli sch export netlist --format kicadxml -o lcd.xml DMG-LCD-06.kicad_sch`. KiCad 9.0.2 produced **46 schematic component records, 49 distinct conductor groups, 148 unique schematic pins and 5 isolated singleton groups** (one of the singleton symbols is a potentiometer mounting pin). These are counts of schematic records, not a physical BOM or proof of board geometry. KiCad's net codes need not be consecutive. J1–J5 are drawn as wire links with separate pins on each end; preserve the copper/footprint boundaries when doing the bare-board comparison and record how each wire is actually fitted. Map the driver and ribbon pins, test points, button pads and electrical contacts to the right physical boundaries before interpreting any differences.

Use `python3 vintage-workbench-ui/tools/check_pcb_connectivity.py lcd.xml observed.json` with a separately derived physical pin grouping. The checker reports opens, shorts, unmapped and unexpected pins, and rejects duplicate assignments. It does not infer vias, plated holes, or jumper placements. A self-check on this schematic export exercised all 148 pins, and an intentionally injected VDD-to-NC join was rejected. This tests the checker only; the physical observed file has not yet been produced.

[HDR's two-sided scan directory](https://github.com/HDR/Nintendo-Scans/tree/main/DMG-LCD-06) is a geometry lead. The repository's [license](https://github.com/HDR/Nintendo-Scans/blob/main/LICENSE) contains a CC BY-NC-SA 4.0 grant; keep images and derived assets out of the release until the applicable terms are resolved. Inspect for visible vs hidden copper, actual drilled features, markings and fitted links before using the scans for measurement. [Bit 9's Eagle archive](https://gbdev.gg8.se/files/schematics/DMG-bit9/) is discussed by its uploader as a **mainboard** source, not confirmed LCD-06 CAD. The [published license discussion](https://github.com/gbdev/pandocs/issues/401) reports NC/ND terms and a permissive reply in the context of Pan Docs schematic conversion, not a clear license grant for this 3D release. No Eagle geometry or scan data was imported.

### LCD scan intake and registration control

[HDR's pinned LCD-06 scan pair](https://github.com/HDR/Nintendo-Scans/tree/c181db8ce083d82a87febe46b8610e839bf2a2e6/DMG-LCD-06) contains an 89,179,935-byte front JPEG (blob `dac0e50a0af0ce917227c8ecfad00f61aabb4089`) and a 99,504,287-byte back JPEG (blob `2d510cecf2ac7a9bd8889ee414956627dc7a0d44`). The connected GitHub file reader returned metadata but no image bytes for the front at this size. Filenames alone do not establish whether the two images show the same physical specimen or how much copper remains obscured.

The four decoded [ogamespec disassembly images](https://github.com/ogamespec/dmg-lcd/tree/30e76cc5277dfae09a4e0f1502644cd063bebc62/imgstore) do **not** fill this gap. The first photo shows the **DMG LCD-04** marking at full resolution; the second shows the other side assembled with the panel over part of the PCB. The last two show the panel and its driver assemblies, not both sides of a stripped LCD-06. Do not transfer routing or placements from them. Even within LCD-06, [the CPU-04 exhibit counterpart](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html) lists Sharp LH5077 F and LH5076 F, while [the CPU-06 candidate](https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html) lists LH5077 AF and LH5076 AF. Preserve the specimen-specific parts and markings.

The offline `tools/check_pcb_registration.py` checker fits a similarity transform (translation, uniform scale and rotation after explicit reflection) using named landmarks. It requires at least three broadly distributed fit points and two distinct holdout points. Input JSON contains `fit` and `holdout` maps keyed by landmark name, each with `moving` and `fixed` coordinate pairs. Run `python3 vintage-workbench-ui/tools/check_pcb_registration.py landmarks.json --mirror y --max-error 2` for a two-pixel diagnostic limit, not a release tolerance.

On the **LCD-04 control photos only**, three visually matched mounting-hole centres were fitted and two other holes were held out. Centres were estimated from the light opening in the original 2,048-pixel-wide photographs, with one partially shadowed. After explicit y reflection the three fit residuals were 0.75–1.34 px, but the two holdouts differed by **7.37 and 4.14 px**. The two-pixel check correctly rejected the pair. The same test without reflection missed the holdouts by more than 890 px. A good fit on the selected holes therefore does not imply that details elsewhere align. This is a tool/control result, not LCD-06 geometry; no scale in millimetres, laminate thickness, physical connectivity or new assets were inferred.

### DMG JACK 03 pad-group check

The [surveyed CPU-06 candidate G24364283](https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html) has a JACK 03 assembly. Use Gekkio's [donor photograph, SVG and schematic at the pinned revision](https://github.com/Gekkio/gb-schematics/tree/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK), not a visually similar JACK 01/02. The JPEG shows the stripped copper face above a silkscreen-face image already mirrored into approximately the same orientation. Do not flip it again. The SVG traces only the copper face; the photograph is the tracing reference, not an independent geometry check.

Exported KiCad netlist: seven component symbols, 19 pins, nine electrical groups. After rendering the nine SVG paths separately at 1880×760 and preserving the inherited translation, each path covered one four-connected region and no paths overlapped at alpha >127. Sampled visible pad copper, not hole centres. The following coordinates (x,y in the original composite, origin top left) exercise every schematic pin:

| Component | Pad samples in pin order |
|---|---|
| J1 | (842,145), (970,141), (1087,142), (1205,142) |
| J2 | (327,591), (652,229), (471,211), (693,620), (267,217) |
| L1 | (1339,166), (1336,527) |
| L2 | (1487,169), (1483,526) |
| L3 | (1112,300), (1114,650) |
| C1 | (1759,340), (1771,144) |
| C2 | (1636,467), (1612,693) |

Each sample fell in exactly one region. Group membership matched the schematic with no missing or extra pins, opens, or shorts. The two lower jack tabs both belong to GND_OUT; do not merge that with GND across the fitted L3. The switched contact belongs to the jack assembly, not a copper link. Swapping the C1 sample assignments produced two opens and two shorts in the checker; the positive C1 sample is the lower hole in the composite, unlike C2.

This verifies the supplied tracing's topology at the mapped pads, not original-board continuity, exact trace edges, drills, thickness or component packages. The next physical requirements are a scale reference, a registered outline and drill/slot survey, and a populated specimen showing component values, fit and orientation. No image or new 3D asset is bundled with this check.

### C64 replica mask cross-check

Loaded the full [pinned bwack donor board](https://github.com/bwack/C64-250407-Replica-KiCad/blob/9bf17bb868248b12fb12210d66be3a37ec4ab832/250407_.kicad_pcb) (Git blob `bd4355dc7ec7cf56d472fe21215ea3969cdc7f8f`) in KiCad 9.0.2. The replica contains two active copper layers, 6,552 track segments, 574 through vias, 227 footprints and 1,217 pad records. KiCad through-hole stacks can list inactive inner layers; only the board's active stack should contribute physical copper. Preserve all physical pad records: CN3 has six logical IDs and twelve fingers, and CN5 has eight pin IDs but ten physical pads because the two shield tabs use pin 2.

The CN3 footprint assigns F.Mask to its five B.Cu fingers B through F. A footprint-only import would incorrectly show five masked rear fingers. The [released bottom solder-mask Gerber](https://github.com/bwack/C64-250407-Replica-KiCad/blob/9bf17bb868248b12fb12210d66be3a37ec4ab832/gerbers/250407_-B_Mask.gbr) exposes all six through a single filled rectangle. The measured window in CAD coordinates (Gerber y inverted) is x=121.285–149.860 mm and y=50.673–62.103 mm. It contains all six 2.410×8.760 mm pad bounds, with at least 0.700 mm to the window edge. Keep independent layer graphics, not only pad-derived mask openings. This result verifies the replica manufacturing file, **not** an original Rev. B mask. [The separate sanded donor scans](https://diychris.com/commodore-64-replica-250407-04/) can help validate copper but cannot establish original mask. No CAD or Gerber files are bundled.

### C64 offline mesh proof

The pinned replica board is an integration fixture, not artwork for the historical exhibit. Its CAD SHA-256 is `77a929c5f9506e355429bd419ba7c7db1057dd6a577b0631bda4fe4b49c10ed7`. Reproduce the proof with a local, reviewed copy of the file, KiCad 9.0.2's Python binding and Node 24:

```sh
/usr/bin/python3 vintage-workbench-ui/tools/export_pcb_contours.py replica.kicad_pcb contours.json \
  --sha256 77a929c5f9506e355429bd419ba7c7db1057dd6a577b0631bda4fe4b49c10ed7
node vintage-workbench-ui/tools/build_pcb_mesh.mjs contours.json replica.glb
node --test vintage-workbench-ui/tests/test_build_pcb_mesh.mjs
```

The contour export preserves the millimetre-based outline (stored as integer nanometres), profile cutouts and resolved drills, and applies KiCad's polygons for copper and solder mask. Mask coverage is **board surface minus openings**, including independently drawn openings. Both sides have their own meshes. The board is extruded to the donor design's 1.600 mm thickness. Copper and mask are surfaces with tiny display offsets, not claims about plating or mask thickness. KiCad's arc tolerance was 0.005 mm. Native KiCad STEP export was about 73 MB; the native GLB run was killed in this environment at meshing, so the proof triangulates the contours directly, with a polygon area conservation check.

Two contour exports were byte-identical. The source has 12 profile cutouts and 1,751 drill records; Boolean subtraction yields 1,760 distinct body openings after clipping/merging, not one face hole per CAD record. The five meshes contain 554,152 triangles; GLB size 21,774,552 bytes. Independently decoded the generated GLB, verified index ranges and checked three points per cassette finger on both faces (36 sites): copper present and mask absent at each. Confirmed mask outside that window and three empty body openings. Four mesh unit tests and sixteen earlier offline checks passed.

This proves a bare-board 3D export path only. No fitted bodies, component leads, solder, via plating, silkscreen, RF internals, or original-board dimensional verification are included. Neither the donor CAD nor its resulting mesh is in the app or published preview. Do not relabel this replica as OEM or update the exhibit until the reference and asset terms are resolved.

### ZX Spectrum Issue 4B CAD/CAM mismatch

Generated a second bare-board mesh locally from the [pinned Issue 4B recreation](https://github.com/iansbremner/ZX-Spectrum-Issue-4B-KiCAD/tree/f011802faa84f648caadfcc677cacde6a33d442b), CAD blob `68c144f3c4d92588969ac064a42b0014cf633ae1`, SHA-256 `fae744a0c7e91b8d7780d9616b9db05836243805189a62d1e1d1ca0ae9bc0f16`. The contour pipeline emitted 5,111 traces, 904 pad records, 841 pad drills, 429 via drills and five profile cutouts; the GLB has 374,956 triangles across five meshes. Front and rear mask geometry from the pinned fabrication files is byte-identical after removing the one side-identification line; the exported mask areas match each other. KiCad 9.0.2 reported that it was using a best-effort conversion of the legacy filled copper zones. This warrants a separate copper geometry check and is not proof of a match.

The drill audit reads the generated GLB itself and checks centres from a separate KiCad Excellon input. Use with NumPy:

```sh
python3 vintage-workbench-ui/tools/check_pcb_mesh_drills.py zx.glb \
  "Gerbers/Issue 4-PTH.drl" "Gerbers/Issue 4-NPTH.drl"
```

The pinned fabrication files have 1,271 round plated drills, nine straight plated slots and one non-plated drill. **Sixteen of the 1,281 checked centres were blocked by laminate in the CAD-derived mesh**: six round plated drills, all nine legacy slots and one non-plated drill. For example, the plated drill at (56.515, 37.1145) mm in CAD axes has no corresponding CAD pad nearby (closest: TV1.3, about 9.76 mm away). The Ear0 slot has a matching pad centre and nonzero 1×3 mm stored drill size, but the loaded footprint does not classify it as drilled. The commit is titled *Updates to modulator* while the older CAM exports carry their own December 2020 generation date. Do not splice old holes into the newer CAD as if independent references agree. Resolve each slot and the changed footprint locations against original Issue 4B physical evidence. The test checks centres, not the diameter or full extent of an opening.

The checker rejects the Issue 4B candidate's manufacturing comparison; the geometry and third-party source files were not shipped. Four new audit tests, sixteen earlier Python tests and four mesh tests passed.

#### Slot fix and repeat comparison

The initial result above was measured before correcting the exporter. [KiCad 9.0.2 distinguishes drilled circles from general holes](https://sources.debian.org/src/kicad/9.0.2%2Bdfsg-1/pcbnew/pad.h/#L102). The nine `drill oval` entries at Ear0, Mic0 and J7 were dropped by the original circle-only test. The exporter now passes all holes to KiCad's native hole polygon conversion. A native KiCad regression test failed before the fix and now verifies subtraction of both a round hole and a 1×3 mm slot, including both dimensions of the exported slot.

After regenerating the Spectrum GLB, the CAD pad-opening count rose from 841 to 850 and the distinct laminate openings from 1,275 to 1,284. **All nine slots pass the centre check. The seven round-hole mismatches in the modulator area remain** (six plated and one non-plated); no hole was inserted from a disagreeing fabrication layer. The C64 donor built again with byte-identical contours and GLB. This fixes model generation, not the Spectrum donor-data differences or historical authenticity. No mesh was shipped.

#### Spectrum modulator evidence and reverse comparison

Compared all predicted and plotted drill centres both ways, in the native board coordinate system, matching round with round, slot with slot, and plated with plated. With a 0.003 mm matching radius, agreeing centres differ by at most 0.00171 mm. The disagreement is **local**, not a coordinate-system offset: four TV1 holes and one nearby via at (50.7492, 63.4492) mm exist only in the CAD, while the six plated and one unplated holes already reported exist only in the drilling files. Do not add the seven plotted holes without also resolving the five CAD-only features.

The [Sinclair service manual](https://manuals.plus/m/a2b2a883d0950e61820e875755ee8d7ae5672a8de4bb664d2d69fc1d79934c27) identifies an Astec UM1233 with E36 output for the UK build. The [Ambit catalogue's mechanical drawing, printed page 52](https://www.worldradiohistory.com/UK/Miscellaneous/Ambit-Catalog/Ambit-International-Catalog-4.pdf) gives 43 × 30 × 18.5 mm maximum overall dimensions and 9 mm between Vcc and video terminals on the *module*. [The original Issue 4B restoration](https://retrorepairsandrefurbs.com/2021/07/06/sinclair-zx-spectrum-48k-rubber-key-restoration/) shows and describes separate input and supply wires reaching the modulator from the mainboard. Module-terminal spacing therefore cannot be used to assign motherboard hole positions. The photographs establish the module type and assembly, but do not establish every obscured drill centre, hidden copper route or unused position. Keep the UK PAL and [documented NTSC](https://www.sinclaircollection.site/?page_id=420) assemblies separate. No new geometry was shipped.

#### What the older fabrication files actually encode

The older copper and mask plots identify the seven drill-file-only hits by component, not just by coordinate. On both copper faces, the six plated hits are flashes named `J12` (two mechanical pads, two electrical pads) and `C81` (two electrical pads). On both mask faces the seventh hit, the unplated one, is a `J12` opening and has no corresponding copper flash. All seven flash centres agree with their drill centres within 0.003 mm. The copper attributes connect `VIDEO` → `C81` → `J12.2`, with `J12.1` grounded. This is consistent with a capacitor-coupled video output footprint, not the current CAD's `TV1` can footprint. Use the current CAD as a whole for the modulator-style donor prototype; do not patch its opening layout from these older plots. This identifies the fabrication mismatch, but does not authenticate the current `TV1` geometry against Sinclair hardware.

| Old Gerber feature | Plated | Gerber flash centres in CAD axes (mm) |
| --- | --- | --- |
| J12 mechanical pads | Yes | (52.015, 38.115), (61.015, 38.115) |
| J12 signal, ground | Yes | (56.515, 37.115), (56.515, 31.115) |
| J12 unplated mounting feature | No | (56.515, 40.115) |
| C81 VIDEO, output | Yes | (50.165, 50.800), (55.165, 50.800) |

Source: [pinned fabrication set](https://github.com/iansbremner/ZX-Spectrum-Issue-4B-KiCAD/tree/f011802faa84f648caadfcc677cacde6a33d442b/Gerbers). Verified Git blobs: front copper `5b941f59f45111125e7be5b918aae16064f7a6cf`, back copper `0c4b18e78f9eb72035ec912fa6fdd2635cce46ad`, front mask `b27833c52bdf52ae6e83d626fa4666654c8db55f` and back mask `4c75bb165fe240060a9f5671b3e1e86b2473d41a`.

Independent physical lead: [Celes's Issue 4B repair](https://www.ciberpucela.com/wp1/2022/06/18/mod-video-reset-y-teclado-en-spectrum-48k/) identifies the revision in frame 03, shows original wiring in frame 07, and shows the motherboard with the can removed in [frame 13](https://www.ciberpucela.com/wp1/wp-content/uploads/2022/06/Mov_video_y_reset_Spectrum_13-scaled.jpg), before reinstallation for the modification. The photograph URL was verified but image bytes were not available to measure in this pass. Fit a perspective registration against unchanged through-hole landmarks, evaluate independent landmarks around the disputed region, and only score holes actually visible. This top-side view cannot establish obscured traces or the reverse side. No geometry or third-party files were added.

### NES front-loader power/reset board: NES-SW-02 laminate proof

The original stripped [front scan](https://github.com/deiol/NES-PCB/blob/0d014476acfeefaa9e0e9559e2c1207f99e02d09/Images/NES-SW-02_front.png) (blob `966ca5ccb29583e16038dc3dfa5c00d20b8ba8ae`) and [rear scan](https://github.com/deiol/NES-PCB/blob/0d014476acfeefaa9e0e9559e2c1207f99e02d09/Images/NES-SW-02_back.png) (blob `ed0a6c86e4951cb67f96f50a6b86aa3b3258319c`) are 900 × 440 pixels and displayed in matching handedness. The front is marked NES-SW-02. Wire order from the top of the photographed front is 5 white, 2 red, 1 brown, 4 yellow, 3 orange. The two faces show 15 apertures. Do not use the separately pictured NES-SW-01 as a second face of this board.

The [replacement CAD](https://github.com/deiol/NES-PCB/blob/0d014476acfeefaa9e0e9559e2c1207f99e02d09/NES-SW-02_compat.kicad_pcb) (blob `78b91852613dbded811ca0000133443f8ad34f79`) explicitly repeats the power switch's footprint at reset. It has two extra drills where the original is solid, near front pixels (236,263) and (236,335), and simplifies the edge scallops. Fit an affine map from four common centres (the first and last harness holes and the two grounding-bar holes) to set the **provisional** scale of the original scan, about 0.085 mm/px. On the other 11 centres the worst CAD disagreement was 0.339 mm, and a separate front-to-rear fit gave 3.232 px maximum withheld disagreement. Neither residual is an original drawing tolerance.

The local proof uses the front scan's laminate silhouette and the enclosed apertures at the observed centres, not the replacement outline. P6.2 needed a hand fit from the rear because red material obscures the opening in the front. Native axes are scan-derived with the CAD scale above; 1.6 mm is a provisional thickness from the replacement, not a measurement of the Nintendo board. The mesh was rendered and probed: **15 observed aperture centres open, both clone-only centres solid**, 14,744 triangles. Local GLB SHA-256: `72c9c4702d1b538944aa72778aa26d0b48b8c7dcb87e1e239bb12ca75a7ba3d7`. This is laminate only; copper, plating, fitted switches, bracket, LED/light pipe and case mounting were not yet modelled. [Nintendo's training workbook](https://retrotechwiki.com/NOA_Independent_Servicer_Technical_Training_Workbook), Appendix B, is the independent reference for P6 connectivity, not geometry. The sampled switch-board revision is not yet confirmed in the intended mainboard specimen. No scan or model asset was published.

#### Original NES-SW-02 rear copper proof

Registered the stripped rear scan to the laminate using the four common calibration centres above. On the common board area inset by four pixels, labeled four-connected pixels using green-channel cutoffs of 60, 62 and 64 on the 8-bit image. Used a local 27 × 27 pixel vote around each land centre rather than sampling the empty drill centre. All three cutoffs returned the same seven separate regions:

| Harness net or region | Other lands in the same optical region |
| --- | --- |
| P6.1 | Power switch left and lower |
| P6.2 | Power switch right and upper |
| P6.3 | Reset and LED anode |
| P6.4 | Other reset land |
| P6.5 | LED cathode |
| Left shield-tab land | No other land on the stripped board |
| Right shield-tab land | No other land on the stripped board |

The five signal groups are consistent with the P/R switch circuit identified in Nintendo's training workbook, Appendix B. The two shield-tab regions are visibly separate on the bare board. This does not establish how the installed shield joins them. At cutoff 58 the optical classifier falsely joined P6.2 to P6.5: do not use low contrast alone as evidence of continuity.

Generated a separate rear copper surface from cutoff 62, closing one-pixel artifacts per region, keeping the drill apertures and checking that the optical regions remain separate after cleanup. The resulting laminate and optical rear surface were rendered and the GLB triangles probed independently: all 15 observed drill centres are clear in both meshes and each has adjacent optical copper. Both clone-only centres still have solid laminate. Byte-identical builds produced 24,908 total triangles and GLB SHA-256 `df9ecfe4eeea1b2898e6d38d9e2a2e9805ad4024da9bdb56f525e32d89fc9e65`. Exact copper edges (including near the perimeter), copper and mask thickness, plating, switches and the installed shield remain unverified. No asset was published and no preview change was made.

### Atari 800 CPU card: identify the donor before tracing

The [original CPU-card photograph by Evan-Amos](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-CPU.jpg) used by the project shows the sticker `AB612981`. The archived image `src/teardown-photos/atari-cpu.webp` is pinned by Git blob `db27ce66033d002cc9fd213279326bccd98a616d`. With the edge fingers below the parts, positions corroborate [Atari's field-service manual](https://www.atariverse.com/files/technical/Atari%20400-800%20Field%20Service%20Manual%20%28Updated%29.pdf), fig. 5-14. Atari's CA017173 service list and [Sams CC7](https://markfixesstuff.com/wp-content/uploads/2026/10/Sams-Computerfacts-Technical-Service-Data-Atari-Model-800-Computer-1984Sams.pdf), alternate CPU diagram pp. 6/39 and placement plates pp. 19/26, provide independent comparisons. The photograph proves **a buffered 6502B board fitted with GTIA**, not a SALLY card and not proof of factory-original GTIA installation. Atari's GTIA upgrade could replace a CTIA in the existing A301 socket. Use the actual device markings and layout, not A301 alone, to choose the specimen. The sticker is an observed identifier, not established as the artwork number.

| Ref | In the specimen | Position with contact edge down |
| --- | --- | --- |
| A302 | C012296D-03, ANTIC | Far left |
| A301 | C014805-22, GTIA | Second large IC from left |
| A303 | P6502B / C014377-03 | Right of centre |
| Z304 | SN74LS244N-family package | Upper centre between A301 and A303 |
| Z303 | SN74LS244N-family package | Immediately right of A303 |
| Z302 | 7474N marking (no LS on the photographed label) | Far right, above Z301 |
| Z301 | 74LS02N marking | Far right, below Z302 |

The figures relate chip IDs to locations, not package heights or pad coordinates. The photographed Z302 should not be renamed 74LS74 merely because that appears in the Atari replacement list. Schematics and Sams location plates are references; no third-party manual content was copied. Mahalko's [photographs of a separate 48 KiB console](https://commons.wikimedia.org/wiki/File:Atari_800_-_Internal_components_-_laid_out_flat.jpg) show the slot arrangement and keyed ROM assembly. Do not assume that console's remaining boards belong to AB612981.

Run the optical extraction from the app directory with Python, Pillow, NumPy, SciPy and contourpy:

```sh
python tools/extract_atari800_cpu_contacts.py src/teardown-photos/atari-cpu.webp j101-optical-proof.json
```

It measures **28 separate visible J101 fingers** on the photographed face at each of three colour thresholds. Maximum centroid drift was 0.183 px; adjacent horizontal pitch ranges from 19.475 to 21.282 px, so this image is not a calibrated drawing. The 28 visible positions agree with the 28/56-way J101 designation; the opposite face and electrical pin assignment are not inferred from indexing the photograph. Byte-identical re-extraction SHA-256: `2060351b53bade12895820dbf5b2cfc7daa825305c6bab09c117879d78f43aae`. Substituting the 16 KiB RAM-card photograph was rejected without creating output. The output contours are observations in image coordinates only. Complete both-face geometry, hidden routing, exact scale and the matching installed boards are still open. No model or preview asset was published.

### Atari 2600A: original Rev. 16 fitted-chip reference

The project's [Evan-Amos populated photograph](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg), archived as `src/teardown-photos/atari2600.webp` (blob `4738eb3d4a1391b0f180c12f61dec5ad1ae62634`), visibly reads C015519 Rev. 16. It is not the earlier six-switch board or the Junior. With the switch row above the cartridge socket, the large ICs from socket toward the board's lower edge are A202 (6532 RIOT, C010750-03), A200 (6507 MPU, C010745-03), and A201 (TIA, C010444D-03). Their order, package families and identities agree with Atari's [2600A rev. 16 and up schematic](https://www.atarimania.com/2600/files/vcs_domestic_field_service_manual.pdf) and parts list. Do not treat the metal RF can as empty or fit a proprietary assembly from another revision based on appearance.

An optical tool measures **60 persistent solder highlights across three visible 20-lead rows** (one RIOT row and both TIA rows); each row repeated across four prominence levels. The fitted horizontal photo pitch is 9.073–9.150 px, with up to 2.257 px maximum deviation from a line fit. The remaining RIOT row is occluded by the cartridge housing. Both 6507 rows are visible but ambiguous under this extractor, so their detected peaks are kept as candidates, not drilled-pad coordinates. This locks the observed row spacing for fitting later, not scale in mm, solder-hole positions, package heights or hidden copper. A [published solder-side board photo](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg) remains a lead; confirm the specimen and handedness independently before pairing.

From the app directory, with Pillow, NumPy and SciPy:

```sh
python tools/extract_atari2600_rev16_ic_rows.py src/teardown-photos/atari2600.webp rev16-ic-rows.json
```

Repeat outputs matched SHA-256 `0e4d77716653245558f79665c8303ea3e80ed4e9d9131aac66268660a15fc508`. The tool rejected the Atari 800 card as input and did not create an output. No model asset or preview change was published.

#### Rev. 16 power-on reset and RF identity checks

[Atari's manual](https://www.atarimania.com/2600/files/vcs_domestic_field_service_manual.pdf) differentiates Rev. 16 and later by the A205 power-on reset timer and lists C019748 (555) in its parts list. The eight-lead device in the donor photograph is above the right-hand round switch hardware, with the package notch toward the board's right edge; the vendor marking is not clear enough to assign a specific 555 manufacturer. The optical extractor now gives four additional repeatable landmarks at x = 789, 800, 807 and 816 px along its rear lead row. Its front row failed the pitch check and is retained as ambiguous; no new pad positions were inferred. The former six row records remain unchanged. Current repeatable report SHA-256: `7bff67856a8f48a97ea571bb5b61112d0857ddd63a3333063d17d792a791398a`.

The [Atari service tip](https://consolemods.org/wiki/images/e/ec/2600_Field_Service_Manual.pdf) identifies the added 820 Ω link between A201.6 and A201.9 on older boards and notes that Rev. 16+ integrates it. The CX2600A parts list calls it R234. A photographed underside retrofit on an earlier board is therefore not a valid Rev. 16 fitted-part position. This is a circuit reference, not yet measurement of R234's lead positions.

The same CX2600A list identifies the five-pin RF assembly as CA012174. The donor photograph shows the can over A204 but not a legible assembly number, interior or host footprint. Atari also lists CA012174 under RF module B in its [CX5200 service manual](https://www.atarimania.com/documents/Atari_5200_Field_Service_Manual.pdf), and its six-switch 2600 parts list identifies it as the channel 2/3 version. These are cross-reference sources for a matching loose module only; do not import either console's motherboard footprint. [This independent four-switch teardown](https://wolfgang-ziegler.com/Blog/atari-vcs-composite-mod) shows the area with the can removed, but the donor revision and exact module identity have not been matched. It was not used as geometry. The can interior, pin locations, installed board thickness and rear routing remain unverified.

## Admission criteria for exact board assets

1. **Identify the specimen.** Record region, artwork/silkscreen revision, serial/date where documented, and every populated board and optional assembly in scope. Photo, CAD, BOM and schematic must either agree or have a resolved, documented discrepancy. Record permissions, attribution and immutable source hashes.
2. **Measure geometry in mm.** Register both sides and any internal layers to the same outline, datum and drill positions. Cover board finish, every hole/via, slot, pad, trace, plane and mask opening. No blank or inferred layer can count as verified. Cross-check artwork against the original or independent captures, not exports from the same CAD file.
3. **Reconcile the exact population.** For every fitted reference designator, record the value/type, package dimensions, X/Y, board side, rotation/polarity and placement Z. Include sockets, jumpers, wire links, shields, connectors, daughterboards and ports. Explicitly identify empty footprints. Build from that inventory rather than hand-drawing representative banks.
4. **Prove connectivity independently.** Compare all expected pad connections and isolated pads against the original schematic or independently measured net data. Fail on unresolved opens, shorts, unmapped pins, layer mismatches or unsupported geometry. Schematic agreement alone is not placement/routing proof.
5. **Verify the rendered model.** Compare the full generated element inventory against input data; inspect both sides and each layer against registered reference captures. Ensure transforms, component polarity, zoom, layer visibility and inspection hotspots retain source alignment. Report measured position and routing tolerances explicitly; keep the exact-reference label off until this passes for each device.

Use original CAD/photoplot and assembly data when available. Otherwise reconstruct from calibrated populated and stripped-board photography/scans plus measurements, with appropriate layer evidence. A high-resolution exterior picture cannot establish the contents of areas hidden by parts or inner copper. Do not buy or contact anyone without separate authorization.
