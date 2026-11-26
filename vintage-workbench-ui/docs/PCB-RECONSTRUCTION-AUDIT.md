# PCB reconstruction source audit

**Status: 0 of 7 systems verified as complete.** Most current teardown views are illustrative cutaways. The separately documented NES-SW-02 exhibit has seven scan-derived rear copper regions shown as static geometry; no full system is certified. It is suitable for locating the major parts it labels, not for learning exact routing, fault-finding, or inferring that an unmodeled part does not exist. Unverified path bundles are intentionally omitted from the current display. Do not publish new approximations as a completed reconstruction.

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

### IBM 5150 photograph: 36 fitted DRAM packages; internal planes unresolved

[IBM's August 1981 Technical Reference](https://www.minuszerodegrees.net/manuals/IBM/IBM_5150_Technical_Reference_6025005_AUG81.pdf#page=22), printed pp. 2-3 to 2-5, puts the nominal board outline at 215.9 × 279.4 mm, with five 62-contact expansion sockets and two six-contact power connectors. It explicitly documents **internal power and ground planes**. The existing KiCad mesh exporter rejects boards with more than two copper layers. Do not convert this IBM board to a two-layer model and label it complete, or assume nominal dimensions provide a calibrated camera transform. Inner plane shapes, clearances and connectivity require matched artwork or independent physical proof.

The [German photograph](https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg) already archived as `src/teardown-photos/dos.webp` shows the 16KB–64KB silkscreen, all four DRAM banks populated (eight data packages and one parity package per bank), and one unpopulated ROM socket below five fitted ROM packages in this image's orientation. [The owner's bank and bit layout notes](https://www.minuszerodegrees.net/5150/ram/5150_ram_16_64.htm) corroborate the soldered first bank and three socketed banks. `docs/pcb-evidence/ibm5150-planar-top.json` pins the photo bytes and records approximate centres for 36 fitted DRAM packages, six ROM sockets and five expansion sockets. These are component-identification and later registration anchors, not exact mechanical data. A different specimen's underside or service-manual board image does not establish this specimen's patch wires, solder-side tracks or inner layers. No geometry or preview changed.

### Game Boy Type A3 power board: pinned two-face registration

The original [G24364283 specimen](https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html) has a February 1991 Type A3 power board; it belongs to the documented CPU-06/LCD-06 donor set, not the currently depicted CPU-04 assembly. The [front photograph](https://gbhwdb.gekkio.fi/static/dmg/G24364283_07_power_board_front.jpg?ts=dkotz9f9tbbf) shows the transformer marked 223; the [rear photograph](https://gbhwdb.gekkio.fi/static/dmg/G24364283_08_power_board_back.jpg?ts=dkotz9d5r387) resolves the SMD parts, the lower harness pads and visible portions of the routing. Both photos are Gekkio's CC BY-SA 4.0 references; no images are vendored here.

Run `python tools/check_dmg_a3_registration.py <front.jpg> <rear.jpg>` from `vintage-workbench-ui/` with NumPy. It pins both photo hashes and checks five perimeter landmarks plus ten independently picked lead pairs. The fit is 1.139 px RMS (2.035 px max) on perimeter landmarks, but 4.787 px RMS (8.667 px max) on held-out leads. The latter limits the fit to registration for inspection, not drill/copper art. The mirrored nine-joint pattern matches [Gekkio's pinned T1 footprint](https://github.com/Gekkio/gekkio-kicad-libs/blob/043cfae686d2fdc044d74e0dc8e968f783c58ece/Gekkio_Transformer_THT.pretty/Transformer_GameBoy_DMG.kicad_mod) at 15.075 px/mm **locally** (1.448 px RMS, 2.147 px max). The pattern is symmetric and alone does not establish pin IDs. An off-transformer dimension and better source registration are still needed before scaling the whole board; solder joints and obscured copper do not establish the manufactured land or drill outlines. No mesh or preview changed.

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

### C64 Rev. B: original two-sided comparison specimen

The [pre-refurbishment photographs of PAL unit 397220](https://refurbished-commodore.com/c64-s-no-397220) show both faces of an original ASSY 250407, artwork 251137 Rev. B board. This is independent of the replica CAD and is a comparison specimen, not assumed to be the photo already used by the exhibit. The restorer identifies a later SID replacement; the as-photographed population should not be treated as factory documentation.

`docs/pcb-evidence/c64-250407-pal-397220.json` pins the photo bytes and the replica revision. I registered the rear photo to the CAD with four mounting-hole landmarks and checked three other holes at 0.607, 3.248 and 1.697 px residual. The offline overlay also places the selected DIP rows over their solder joints; it does not establish individual trace contours, internal continuity or accurate drill sizes. The photos are reference links, not bundled assets.

[Commodore's P/N 990439 engineering packet](https://retrotechwiki.com/images/7/78/C64_computer_technical_manual.pdf) uses PDF pp. 4–10 for the 250407 Rev. B assembly and parts, pp. 11–12 for schematic 251138. Assembly sheet 3 (PDF p. 6) gives 470 µF / 50 V for both C88 and C90. The registered original PAL candidate instead shows a black 1000 µF / 25 V axial at C88 and a silver 470 µF / 50 V axial at C90, matching the replica's nominal capacitances. This confirms a real population difference from the drawing, not a generic CAD error. C12's production 10 µF differs from [later service data](https://markfixesstuff.com/wp-content/uploads/2026/11/Commodore-64-64C-Service-Manual-314001-03-1992.pdf) for 250407-04; lock the exact variant before assigning a body. C70 needs the PAL or NTSC/JIS line (15 vs 16 pF), and C203's drawing entry of 220 pF is explicitly conditional on the 6569 Rev. 1. Neither that entry nor the replica's 82 pF identifies the installed C203 on this specimen. No preview geometry changed.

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

### NES-CPU-07 motherboard: registered original component and solder faces

The [component-side original](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg) shows the NES-CPU-07 mark, Ricoh RP2A03G CPU, RP2C02G-0 PPU and a 07 artwork mark; the [solder-side original](https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg) also shows the 07 mark and matching expansion connector, RF module, outline and holes. Both are Evan-Amos public-domain photographs. The chips face the floor in the installed front-loader, not the top cover; the solder side is the upward board face once intervening assemblies are removed. The source images are not served by the app.

Run `python tools/check_nes_cpu07_registration.py COMPONENT.jpg SOLDER.jpg` from the UI package with NumPy, Pillow and SciPy; compare against [the registration record](pcb-evidence/nes-cpu07-registration.json). The detector verifies original SHA-256, dimensions and orientation, then fits a reflected projective transform to five open aperture centroids. At the middle RGB threshold, two held-out PCB-side apertures are 2.083 and 2.217 solder-image pixels from their predictions; two held-out apertures next to the fitted expansion socket are 8.442 and 12.630 pixels off. The expansion area is not suitable for hole geometry from this registration alone. The independent solder-face U6 measurement retains two rows of 20 stable optical joint centroids; these are not drill diameters, pad outlines or electrical pin numbers.

This supports aligning visible CPU-07 features and testing revision-specific footprints, not borrowing CPU-09/CPU-10 copper. See [the CPU-10 scan reconstruction's source and connectivity limits](https://6502.dbhq.uk/machines/nes/). Hidden copper beneath chips and the expansion connector, board thickness, scales and the complete fitted part and shield inventory remain unsolved. No 3D asset or preview geometry was changed.

#### Original Issue 4B modulator interior, donor 8438

[Adam's Issue 4B restoration](https://retrorepairsandrefurbs.com/2021/07/06/sinclair-zx-spectrum-48k-rubber-key-restoration/) supplies [a readable closed-can photo](https://retrorepairsandrefurbs.com/wp-content/uploads/2021/07/img_6432.jpg) marked **ASTEC INTERNATIONAL UM1233 E36 MALAYSIA 8438**, [an open-can photo before composite conversion](https://retrorepairsandrefurbs.com/wp-content/uploads/2021/07/img_4191.jpg), and [the solder-side mainboard](https://retrorepairsandrefurbs.com/wp-content/uploads/2021/07/img_6481.jpg) before the mod. The same host comparators (phono socket at the rear, tape connectors beside the can, TR1/TR2 and crystal at its front) agree between the lid and open views. The donor has prior repairs, so this identifies the observed population, not an untouched factory build.

[The 1986 Bitvadász teardown](https://ep128.hu/Sp_Hardware/SP_Modulator.htm) describes a nominal 40 × 27 × 16 mm folded metal enclosure and two separate covers, with a folded interior screen separating the smaller carrier-oscillator section from the modulation section. That size describes the case body, not the separate catalogue's maximum external envelope. The article's PCB is explicitly a replacement layout; its schematic helps interpret the circuits, not locate original traces or certify fitted values. In the donor the tuner is at the front of the small compartment; the RF output socket enters the rear of the large one.

[Registration evidence](pcb-evidence/zx-issue4b-um1233-evidence.json) pins four source files and annotates six visible features on donor 8438 and independently on the [Quantum Bits Issue 3B](https://www.quantum-bits.org/?p=3007). The comparison aligns four outer rim corners with the same RF-socket handedness. The divider has matching bend order and orientation; after projection the six points differ by less than five per cent of either rim span. This is a comparison in the rim plane, not physical placement accuracy: the objects are below that plane, and the two photos show differences in fitted passives. The earlier Mark Fixes Stuff image titled “original RF board” was inspected but actually shows the outside of a differently labelled UM1233 (8235); it was not used to establish the population.

The original motherboard photograph supplies a reverse-side comparison candidate, but part of the RF corner is hidden by stickers. It does not resolve the seven CAM-only holes. The modulator solder face, copper under parts, shield gauges, PCB seating and component measurements still need confirmation. No third-party image or unverified geometry was added to the app.

### DMG Type A2: the converter in the selected CPU-04 specimen

[Gekkio Unit #1](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html), assembled in October 1990, has DMG-CPU-04, DMG-LCD-06, a September 1990 Type A2 power board and DMG JACK 03. Two separately documented examples, [G10888299](https://gbhwdb.gekkio.fi/consoles/dmg/G10888299.html) and [G11502649](https://gbhwdb.gekkio.fi/consoles/dmg/G11502649.html), corroborate this combination; their photos are not substituted into Unit #1's asset. Gekkio documents a lower-trace change across A1/A2/A3. Unit #1 has a `223 / H09` transformer and lower rear markings `90` and `D`; the previously pinned A3 shows `91` and `E`. Do not reuse A3 copper as A2.

The [reproducible A2 report](pcb-evidence/dmg-a2-unit-1.json) holds both source hashes and an electrical reference. Run `python tools/check_dmg_a3_registration.py --specimen a2 FRONT REAR` from the UI package. The four perimeter points fit a mirrored homography exactly by construction. Ten independent leads give 6.795 px RMS and 10.838 px worst error. The nine transformer landmarks fit the shared reference footprint locally at 16.906 px/mm, with 2.260 px RMS and 3.628 px worst error. No board-wide scale, drill centres or electrical pin IDs were inferred. Both face order and specimen choice are enforced by hash. The default A3 result was reproduced byte for byte with the updated tool.

[Gekkio's pinned Type A/B schematic](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DC-CONV-DMG-AB/schematic/DC-CONV-DMG-AB.pdf) identifies the four-wire connection as regulated +5 V, unregulated approximately −18 V, ground and nominal +6 V input. This establishes function, not exact fitted lead geometry, layer artwork or connectivity of the pictured A2. Its populated rear has component and wiring occlusions. No exact mesh was admitted.

For case assembly, the [iFixit DMG teardown, steps 4–7](https://www.ifixit.com/Teardown/Nintendo+Game+Boy+Teardown/122657) distinguishes the front LCD/control-board assembly from the CPU, converter and jack hardware in the rear shell. The existing scene copies the front assembly with the removed cover; its focused regression checks retain the local positions of the LCD, rocker and face buttons, disable the removed LCD texture and restore the original live screen on closure. This is not yet a dimensional verification of the shell, ribbon or fitted board locations. No scene or deployment changes were made in this evidence pass.

### Atari 800: seated 48 KiB card cage and original module faces

[Atari's owner's guide, Adding More Memory](https://atarimuseum.ctrl-alt-rees.com/computers/8bits/400800/ATARI800/Atari_800_owners.pdf#page=15) distinguishes a ribbed removable memory hatch from the deeper CPU and motherboard service path. It shows the 10 KiB OS card and 16 KiB RAM module still plugged into the cage when the hatch comes off, with the next 16 KiB module directly behind the existing RAM module. For the 48 KiB configuration, the first reveal should leave the 10 KiB ROM personality module and all three CX853 RAM modules seated. The guide depicts rotary latches; check the actual housed donor before reproducing these or any screw variant. Do not present a horizontal stack of loose boards as the installed arrangement.

[Evan-Amos's 16 KiB RAM card](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg) is **C014700 Rev F**, sticker **AJ163851**. [Atari's service manual, Figure 5-13, printed page 5-25](https://jsobola.atari8.info/DEREATARI/literatdere/400_800sm.pdf#page=102) confirms the Z512 through Z505 DRAM row in descending left-to-right order with the connector down. All eight fitted packages are marked Mostek MK4116N-3GP / C014331-09. The lower row is Z502 (74LS244N buffer), Z504 and Z503 (DM74LS158N pair), and Z501 (SN74LS10NDS). The service drawing identifies placements, not the exact copper or fitted donor components.

[The original OS personality card](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-10K-ROM.jpg) is **C012989 Rev E**, sticker **AK414300**. Its visible left-to-right ROM order is A401 (C014599B), A403 (C012499B), A402 (C012399B). The service manual distinguishes the two 4 KiB OS ROMs from A402's 2 KiB floating-point ROM. The shared photography series is not proof that these cards and the CPU came from the same serial-numbered host, or that all three RAM modules in a particular 48 KiB host are Rev F.

The [front-face evidence](pcb-evidence/atari800-memory-card-faces.json) pins both original public-domain photos and 18 hand-identified IC body centres. Run `python tools/check_atari800_memory_card_faces.py RAM.jpg OS.jpg` from the UI package. Three independent thresholds reproduce 22 visible contact centroids on each photo, with maximum drift 0.130 and 0.116 px respectively in the resized photo frames. These are optical centroids, not pad outlines or electrical pin assignments. Source hashes reject switched cards. Reverse copper, obstructions under the parts and stickers, absolute dimensions, installed casing and seating Z, and the actual three fitted module markings still need verification. No artwork, ROM binaries or prototype geometry went into the room.

### C64 ASSY 250407 Rev B: original Mitsumi modulator mounting

The [PAL comparison specimen 397220](https://refurbished-commodore.com/c64-s-no-397220#rf-modulator) has an original-pattern **Mitsumi MD6-UE3603**. A [bare footprint after removal](https://assets.zyrosite.com/mjEkB0VJBocKoqE0/desolder02-YleLMgbDK3iENbl5.jpeg) shows the two groups of four numbered holes. The [opened module before recapping](https://assets.zyrosite.com/mjEkB0VJBocKoqE0/oldcaps-AwvLrg42BetGJ6px.jpeg) shows the board's MD6-UE3603 legend, internal can, trimmers, and two four-position supports at the front of the module. The restoration's [mounting photographs and explanation](https://refurbished-commodore.com/desolder-rf-modulator) distinguish eight electrical pins, four soldered chassis-ground lugs and four bent tabs. In the exhibit sequence, the upper shell and its intervening shield should clear the motherboard without moving it; opening the modulator lid should leave the module seated and its inner shield in place.

The [measurement record](pcb-evidence/c64-250407-modulator-397220.json) verifies the four original image hashes and uses the **existing** global chassis-hole registration to project eight M1 pads, four Earth vias and four Edge.Cuts slot centres from the pinned replica onto the installed comparison underside. Each distinct feature is visible within 2.15 pixels of the projected centre at 1,024 × 530. A fifth nearby Earth via is recorded but excluded from the four-lug inventory. The two M1 groups use 2.54 mm pin spacing in the replica and CAD 1.1 mm drills; neither the drill diameter nor the full lug and slot outlines were measured on the original. The replica coordinates are comparison inputs, not validated artwork.

The [exhibit's Sven Petersen original photo](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg) carries XMP keyword **S/N WG A 47284**. It is not the 397220 specimen. The RCA location, six lid openings and the visible blue wire and adjustment parts agree with the Mitsumi pattern, but the exact module part number is not legible with the lid fitted. Do not assign the internals of donor 397220 to WG A 47284 without further evidence. Exact internal copper, obstructed areas, casing gauges, insertion and seating heights, and per-specimen fitted parts remain unverified. No prototype or source photo was added to the app.

### Atari 2600A Rev. 16: rear shield and original R234 location

The Evan-Amos [component-side original](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg) and [solder-side original](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg) both show C015519 Rev. 16. The cameras and EXIF image dates differ, so this is a same-revision comparison only, not proof of two faces of the same physical board. A reflected fit over five shared open-hole landmarks aligns the outer board and confirms the lower shield covers the projected A200, A201 and A202 locations. Leave-one-out error reaches about 35 pixels in the 1,150-pixel-wide rear view; the comparison is insufficient for drill or trace geometry. Atari's parts list identifies the lower and upper shields separately. The widely available unshielded iFixit underside shows [Rev. 13](https://www.ifixit.com/Teardown/Atari+2600+Teardown/3541), not substitute Rev. 16 copper.

[Atari Figure 2-9](https://vtda.org/docs/computing/Atari/FD100133_Atari2600FieldServiceManualRev02_Jan83.pdf#page=27) places **R234** as the first axial component immediately right of A201 in the row nearest the front edge. The full-resolution original confirms the fitted resistor there: grey, red, brown, gold (820 Ω ±5%). Its approximate body and visible lead coordinates are recorded in the [Rev. 16 evidence](pcb-evidence/atari2600-rev16-solder-side.json). This settles the earlier location and package uncertainty, not the solder-side path between the TIA pins or the board revision of any unmarked donor. No geometry was promoted.

## Admission criteria for exact board assets

1. **Identify the specimen.** Record region, artwork/silkscreen revision, serial/date where documented, and every populated board and optional assembly in scope. Photo, CAD, BOM and schematic must either agree or have a resolved, documented discrepancy. Record permissions, attribution and immutable source hashes.
2. **Measure geometry in mm.** Register both sides and any internal layers to the same outline, datum and drill positions. Cover board finish, every hole/via, slot, pad, trace, plane and mask opening. No blank or inferred layer can count as verified. Cross-check artwork against the original or independent captures, not exports from the same CAD file.
3. **Reconcile the exact population.** For every fitted reference designator, record the value/type, package dimensions, X/Y, board side, rotation/polarity and placement Z. Include sockets, jumpers, wire links, shields, connectors, daughterboards and ports. Explicitly identify empty footprints. Build from that inventory rather than hand-drawing representative banks.
4. **Prove connectivity independently.** Compare all expected pad connections and isolated pads against the original schematic or independently measured net data. Fail on unresolved opens, shorts, unmapped pins, layer mismatches or unsupported geometry. Schematic agreement alone is not placement/routing proof.
5. **Verify the rendered model.** Compare the full generated element inventory against input data; inspect both sides and each layer against registered reference captures. Ensure transforms, component polarity, zoom, layer visibility and inspection hotspots retain source alignment. Report measured position and routing tolerances explicitly; keep the exact-reference label off until this passes for each device.

Use original CAD/photoplot and assembly data when available. Otherwise reconstruct from calibrated populated and stripped-board photography/scans plus measurements, with appropriate layer evidence. A high-resolution exterior picture cannot establish the contents of areas hidden by parts or inner copper. Do not buy or contact anyone without separate authorization.

### C64: separate the sanded Fab 250406 Rev. A artwork from the Rev. B target

Downloaded [DIY Chris's two independently scanned and thresholded copper faces](https://diychris.com/commodore-64-replica-250407-04/) for local comparison, not redistribution. The original images show PCB fabrication number **250406 Rev. A**, assembly **250407** on the rear. The shared assembly family number is not proof that the artwork variant matches the currently exhibited Rev. B specimen.

| Face | Dimensions | SHA-256 |
| --- | --- | --- |
| Top | 9214 × 4253 | `ac85739a0963010178cb0e2204bc9a11b64b71af3d8708a3d6c9353228aff33c` |
| Bottom | 9214 × 4252 | `855f42a294a71a248126da4f1695269eeeff52669fe0cdb27bbf8ce5c3612fa4` |

Rasterized the pinned bwack KiCad replica's two copper contour sets into a common 1181 × 545 grid. Resampled the scans to that grid, mirrored the underside, and fit a six-parameter affine warp using squared grayscale error after Gaussian blur (6 px then 2 px); compared pixels above 55% darkness. Approximate copper-mask intersection over union was 0.602 top and 0.630 rear. This is a **screening comparison**, not an electrical test or a millimetre registration. Edge outlines, pad diameters, optical erosion, threshold choices and raster rounding affect the ratios. The decisive visible differences include filled versus open slots in the top-side shielding-area artwork and a large group of top-side small pads and routes near the right-centre section absent from the corresponding replica copper plot. Neither those areas nor the whole boards should be treated as interchangeable between these sources. No C64 model was changed or labeled verified.

Next: identify the exact rear fabrication marking on a populated Rev. B matching specimen, obtain corresponding stripped or otherwise visible original copper, and cross-check pad connectivity against the service schematic. Keep separate revision-specific refs. Do not substitute replica polygons or transplant board-wide data between these two sources on this comparison.

## Reference cross-check and Atari 2600 Rev. 16 visible front copper

The table distinguishes parts lists and electrical connectivity from manufacturing geometry. None of the linked schematics alone verifies a complete routed board.

| Supplied reference | Use and limits |
|---|---|
| [Gekkio's Game Boy drawings](https://github.com/gekkio/gb-schematics) | The trace drawing is for DMG-CPU-06, not the depicted CPU-04. The separately measured LCD-06, regulator revisions, and DMG-JACK files remain useful checks for matching assemblies. |
| [Zimmers C64 archive](https://www.zimmers.net/anonftp/pub/cbm/schematics/computers/c64/index.html) | Schematic 251138 is listed for assembly 250407-04 Rev A (CR). Use it as a net hypothesis only where the exact target variant agrees; neighboring 250425 and 250469 drawings are different boards. |
| [Console5 Atari 800](https://wiki.console5.com/wiki/Atari_800) | Direct access returned HTTP 403. Its Rev B capacitor list is reproduced by [Mac84's hands-on repair guide](https://mac84.net/web/atari-800-power-supply-and-main-board-recapping-guide/); compare values and designators against the original Atari service manual. This is population evidence, not copper. |
| [Schenkzoola's NES drawings](https://github.com/schenkzoola/NES) | The NES-001 schematic and PDF are real connectivity sources. The accompanying PCB file in Git tree `56e5018491fcc8e0cd591d16a97c8a7b1d723983` is only 51 bytes, blob `02c8ecb0e385e9163fb1811ba3b2fcd6b9cd45f4`, and is not an NES-CPU-07 routed board. |
| [RetroSix Atari 2600 index](https://retrosix.wiki/wiki/schematics-atari-2600) | Supplementary index. Use Atari OEM FD100133 Fig. 2-9 (Rev. 16 and later) and physical Rev. 16 photos for this model, not an undated generic layout. |
| [Spectrum for Everyone archive](https://spectrumforeveryone.com/technical/zx-spectrum-pcb-schematics-layout/) | Provides the shared Issue 4A/4B schematic, but the nearby board layout is expressly **Issue 4A**. It does not resolve the 4B geometry or RF drill discrepancy. |

[Evan-Amos's public-domain component-side image](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg), 6620 × 3960, SHA-256 `cfc9dd83331a83b62a9ddcb8a6364f1e385e7931578e6dea74efa7bbb08a5273`, exposes the two visible strips beside J202 and a perimeter strip in the S200/J204 area. The renderer stores the observed outlines in that photo's pixel frame, projected to the model's existing PCB face. The strips stop at an observation or crop limit, may contain measurement error, and do not assign pin connectivity. They are static shaded 3D geometry, not a texture, interactive net, or full copper layer.

[Rafael Walter's RetroSC disassembly](https://retrosc.org/2021/08/11/projeto-e-instalacao-de-modificacao-av-para-atari-2600/) identifies its donor as a **Polyvox PAL-M Rev. 16**. Figs. 7 and 8 expose the two faces below the shield; Fig. 10 exposes the RF footprint. The large visible near-port runs agree as a visual cross-check, but the installation includes a PAL-M transcoder and the article later removes parts, adds jumpers and uses a 680 ohm substitution. Do not copy those changes into the original NTSC scene. None of those photos is redistributed. Unobserved routing, complete pad populations, plating and thickness are still missing.

## Shared Atari RF module CA012174: component-face cross-check

The [Atari 400/800 service manual](https://markfixesstuff.com/wp-content/uploads/2026/11/Atari-400-800-Service-Manual.pdf), printed parts-list p. 9-10, calls out CA012174 RF Module B on the Atari 800 CA014171 power-supply assembly. The [domestic Atari 2600/2600A field service manual](https://vtda.org/docs/computing/Atari/FD100133_Atari2600FieldServiceManualRev02_Jan83.pdf), section 8, lists CA012174 as the five-pin channel 2/3 module, and Atari's [service price list](https://www.atarimania.com/documents/Atari_Service_Wholesale_Price_List.pdf) explicitly cross-lists the 2600, 2600A, 400, 5200 and 800. This establishes a shared service part, not the factory population of every serial number. In particular, the early switchboard service procedure also mentions a three-pin variant; it is not a donor for this board.

[Sams CC7](https://markfixesstuff.com/wp-content/uploads/2026/10/Sams-Computerfacts-Technical-Service-Data-Atari-Model-800-Computer-1984Sams.pdf#page=39), printed p. 35 / PDF p. 39, shows the opened Atari 800 module. Atari's [5200 drawing, sheet 2](https://retrotechwiki.com/images/5/5c/Schematic_Atari5200_RFSwitchbox_2000.png) shows the internal CA012174 circuit as a separate block and identifies the LM3086 transistor array and its adjacent oscillator transistor. These can be checked against [the removed Polyvox Rev. 16 module in Walter's teardown](https://retrosc.org/2021/08/11/projeto-e-instalacao-de-modificacao-av-para-atari-2600/). Both physical references show the same order from the terminal end to the tuner end: terminal block and disc capacitors; small transformer beside three parallel axial parts; 14-lead IC alongside a discrete transistor; smaller axial parts before the large tuning coil. The long board has a side slot visible in Sams; the metal shield partially hides that area in the angled Polyvox shot. This corroborates the component-face layout family without proving metric registration, exact component values for the two photographed specimens, or the hidden solder face.

### Component-side landmarks for future registration

These are hand-read anchors on the 1101 × 1500 image rendered from Sams PDF page 39 with `pdftoppm -f 39 -l 39 -scale-to 1500 -png`. Axes are image pixels, origin top left, positive right and down. They are body centres (except the pin and slot landmarks), not hole or pad centres. Use the Atari host-specific designators independently: the 800 service parts entry calls the module A203, while Sams also points its A203 label at the IC inside the can. Use the LM3086/Atari identifier for the part itself until the host and internal identifiers are explicitly separated.

| Landmark | Approximate x, y | Cross-check |
|---|---|---|
| Fine-tune coil centre | 607, 350 | Sams L210; adjustable in 5200 module drawing; large orange former in Polyvox. |
| Main IC body centre | 545, 620 | 14-lead body, LM3086 in the drawings and markings. |
| Main IC pin 1, package end | 447, 657 | Sams pin-1 arrow; do not reuse the orientation of the angled Polyvox photo without registration. |
| Discrete transistor body | 707, 634 | Sams Q203 lead callouts; separate transistor beside IC in both photos. |
| Small transformer centre | 483, 784 | Sams T250; dark two-aperture component in Polyvox. |
| Three adjacent axial bodies, left to right | 602, 764; 643, 776; 687, 788 | Sams R253, R250, R254; this cluster is visible in Polyvox. |
| Slot end | 571, 889 | Interior rounded end, not a drill. |
| Terminal body centre | 683, 1040 | End connector, not a pinout assertion. |

Pinned source bytes: CC7 PDF SHA-256 `67e625381167633feef4ea726827ca9ca4796600068f382ee1013051b2f53ef0`; 5200 drawing SHA-256 `436b78f004ee6e95893011e5375a386d5c7deadddf5e63c4585fdc8ad17d8f3c`; Polyvox module photo (image `12.png` in the article) SHA-256 `687592fc4234eba64a37f670ea192bdf64d55a454c83155b256ea5c54fbf9be7`. No reference images are redistributed.

Next: register board ends, slot and terminal pitch against a calibrated original donor with the shield off. Independently confirm the solder-side routes, pad locations, original values, board thickness and shield mounts. Map each host's ground, supply, input and channel-select contacts from its own drawing before making a shared mesh with separate mounting transforms. Do not use the 5200 host wiring as placement evidence or apply the modifications in the Polyvox article to either domestic teardown. No module mesh or preview change is made by this cross-check.

## Second online layout search: exact donor photos versus CAD

| Target | New evidence and admission decision |
|---|---|
| Game Boy DMG-CPU-04 / LCD-06 | [Evan Amos front](https://consolemods.org/wiki/File:Nintendo_Game_Boy_Original_DMG-CPU-04_Motherboard_1_Top.jpg) and [rear](https://consolemods.org/wiki/File:Nintendo_Game_Boy_Original_DMG-CPU-04_Motherboard_1_Bottom.jpg) show the populated CPU-04 and attached **DMG JACK 03** audio board from both sides. The rear photo exposes most of JACK 03's routed face; the CPU board's soldered shield obscures a large central region. [A matching-revision component map](https://boardmaps.silvestron.com/nintendo-game-boy/DMG-01) is a population/designator check, not a routed map. Use the new pair first for JACK 03 and visible motherboard copper; keep unrecoverable board areas out of extracted geometry. |
| ZX Spectrum Issue 4B | [Putnik's full-resolution photograph](https://k1.spdns.de/Vintage/Sinclair/82/Sinclair%20ZX%20Spectrum/PCB%20Images%20%28orthogonal%29/XL/ZX%20Spectrum%20PCB%20issue%204B%20%5BPera%20Putnik%5D%20wHS.jpg) visibly says Issue 4B and exposes much of the populated top routing. The [archive](https://k1.spdns.de/Vintage/Sinclair/82/Sinclair%20ZX%20Spectrum/PCB%20Images%20%28orthogonal%29/XL/) does not supply a companion Issue 4B rear face; its 4A and 4S left/right views are not substitutes. The [Sinclair service supplement, §9.6](https://spectrumforeveryone.com/wp-content/uploads/2017/08/ZX-Spectrum-Service-Manual.pdf) explicitly identifies the converter layout change and omitted C61. A [separate reproduction's interactive parts layout](https://zxs4b.com/en/) is a lead, not an independently verified original copper layer. |
| NES-CPU-07 | The [MiniJudie front-loader redesign](https://github.com/MiniJudie/NES) does publish Gerbers, but documents deliberate changes and uses an NES-CPU-11 schematic as a reference. Keep original CPU-07 photos as physical authority; HVC-CPU-07 search results refer to a Famicom, not this mainboard. |
| C64 ASSY 250407 Rev. B | [Bwack's project](https://github.com/bwack/C64-250407-Replica-KiCad) publishes board CAD/Gerbers derived from another reconstruction and adapted to the Rev. B schematic. [DIY Chris's stripped scans](https://diychris.com/commodore-64-replica-250407-04/) remain the stronger physical geometry evidence for their own stamped `FAB 250406 REV.A` specimen only. No new exact Rev. B solder-side artwork was established. |
| Atari 2600A C015519 Rev. 16 | A [second Rev. 16 domestic teardown](https://forums.atariage.com/blogs/entry/19718-console-repair-journey-the-familys-darth-vader-atari-2600/) has original populated coverage before the proposed maintenance. [Dan Grise's CAM files](https://github.com/Dan-Grise/2600_clone_pcb/tree/59de3fc75536733ec5262c7f0aa991232c76f037) include actual front/back copper, but the companion dated clone schematic (with a custom video sheet) is not a C015519 factory layout. Do not project its traces onto the donor. |
| Atari 800 CA014829 | [The parts-list page](https://markfixesstuff.com/wp-content/uploads/2026/11/Atari-400-800-Service-Manual.pdf) identifies the original mainboard. [Benj Edwards's actual disassembly](https://www.pcworld.com/article/520728/inside_atari_800.html) is an independent installed-position reference, including the cage, board stack and sideboard connector. [The Atari 800XL CAD](https://github.com/marekl123/atari800xl) is for a different system; the OSHWLab Atari 800 listing could not be inspected and remains unverified. |
| IBM 5150 16–64 KB | [Greenboard's PCB file](https://github.com/canadacow/greenboard/blob/f694d4899b36c4799e553702eb55d9fc4947506d/assets/pcb/64_256KB_SYSTEM_BOARD_rev1_2a.brd) is real legacy KiCad four-layer CAD, not just an emulator schematic. Its file contents explicitly show **64KB–256KB CPU** and **MTM Scientific PC-Retro**, the later redesign, not our early 16–64 KB board. Its plane geometry cannot stand in for the early original. |

### Issue 4B comparison on the new original photograph

The 2492 × 1570 Putnik photo SHA-256 is `0d2f64a6f5e7066df67222fd1d15f55f88434cd72a69a6d14bd290e72419eb3a`. A least-squares affine map from the existing KiCad millimetre coordinates into the original photo used eight hand-picked landmarks (KB1.1, KB1.5, KB2.1, KB2.8, IC13.1, IC13.8, IC6.8 and IC6.9). Fit errors were **4.8 px RMS**. Ten excluded landmarks were **12.3 px RMS**, with the worst at **22.8 px** at IC15.8. These are optical checks of visible lead/pad locations, not certified drill centres. Excluded KB1.3/KB2.4 both agreed within 1 px; agreement at those headers does not establish the nearby DRAM pads or trace routing. The metal heatsink and RF can conceal the areas needed to determine the disputed modulator footprint. Use the image for visible components and selected copper only, not to certify a full-board CAD overlay.

Pinned Game Boy front photo SHA-256 `128c08dfa35fae6acf9c7de5419ccb085e3dc6199bd4d5914a574f8708c3e2c9` (3000 × 4920); rear `6ef4fa3964435bbcfcbc538c824037f23d5d88a072ed6c3ee8602bd3be42dc27` (3020 × 4980). Preserve the different face axes, verify the wired regulator version separately, and register JACK 03 independently because the flex in the wires moves the daughterboard between the two frames. No reference image or unverified routing is added to the app by this audit.

## DMG JACK 03: independent optical registration and tentative scale

[Gekkio Unit #1](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html) explicitly pairs Type A2, CPU-04, LCD-06 and JACK 03. Its populated [component side](https://gbhwdb.gekkio.fi/static/dmg/gekkio-1_09_jack_board_front.jpg) and [solder side](https://gbhwdb.gekkio.fi/static/dmg/gekkio-1_10_jack_board_back.jpg) independently corroborate the [Evan-Amos rear photograph](https://consolemods.org/wiki/File:Nintendo_Game_Boy_Original_DMG-CPU-04_Motherboard_1_Bottom.jpg). On both, the original board edge has a semicircular opening and a step near the capacitor end. Both populated rear faces show the adjacent copper fingers and insulating gaps distinctly enough to check the stripped donor against them. Use the component-side image of Unit #1 for the capacitor/coil body orientations; in the Evan-Amos front image, the neighboring regulator obscures the capacitor leads. Unit #1 front SHA-256: `239ba3f28f709c9a7b17b2f9720bf4b14f0e26b8c0607c11d623cf92549d4157`.

[Registration inputs](pcb-evidence/dmg-jack-03-registration.json) record six fitted perimeter landmarks and 19 withheld pad landmarks on each populated rear face. The stripped composite's displayed top half is reflected relative to the populated rear photographs. A projective fit from the six perimeter landmarks predicts the held-out visible solder locations with **4.98 px RMS / 8.74 px max** in the 739 × 315 Unit #1 frame, and **11.96 px RMS / 20.69 px max** in the 1240 × 660 crop of the Evan-Amos frame. Residuals include hand annotation, solder spread and photo angle; these are not fabrication tolerances. Approximate scales differ by image; do not compare residuals directly without normalization. This supports shared outline and pad placement, not fabrication-level trace width or plating.

The [Mouse Bite Labs v2.1 replacement](https://github.com/MouseBiteLabs/Game-Boy-DMG-Color/tree/main/DMGC-HDP-01) reuses the original jack. Read only its `DMG_HP` package for scale, pinned board blob `b457747dcc67488474b16cbdc54c7ea0305d7276`. Across three original closed slots and two original locator holes, leaving one out at a time gives 25.151–25.326 px/mm in the explicitly downsampled 1000 px composite frame and up to 4.90 px held-out error. The two lower tabs open to the edge on the original, so replacement milling and outline dimensions cannot substitute for them. Do not use the replacement's component values or routing.

Nintendo's [Game Boy service manual](https://markfixesstuff.com/wp-content/uploads/2026/11/Nintendo-Game-Boy-Technical-Manual-World-Class-Service.pdf) distinguishes populated assembly 18395 from PCB 18396, jack 18400, two 100 µF 6.3 V capacitors, three 3.3 µH chokes and harness 18399. It is a check on installed components/harness, not original copper artwork. Original maximum body dimensions, plated-slot details, board thickness and chassis-mounted clearance are still unresolved. This pass does not render a mesh or change the protected preview. No source image or third-party CAD is distributed.

### JACK 03: rear copper mesh proof

The [optical exporter](../tools/export_dmg_jack_03.py) now turns Gekkio's pinned JACK 03 SVG into a 3D-ready rear layer. It ignores the background photograph, applies the source SVG transform/winding, and checks the 19 previously mapped samples across the nine source copper groups. It clips copper to the observed laminate outline and openings, then checks that the exported rings still comprise nine distinct connected islands. The study retains 20 enclosed openings and the two tabs cut into the lower edge, plus the side notch. Opening contours and scale are estimates from the registered optics; the 1.6 mm solid thickness is a visual proxy, not a measurement. There are no invented front traces, plated walls, mask details, fitted components or chassis mounts in this file.

From `vintage-workbench-ui`, with Python `svgpathtools` and Shapely installed:

```sh
python tools/export_dmg_jack_03.py /path/to/DMG-JACK-03.svg > /tmp/jack03-contours.json
node tools/build_pcb_mesh.mjs /tmp/jack03-contours.json /tmp/jack03.glb
node --test tests/test_build_pcb_mesh.mjs
```

Use [Gekkio's pinned original drawing](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK/DMG-JACK-03.svg), SHA-256 `2064da2a734cb52ede6f0c6de3dc5296f1abc5fd28558db51da139b0c8e91e3f`. The derived copper geometry carries Gekkio attribution and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) in the mesh metadata. No original image is distributed. The proof generated a 162,544-byte two-mesh GLB, SHA-256 `1b5c6b4124fbc0fb33d040d7ecc5f112741470504608924ed2915990a753aa21`, with 2,636 laminate triangles and 1,020 copper triangles. Repeated exports and the existing C64/Spectrum outputs were byte-identical; the resulting GLB was imported and rendered in Blender. This is an offline proof, not a deployed preview change or a verified assembled board.

### Game Boy DMG JACK 03 fitted placement study

The actual [populated Gekkio Unit 1 photo](https://gbhwdb.gekkio.fi/static/dmg/gekkio-1_09_jack_board_front.jpg) registers into the same optical coordinate frame as the bare board. Seven fit points and seven separate holdouts give 7.84 px RMS, max 11.74 px in the 1000 px strip frame (roughly 0.31/0.47 mm at the previously provisional scale). Passives' lead locations use the observed hole centers rather than projecting their photo positions onto the board. The [Nintendo technical manual](https://markfixesstuff.com/wp-content/uploads/2026/11/Nintendo-Game-Boy-Technical-Manual-World-Class-Service.pdf) confirms the 4C-64L harness and white-wire mark on pp. 2-13–2-14 and the original assembly BOM records the small jack, three 3.3 µH axial chokes, and two 100 µF / 6.3 V electrolytics.

Historical v1 registration (on the earlier commit): `python tools/register_dmg_jack_03_parts.py populated-front.jpg jack03-contours.json > fitted.json` (NumPy and the optical exporter's dependencies). Render: `blender -b -t 4 -P tools/render_dmg_jack_03_parts.py -- jack03.glb fitted.json fitted.png`. The study shows fitted-part positions and two overhanging capacitors; internal jack contacts, wire run, lead bends, solder and measured package heights or clearance are not verified. The render is an offline study, not a production mesh or preview change. Original rear trace geometry credited to Gekkio (CC BY 4.0) as in the bare-board export.

### IBM 5150 16–64 KiB: 17 photographed tantalum bodies

Registered the annotated [5 V reference](https://minuszerodegrees.net/5150/misc/5150_5volt_caps_plus_16_64KB.jpg) to the pinned 960×687 [German component-side donor](https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg), using four mount holes and four independent hole checks (2.20–6.09 donor px). The [−5 V](https://minuszerodegrees.net/5150/misc/5150_5volt_caps_minus_16_64KB.jpg) and [+12 V](https://minuszerodegrees.net/5150/misc/5150_12volt_caps_plus_16_64KB.jpg) annotations are from the same whole-board reference frame; the [−12 V close-up](https://minuszerodegrees.net/5150/misc/5150_12volt_caps_minus_16_64KB.jpg) was located by the adjacent power and monitor connectors. Recorded 17 distinct, visually checked body centres picked on the donor itself, including all four pairs at the memory-bank ends. The comparison rail counts are +5 V: 6, −5 V: 5, +12 V: 5, −12 V: 1. An [independent restorer’s board](https://retrocmp.de/ibm/5150/16-64.htm) corroborates the total and the four paired capacitors.

The two boards are different specimens. The tool regenerates `docs/pcb-evidence/ibm5150-tantalums.json` from the pinned inputs with `python tools/register_ibm5150_tantalums.py src/teardown-photos/dos.webp reference-dir` (NumPy). The reference files are not redistributed. Coordinates are optical body centres, not pin centres. Rail attribution is cross-checked by location, not a donor continuity measurement. Values, pin and package dimensions, inner copper and case fit remain unverified. No runtime geometry or preview changed.

#### Offline 3D tantalum layout

`python tools/measure_ibm5150_cap_bodies.py src/teardown-photos/dos.webp docs/pcb-evidence/ibm5150-tantalums.json > tantalum-xy.json` (NumPy and Pillow) rectifies the pinned front image to nominal 279.4 × 215.9 mm and measures connected blue body silhouettes. A three-threshold check had at most 0.65 mm variation in projected extent. This is a sensitivity check, not physical dimensional uncertainty. `blender -b -P tools/render_ibm5150_cap_study.py -- tantalum-xy.json study.png study.glb` builds an offline 3D carrier with 17 separately named bodies. The exported GLB transforms were checked for all 17 centres, extents and rail tags against the evidence. Height, carrier thickness and simplified ellipsoid shape are display proxies; no leads, hidden copper or chassis mounting were inferred. No runtime geometry or preview changed.

The optional third input to the measurement tool is `docs/pcb-evidence/ibm5150-planar-top.json`. It projects 47 independently picked placements into the same datum as the tantalums. The same Blender command can render the resulting `ibm5150-populated-layout-study.json`: 36 4116 bodies (nine per bank, bank 0 soldered), six ROM sockets (U28 open, five fitted), and five expansion sockets (two rows of 31 contacts), as verified against the donor layout and [IBM Technical Reference, p. 2-3](https://minuszerodegrees.net/manuals/IBM_5150_Technical_Reference_6025005_AUG81.pdf#page=22). GLB validation checked part counts, centre agreement, bank metadata and fitted versus empty sockets. Shapes, contacts, heights and spacing shown for the packages are nominal visualization, not donor measurements; this does not infer any electrical nets or add a runtime board.

### Game Boy DMG JACK 03 exposed lead centerlines and terminal map

The same pinned [Gekkio Unit #1 component-side image](https://gbhwdb.gekkio.fi/static/dmg/gekkio-1_09_jack_board_front.jpg) now supplies all ten visible passive lead XY centerlines. Hole entries use the bare-board landmarks rather than the fitted body transform; remaining centerline points preserve the photographed bends. The fit’s independent holds remain 7.84 px RMS / 11.74 px worst in the stripped-frame working image. Bend elevation, wire radius and hidden stubs are display proxies. No electrical continuity was inferred from appearance alone.

A fresh XML export of [Gekkio’s pinned schematic](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK/DMG-JACK.kicad_sch) checks each lead’s copper area against the schematic pin identity; a changed electrical assignment is refused. Viewed as in the source photo, C1’s positive lead enters the **lower** hole (`L_FILT`), and C2’s positive lead enters the **upper** hole (`R_FILT`), consistent with the two visible silk plus marks. The 4C-64L harness entries, from its marked white wire toward the black wires, are J1.1 `SW`, J1.2 `GND`, J1.3 `R_IN`, and J1.4 `L_IN`. Jack socket internals, lead heights and complete installed harness routing are not verified.

V2 reproduction: `kicad-cli sch export netlist --format kicadxml -o jack.xml DMG-JACK.kicad_sch`; then `python tools/register_dmg_jack_03_parts.py front.jpg jack03-contours.json DMG-JACK-03.svg DMG-JACK.kicad_sch jack.xml > jack03-fitted.json`; then `blender -b -t 4 -P tools/render_dmg_jack_03_parts.py -- jack03.glb jack03-fitted.json fitted.png [fitted.glb]`. The optional binary export retains ten passive and four harness pin nodes with matching copper groups, capacitor polarity labels and original copper attribution. No runtime or preview changed.

### C64 Rev. B WG A 47284: fitted axial power capacitors

The [exhibit specimen photographed by Sven Petersen, CC BY-SA 4.0](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg) is not PAL 397220. On WG A 47284, both **C88 and C90 read 470 µF / 50 V** (silver Nitsuko CE02W sleeves); C19 reads 2,200 µF / 16 V on a black sleeve. The open original image shows the three PCB positive-end marks and the six joints. The [refurbisher's PAL comparator](https://refurbished-commodore.com/c64-s-no-397220) shows C88 at 1,000 µF / 25 V, like the pinned replica. The OEM Rev. B drawing's 470 µF / 50 V entry for both C88 and C90 is consistent with WG A 47284 in this region, but does not prove its parts are untouched factory fit. Do not swap in the other donor's C88, sleeves, or mounting geometry merely because the artwork revisions agree.

The evidence file [c64-250407-wg-power.json](pcb-evidence/c64-250407-wg-power.json) records hand-marked original axes, projected widths, and six optical terminal positions. A four-hole projective fit to the pinned replica datum yields 2.97, 10.59, and 20.28 px on three independent holdouts at 4,460 × 2,332. All six corresponding candidate CAD pad centres fall within 12.67 pixels of the independently marked joints. The higher residual at the upper-right metalwork is retained, not hidden; none of these figures is a tolerance for original drill geometry. Three projected sleeves are 31.03–31.39 mm long and 13.11–13.41 mm wide. Locations are calculated from the original photo, not substituted from CAD.

Reproduce with NumPy and Pillow:
```sh
python tools/export_c64_250407_power_study.py wg.jpg pal-397220.jpg 250407_.kicad_pcb > wg-power.json
blender -b -t 4 -P tools/render_c64_250407_power_study.py -- wg-power.json wg-power.glb wg-power.png
python tools/verify_c64_250407_power_study.py wg.jpg pal-397220.jpg 250407_.kicad_pcb wg-power.json wg-power.glb
```

The verifier regenerates the evidence byte-for-byte, rejects swapped donor/comparator and tampered CAD, and checks all three mesh-body transforms and six terminal markers against evidence and polarity. This is an offline study. Standoff, diameter in depth, sleeve-end profile, leads, solder, hidden copper, shield clearance, and case fit have not been certified. No runtime or preview changed, and no photo or third-party CAD was copied into this change.

### Atari 2600A Rev. 16: optical axial capacitor subset

The [original domestic Rev. 16 component-face donor](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg) was matched to [Atari Field Service Manual Fig. 2-9](https://vtda.org/docs/computing/Atari/FD100133_Atari2600FieldServiceManualRev02_Jan83.pdf#page=27). The two controller-port rows (C223–C230), centre pair (C231/C232), switch-area parts C233–C235 and C244 have recorded native donor pad centres and body axes. Fig. 2-9 lists C223–C235 at 1 nF (0.001 µF) and C244 at 10 nF (0.01 µF); body-band colouring is optical rather than the source of those values. The original media is not shipped. The C226 foam collar partly hides the body, so that row has no asserted projected diameter and is omitted from the study mesh.

The optics are in board-width units derived from the visible datum. The scripts produce 13 rounded capacitor bodies and matching lead-span proxies. Body diameter is a projected, not measured, depth. Lead curvature, component height, exact laminate size and case fit remain unverified. The model contains no copper or imported photo textures and is an offline fitted-part study, not a production board.

```sh
python tools/measure_atari2600_rev16_axials.py donor.jpg > evidence.json
blender -b -t 4 -P tools/render_atari2600_rev16_axials.py -- evidence.json study.png study.glb
PYTHONPATH=tools python tests/check_atari2600_rev16_axials.py donor.jpg evidence.json study.glb
```

### Parallel donor evidence batch: NES, Spectrum and Atari 800

- **NES-CPU-07:** [eight solder-side routes](pcb-evidence/nes-cpu07-rear-window.md) from the pinned original Evan-Amos photograph, with 3,676 segment samples comparing the route ridge and both flanks. A shifted route in the gap is rejected. Original routing only, not identified nets or a full PCB; 240 copper triangles in the offline test mesh.
- **ZX Spectrum Issue 4B:** [23 optical placements](pcb-evidence/zx-issue4b-memory-study.json) from the original Putnik photo: 16 RAM DIPs and seven silk-labelled axial capacitors. `python tools/measure_zx_issue4b_memory.py original.jpg` regenerates the study (Pillow). The annotated source is not redistributed. The photo-registered bounds and visible leads are not hidden pads, full-board copper or verified height.
- **Atari 800:** [23 passive bodies and 45 solder landmarks](pcb-evidence/atari800-ram-rev-f-passives.md) from original RAM card C014700 REV F, AJ163851. Unseen junctions are not filled in, and the resulting GLB is an offline placement study.

These are donor-specific offline additions across six systems, not acceptance of any complete console PCB. Work on original hidden copper, measured Z and installed mechanical fit remains open. The protected preview was not changed.

### Atari 2600A Rev. 16 solder side: two verified visible paths

The separately photographed [Rev. 16 solder-side donor](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg) adds two observed optical paths, stopping at the edges of the solder-covered ends. Contrast tests passed at 36/36 and 14/15 section samples, and the pinned extractor rejects the unrelated PAL-M image. The deterministic export generates two underside surfaces totalling 28 triangles. No identified nets, continuity claims or hidden copper; the rear donor is not assumed to be paired with the component-side donor. Reproduce with `python tools/measure_atari2600_rev16_rear_tracks.py donor.jpg > tracks.json` (Pillow, NumPy), then `python tools/mesh_atari2600_rev16_rear_tracks.py tracks.json tracks.glb`. This is offline; no preview change.

### Game Boy DMG JACK 03 mounted optical bounds

The [mounted solder-face photo by Raimond Spekking](https://commons.wikimedia.org/wiki/File:Nintendo_Game_Boy_DMG-01_-_case_opened-9923.jpg) shows a physical shell cutaway, not Gekkio Unit #1. It has the same distinctive JACK 03 copper, stepped capacitor-side outline and jack-side notch. Seven perimeter correspondences constrain a reflected affine fit of the 1,000 px stripped-photo frame to the mounted close-up. Four harness terminals, two open locator holes and two mount openings held out from the fit give **7.28 px RMS / 10.94 px maximum** in the 1,200 px crop. The component side faces inward; the socket projects from the bottom and the capacitors lie left as viewed into the rear housing. No part of the damaged wall is used to infer clearance.

The [independent, uncut CPU-03 case photograph](https://b13rg.icecdn.tech/images/GBDMG/originals/Logic_Board_In_Case.jpg) shows the same rear routing and screw-opening layout with screws removed. Rectifying both views against Nintendo's [nominal 90 × 148 mm shell extents](https://www.nintendo.com/en-za/Hardware/Nintendo-History/Game-Boy/Game-Boy-627031.html) places the paired screw centers near projected x 36 and 53 mm, y 140–143 mm beneath the top edge. The projected screw spacing is 16.805 mm and 17.418 mm in the two views, versus 16.824 mm estimated in the separately fitted jack body. Across both views, the screws and visible socket nose disagree by up to 2.405 mm in projection, not a physical tolerance estimate. The apparent socket-nose positions correspond to a cylindrical projection at the edge; they do not measure axis or protrusion.

The [Nintendo service manual](https://markfixesstuff.com/wp-content/uploads/2026/11/Nintendo-Game-Boy-Technical-Manual-World-Class-Service.pdf), printed pp. 2-12, 2-15 and 2-22, corroborates wrapping the harness around the rib and between the post and case wall, inserting it from the CPU board's solder side, and fixing the audio board by screws. Neither photo provides a calibrated boss height, jack-axis depth, hidden sidewall/cap clearance or physical tolerance for the same Unit #1. The numeric output therefore passes **planar pose comparison only**, not 3D fit. Do not integrate it as a verified seat without a vertical datum. Reproduce with `python tools/measure_dmg_jack03_mount.py case-open-9923.jpg logic-in-stock-case.jpg docs/pcb-evidence/dmg-jack-03-fitted-study.json`; photo inputs remain external.

### C64 WG A 47284: F1, L4, CR4 and filter capacitors

Using the same pinned [4,460 × 2,332 Sven Petersen WG A 47284 photograph](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg) and four chassis-hole registration points as the axial-capacitor study, this pass records five further fitted parts. F1 has **19.06 mm of optically exposed glass** at a projected width of 6.02 mm, between separately drawn metal spring clips. This is not the fuse's full length, gauge, rating, foil, fuse-end geometry, or board drill spacing. L4 has a white centre and shoulders plus four visible dark carrier corners, represented individually rather than filling the obscured underside. CR4 records its visible package contour and central dark opening, without inferring a through-hole or pocket depth. C20 and C21 retain the observed red body axes and widths (8.66 × 4.06 mm and 8.75 × 4.51 mm projected); their four visible terminal positions are kept as optical points. The nearest selected replica pads differ by 14.82–18.11 px and are comparison only, not silently substituted.

The offline GLB shares the axial study datum, so both assets can be inspected together. It contains 10 silhouette prisms, three projected axial bodies, four terminal markers and one opening marker. Heights, surface profiles, lead form, obscured package details, and enclosure clearance are not verified. No routing or runtime changes, and no original photos or replica CAD files are bundled.

```sh
python tools/export_c64_250407_filter_study.py wg.jpg 250407_.kicad_pcb > wg-filter.json
blender -b -P tools/render_c64_250407_filter_study.py -- wg-filter.json wg-filter.glb wg-filter.png
python tools/verify_c64_250407_filter_study.py wg.jpg 250407_.kicad_pcb wg-filter.json wg-filter.glb
```

### Atari 2600A Rev. 16: three additional original solder-side spans

Using the same pinned, separately photographed domestic [C015519 Rev. 16 underside](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg) and existing 1160×622 optical plane, added three visibly distinct spans on the opposite side of the central shield from the prior two paths. Tested chroma separation from neighboring solder mask at 13/14, 5/6 and 6/6 samples; also inspected the overlaid outlines. The wide straight neck is only the straight unobscured portion, not a reconstruction of its pad, branching tail or a whole net. Masked or adjacent areas that failed optical checks were left out. No paths duplicate the existing two.

The existing standalone GLB exporter supports the new evidence without changing the old two-track asset bytes. New proof: 16 underside-facing triangles in three noninteractive surfaces. Estimated optical widths do not establish actual copper thickness, hidden routing or a matched front/rear donor.

```sh
python tools/measure_atari2600_rev16_rear_tracks_expanded.py rear-donor.jpg > evidence.json
python tools/mesh_atari2600_rev16_rear_tracks.py evidence.json expanded.glb
PYTHONPATH=tools python tests/check_atari2600_rev16_rear_tracks_expanded.py rear-donor.jpg evidence.json expanded.glb
```

### Second batch: IBM mounting, NES registration, Spectrum copper, and Atari 800 motherboard connectors

- **IBM 5150 early 16–64 KiB:** [installed serial 0159618](https://www.vintagecomputer.net/ibm/5150/5150_A/sn0159618/index.cfm) is a separate clearly labelled board. Seven DRAM landmarks fit the local optical correspondence; 16 held-out landmarks give 1.939 px RMS and 4.017 px maximum at the 1200 px working width. One front-edge retaining screw corresponds to the desk donor’s mount land within 8.05 px. [IBM service manual pp. 3-107–110](https://www.minuszerodegrees.net/manuals/IBM/IBM_5150_Hardware_Maintenance_and_Service_6025072_AUG81.pdf#page=282) documents the screw and slide-lock supports and approximately 12.7 mm release travel. Run `python tools/register_ibm5150_case.py src/teardown-photos/dos.webp docs/pcb-evidence/ibm5150-planar-top.json installed.jpg` (NumPy/Pillow). The wrong installed comparison photograph is rejected. No inferred standoff elevation, count, complete tray mapping or screw dimensions.
- **NES-CPU-07:** [seven more rear routes](pcb-evidence/nes-cpu07-north-east.md), plus a cross-face calibration for all 15. The fitted transform independently predicts four mounting apertures and 12 visible endpoints. Projection does not move the routes to the front face or prove continuity.
- **ZX Spectrum Issue 4B:** [three separate visible metal segments beside IC6](pcb-evidence/zx-issue4b-ic6-copper.json) from the pinned Putnik donor. Tested outlines remain disjoint across three thresholds and triangulate without loss. `python tools/trace_zx_issue4b_ic6.py putnik.jpg` (Pillow/Shapely) regenerates the mask report; routes outside the visible area are not extended or identified as nets.
- **Atari 800:** [116 connector contacts, ten housing ears and five mounting axes](pcb-evidence/atari800-motherboard-socket-bank.md), measured on Dale Mahalko’s motherboard. Independent Sams p. 15 corroborates the relative socket arrangement. No per-slot RAM wiring, seat height or clearance is inferred.

This batch is offline evidence, not approval of a complete or fabrication-accurate PCB. No preview changed.

### DMG-01 assembled headphone aperture: exterior projection only

The [original assembled underside image](https://b13rg.icecdn.tech/images/GBDMG/originals/DMG_Bottom.jpg) in the [G06184423 teardown](https://b13rg.icecdn.tech/Gameboy_DMG/) (CPU-03/LCD-05, not Unit #1) provides a check independent of the internal views: the visible aperture centre is **toward the front from the case seam**, not centred on it or behind it. Seven inner-bore boundary marks and five withheld marks in an 1,100 px width working image give 49.31 px projected offset, or 15.20% of the local visible shell-body silhouette height (excluding the battery-cover lip) and 1.091 times the apparent bore diameter. These are image ratios, not mechanical millimetres. The body view does not share a measured datum with the interior photos; standard plug diameter and Nintendo's nominal case thickness must not be used to infer physical jack-axis depth or PCB-seat height. No calibrated same-donor side view or mechanical clearance source was verified.

Reproduce with `python tools/measure_dmg_jack03_side.py dmg-bottom.jpg > dmg-headphone-axis-projection.json` (NumPy). The photograph is an external, digest-pinned reference only. For a later mesh, compare the seated model from an equivalent bottom-camera view and ensure the opening is on the observed side of the seam; exact signed Z and clearance remain blocked on a dimensional source.

### Atari 2600A Rev. 16: two-face mounting-aperture alignment

Pinned the known [component-side original](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg) and the separate [solder-side original marked C015519 REV 16](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg). Fit the optical transform using five corresponding mounting aperture centres (three outer, two inner). The fourth outer aperture is not visible in the front image; no anchor was invented there. Rear X is reflected only after applying the existing corner-based rectification. Eleven independently selected visible outer lead/solder landmarks around C223–C225, C233 and A203 were not used in the fit: 4.497 rectified px RMS and 8.661 px maximum error (measured in the 1160-wide plane). This is a photo alignment error, not a metric tolerance or a known factory hole diameter. The checker rejects swapped donor inputs.

Reprojected all five already-verified underside ribbons, including both edges, into the front donor-width plane without adding or extrapolating any trace. The mesh check confirms each transformed XY centreline, original underside winding and noninteractive nodes. The front and rear are separate photographed specimens. No enclosure, original screw stack, installed gap, or laminates' registration marks are asserted by this proof.

```sh
python tools/register_atari2600_rev16_faces.py front.jpg rear.jpg --tracks docs/pcb-evidence/atari2600-rev16-rear-tracks.json docs/pcb-evidence/atari2600-rev16-rear-tracks-expanded.json > registration.json
python tools/align_atari2600_rev16_track_glb.py rear-first.glb registration.json first-aligned.glb
python tools/align_atari2600_rev16_track_glb.py rear-expanded.glb registration.json expanded-aligned.glb
PYTHONPATH=tools python tests/check_atari2600_rev16_face_registration.py front.jpg rear.jpg registration.json docs/pcb-evidence/atari2600-rev16-rear-tracks.json docs/pcb-evidence/atari2600-rev16-rear-tracks-expanded.json rear-first.glb rear-expanded.glb first-aligned.glb expanded-aligned.glb
```

### C64 WG A 47284: optically measured CN2 and CN3 connector contacts

The [original component-side donor photograph by Sven Petersen](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg) (CC BY-SA 4.0) shows twelve gold-toned CN2 contacts and six silver-toned CN3 contacts. The source's boundary labels orient both rows right-to-left as numbered in the official comparison frame. The reviewed module replaces the two old 28-contact stylized rows with these 18 body-only contours. The finishes describe visible colour, not laboratory identification of plating composition.

The export detects left/right edges across seven image rows per contact, fits the side lines, and checks three withheld rows (worst edge discrepancies: 4.04 px CN2, 1.50 px CN3). This is a 4,460 × 2,332 image. Whole-contact centres, picked independently from the outline fits, are compared afterwards with the pinned replica Pad XY projected through the four chassis holes of the earlier power study; the maximum residual is 6.00 px at CN2 and 6.17 at CN3. Measured pitch ranges 3.853–4.038 mm and 3.877–3.975 mm, respectively, in the comparison datum. No replica pad polygons are imported. The evidence preserves the darker case-lip and mask-transition margins as deliberately unmodelled. It does not establish contact thickness, covered routes, reverse-side geometry or physical mating tolerances.

```sh
python tools/export_c64_250407_edge_contacts.py wg.jpg 250407_.kicad_pcb evidence.json contacts.mjs
node --test tests/test_c64_observed_top_contacts.mjs
```

The two meshes are placed above the existing board solely by a small render separation, not a physical Z measurement. They are inert, contain two triangles per observed footprint, and have no raw imagery. The Node test verifies true support by the actual plate mesh, the correct face normals/materials and observed counts, no hit targets, and removal of placeholder fingers in the region. No asset from PAL 397220 or a Rev. A donor is allowed; input hashes are checked.

### Third pass: trace mesh and original mounting details

- **IBM 5150:** [13 front-side ISA inter-slot trace spans](pcb-evidence/ibm5150-isa-span.json) from German's 3206×2294 [original photo](https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg), CC BY-SA 3.0. The extractor checks 975 cross-sections, tests three threshold levels and rejects a spurious path in a clearance gap. The GLB has 158 upward-facing triangles, no textures or hit targets. Measurement is optical, limited to visible spans and does not reconstruct pad joints or assign net names. Run `tools/trace_ibm5150_isa_gap.py` on the original JPEG; feed the JSON into `tools/build_ibm5150_isa_gap_mesh.py` (Shapely 2.1+); validate with `tools/verify_ibm5150_isa_gap.py` passing the JPEG, JSON and GLB. The optical surfaces are derived from German's photo, attributed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/); the source image is not redistributed.
- **Spectrum:** [four observed front-facing surfaces](pcb-evidence/ZX-ISSUE4B-FRONT-STUDY.md). The shared `build_pcb_optical_front.py` builder retains the checked ZX output byte-for-byte and is reused for the IBM surfaces.
- **NES-CPU-07:** [20 visible laminate sections and nine mounting-aperture landmarks](pcb-evidence/nes-cpu07-optical-laminate.json). Both source photos are pinned; gaps between observed boundaries are not closed, and the partially hidden apertures are not treated as drilled specifications. Run `tools/export_nes_cpu07_optical_laminate.py` and `tools/verify_nes_cpu07_optical_laminate.py` with the pinned donors and earlier registration.
- **Atari 800:** [five-socket offline 3D study](pcb-evidence/atari800-motherboard-socket-bank-study.md) verified with position metadata, 10 housing-ear anchors and 116 contact markers. No height, mating clearance or cage elevation is implied.

The C64 top contacts are the only runtime change in this batch. The other assets and fit evidence are offline studies. No finished-board or preview-deployment claim.

#### Independent Rev. 16 view inside lower housing

[Chester's documented domestic Rev. 16](https://chester.me/archives/2019/02/renovating-an-atari-2600-av-mod-capacitors-and-power-adaptor-replacement/) includes a [board inside its lower shell](https://chester.me/img/2019/02/atari-board-with-mod.jpg). The photo shows the right/left aperture pattern and readable revision near the left joystick connector. In this third specimen, the photographed replacement capacitor, aftermarket video board and wiring, drilled A/V jacks and absent RF box are excluded. A planar transformation from four visible/extrapolated board-edge intersections predicted four independent aperture centres at 4.784 px RMS (6.495 px max in the 700 px-wide photograph). This supports the observed placement and orientation only, not original brackets, screw use, any Z dimensions or closed-case clearance. A straight-on lower-housing survey of the stock Rev. 16 console with the bare supporting bosses visible would be needed for actual in-case geometry.

```sh
python tools/register_atari2600_rev16_in_case.py front.jpg chester-installed.jpg > installed-registration.json
```

The script refuses a different installed photo, including the known PAL-M comparison. Media was not redistributed.

### C64 WG A 47284: six visible cassette-contact tail fragments

Traced the six visible masked-copper fragments directly below the CN3 contacts in [Sven Petersen's 4,460 × 2,332 WG A 47284 photograph](https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg) (CC BY-SA 4.0). Using the original photo's green-to-red chroma contrast, the export measures each side on five scanlines and checks four withheld scanlines. Largest observed edge residual and threshold sensitivity were each one pixel. The four-hole projective datum from the earlier power study maps the replica F.Cu paths only for an independent comparison: the maximum original/candidate centreline difference was 5.59 px, and separately picked solder joint centres differed by up to 6.08 px. Replica geometry does not enter the rendered outlines.

This is the observed contrast on the component face, cropped to photo rows 198–214. It does not reach into the obscured plating transitions or solder joints, certify continuity or net names, model the back face, or establish plating thickness. Runtime draws one inert surface mesh with a small anti-z-fighting offset, and no hidden paths or back-side copper. The original photo is not bundled.

```sh
python tools/export_c64_250407_cassette_tails.py wg.jpg 250407_.kicad_pcb evidence.json tails.mjs
node --test tests/test_c64_cassette_tails.mjs
```

The exporter regenerates the evidence and packed renderer data byte-for-byte and rejects the PAL comparison donor. The integration test verifies six separate top-facing, non-interactive fragments supported by the board mesh, clear of the previously added contact surfaces, without degenerate triangles.

### Atari 2600A Rev. 16: mounted-underside runtime candidate

The two checked, reprojected rear GLBs are packed into natural front donor photo fractions by `tools/pack_atari2600_rev16_rear_runtime.py`; this preserves measured ribbon widths and both winding and alignment. The original images and binary intermediate files are not shipped. The pinned input digests reject swapped or changed data. The tool exits rather than rendering unpinned data.

In the room, all five partial rear tracks sit at the existing laminate's mesh underside with a fractional anti-flicker offset. This uses current scene dimensions, not an asserted physical height, chassis clearance or shell fit. All traces are non-raycastable and explicitly hidden in the mounted model. The camera cannot see them above the board; below, the opaque floor would conceal them. The existing 3D panel states this limitation. The parts, lid, case, scene camera and public controls are unchanged; no reversed face is painted on top. An underside inspection view would need to be explicit, separate from the installed machine, and honestly distinguish the two donor specimens.

The focused Three.js test checks five paths, 44 underside triangles, downward normals, board perimeter and modeled apertures, no pick hits, and laminate/floor occlusion. The existing teardown harness also checks the hidden layer in each device-size/camera scenario. No hidden section, trace endpoint inside a solder joint, net identity or stock Z is inferred.

### DMG JACK 03: actual scene insertion gate

A fitted JACK 03 GLB with the original nine-region rear copper and fourteen schematic-checked pin nodes was compared against the **actual Three.js lower-case mesh**, not a substituted box. Run `node tools/check_dmg_jack03_scene_fit.mjs fitted.glb docs/pcb-evidence/dmg-jack-03-installed-optical.json` from `vintage-workbench-ui`. At case source commit `29c6b190a2e63bcfe0037d248c55aca684376406` (`room-teardown-case.mjs` SHA-256 `9123924c414f341e3fbc9fe7169c6604d3582e4921295707c26bd429cd34fa6b`), the two independent socket projections bound x to 44.189–44.588 nominal shell mm. In that interval, rays at three x samples hit the shell wall at all seven elevations across the lower-case rim. 55 of 640 distinct projected laminate vertices also fall inside the bottom-wall region of the current case footprint. This demonstrates a real scene-model obstruction, not a physical clearance measurement or proof of exact jack elevation. A fixture with the wall path open clears the probes but remains unadmitted, because the physical boss seat, port axis and capacitor/lead envelope are unknown. Do not replace the existing assembly placeholder with this fitted asset as though it were seated correctly.

The optional offline test suite needs the generated candidate and pinned seat report (no binary or source photograph is vendored): `JACK03_GLB=fitted.glb JACK03_SEAT=docs/pcb-evidence/dmg-jack-03-installed-optical.json node --test tests/test_dmg_jack03_scene_fit.mjs`. No runtime or preview changed.

### Protected-preview scene integration

The source for the runtime candidate includes the C64's six directly observed cassette trace fragments, the [Spectrum's three exposed IC6 copper segments](pcb-evidence/ZX-ISSUE4B-RUNTIME-EVIDENCE.md), and the [Atari 800's four seated RAM and OS sockets](pcb-evidence/atari800-installed-guide.md). The Spectrum's fourth optical segment is not installed because a generic RAM package currently occludes it. Each copper patch remains inert. The Atari 2600 original rear fragments stay underneath the modeled laminate and hidden in the seated case. The Game Boy verified wall collision prevents installing the JACK 03 as though it were measured in three dimensions. No hidden routes were invented and no system is certified as fully reconstructed.

### Game Boy: raw shell scan measures the true front notch and rear mounting rings

[Wesk's original-console 3D scan archive](https://bitbuilt.net/forums/threads/dmg-gameboy-scan.4479/) provided a separate front and rear shell mesh, with 1,249,987 and 1,249,992 vertices respectively. Scan envelopes of 90.27 × 148.03 and 90.17 × 148.09 plan units are consistent with the official nominal 90 × 148 mm envelope; no post-hoc scaling was applied. The author supplies these files for reference and warns of artifacts in poorly lit or occluded regions. Use the numbers below as measurements from this scan only, not OEM drawing dimensions or evidence that it is the exact Unit #1 mould. No raw or derived scan mesh was incorporated.

- **Rear shell:** Two positively identifiable audio mounting rings sit at the bottom just inboard of the phone-jack area. Nominal sample near the lip gives centers `(X,Z)=(-10.6820,-63.6425)` and `(5.3681,-63.6211)` in the rear scan frame. Three face-level cuts and alternating angular holdouts gave maximum radial residual 0.0398 scan units. The sampled annular faces have near-equal Y medians (−6.6392, −6.6339), but the range across chosen lips and scan depths is about 0.19; this is a local datum, not a measured screw axis/seat tolerance.
- **Front shell:** A real U-notched end wall, absent in the current procedural case, opens up toward its mouth between the side lips. The curved clearance lip fits an XY arc centered at `(-1.6700,2.0988)`, radius 3.2576 scan units, about 4.1630 units toward the front from the adjacent lip samples, with <=0.0417 scan-unit radial holdout residual across three end-wall slices. It describes plastic clearance, not the inner bore or exact electrical jack axis.
- **Fit still blocked:** The scanned rear ring centers are 16.0501 scan units apart; the independent fitted Unit #1 component silhouette study estimated 16.8238 mm. The 0.7737 difference is not explained by the scan circle residuals. It could reflect provisional optical scale, a mould revision, or remaining datum uncertainty; it does not prove a real part would collide. Do not silently rescale the sub-board, move bosses or shift the wall to remove the discrepancy. A calibrated fit needs common front/rear seam registration, a known matching case mould, the actual side elevation or PCB/jack mount datum and the fitted capacitor/lead envelope.

Reproduce with `python tools/measure_dmg_scan_seat.py BackScan.obj FrontScan.obj docs/pcb-evidence/dmg-jack-03-fitted-study.json` (NumPy), using the digest-pinned external OBJ members. A swapped or changed member is rejected. No runtime or preview changed.

### NES-CPU-07 underside study in the existing teardown

The [underside view](NES-CPU-07-REAR-VIEW.md) shows 15 visible original rear paths without replacing the in-place component-side exhibit. The mesh is noninteractive and the display copy is marked as a study, not proof of how the board was installed. The existing lower case is unchanged. No undocumented traces, heights, or closure are implied.

### IBM 5150 completeness pass

The seated teardown now includes 51 photo-located support-package body proxies and 63 visible discrete placements, including the 17 registered tantalums. Existing populated memory banks, six ROM sockets (one empty), and five expansion slots remain. Package families and surface heights are approximate; unlabelled placements do not imply exact pinouts or original vendor part numbers. Thirteen component-face ISA spans from the pinned original were added as noninteractive geometry. They are a subset of visible routing, not the original netlist, rear face, or inner planes. Reproduce the generated data using `tools/pack_ibm5150_population.py` with the published tantalum and ISA span evidence. The existing case and board remain still as the cover slides forward before lifting to park, reflecting [IBM service p. 3-98](https://www.minuszerodegrees.net/manuals/IBM/IBM_5150_Hardware_Maintenance_and_Service_6025072_AUG81.pdf#page=273). The travel is at scene scale and not a measured millimetre value.

### DMG JACK 03: detached room exhibit

The Game Boy teardown offers independent **Headphone board** and **Headphone copper** views using the same fitted, checked DMG JACK 03 geometry (not photographs). The component view shows the socket, all three chokes, both electrolytics, their ten registered visible lead paths and the four harness ends. The rear view presents all nine traced copper regions as nonselectable geometry. A display plinth supports the detached model; it is intentionally not fitted to the factory screw bosses or a substitute enclosure. The real switch contacts within the jack, exact side geometry, solder/plating, full harness route, and component-to-case clearance are not represented. This exhibit does not complete the CPU-04, LCD-06 or Type A2 boards.

The generated `src/dmg-jack03-exhibit-data.mjs` is derived from the pinned optical-study GLB with `node tools/pack_dmg_jack_scene.mjs fitted.glb` (uncompressed source SHA-256 `28877d8035e6e5b33c3c061dfd4c43f2b2dc925c42356173757598f825447c47`). Copper artwork source: [Gekkio DMG-JACK-03.svg](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK/DMG-JACK-03.svg), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); traced polygons were tessellated and clipped. Component placement reference: [Gekkio Unit #1](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Derived exhibit geometry is CC BY-SA 4.0 separately from application code. Raw photographs, the shell scan, and original source drawings are not bundled.

### Atari 2600A Rev. 16: broad fitted front population

The [original C015519 Rev. 16 component side](https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg) is the placement datum. [Atari service-manual Fig. 2-9](https://vtda.org/docs/computing/Atari/FD100133_Atari2600FieldServiceManualRev02_Jan83.pdf#page=27) provides part references. The room replaces the small legacy generic parts layer with 102 roughly modeled fitted bodies, plus the five existing named assemblies: A200, A201, A202, J200 and R234. Locations are picked in the natural donor view; package shapes, obscured portions like C226 and C238, lead bends and height are study proxies. V01 is a small fitted board with unverified internal identities. This layer does not imply electrical values for unannotated parts, original tool tolerances, or a full verified BOM. A small number of side parts occluded by the cartridge plastic or soldered modules remain unplaced rather than guessed.

Seven visible copper contours supplement the earlier three front fragments. They terminate within the photo's visible spans; there is no electrical claim for the broad masked area around J204, hidden routes, or continuity between visible fragments. The previous five rear ribbons remain explicitly hidden under the installed board. Geometry is noninteractive and batched by material; existing teaching targets, case and control behavior are unchanged.

The focused test checks all 102 non-textured package groups, unique IDs and photo-plane locations, and checks preservation of the five named targets, the earlier three front fragments, and all five hidden rear spans. The optical QA overlay combines the public-domain source and local diagnostic markers only, not a deployed texture.

### C64 broad Rev. B replica layer

The C64 now has a broad two-face educational comparison from the pinned [bwack 250407 Rev. B replica](https://github.com/bwack/C64-250407-Replica-KiCad/tree/9bf17bb868248b12fb12210d66be3a37ec4ab832), rather than a claim of factory-correct routing. The CAD inventory includes 6,552 routed segments, 574 vias, 1,217 pad records, 227 footprints spanning 215 named and 12 mechanical placements, and both polygonised copper and mask faces. The generated transparent 2,300 × 1,203 surface layers are not board photographs. Front/back copper contours number 887 and 1,029 respectively before rasterisation. The rendered layers are clipped to the existing display plate and the two photographed contact rows/six short cassette-tail fragments are preserved on top in their marked region, with replica data omitted there. The separate **Replica underside** study does not purport to be the underside of the photographed hardware.

On the component side, new batched generic 3D bodies represent 195 labelled CAD placements and the 20 others are represented by retained original or existing architectural landmarks and component meshes. This includes optional alternative positions from the CAD and approximate family body/height models, not verified population of every original approach. Eight projected donor placements override the replica values/geometry: C19, C20, C21, C88, C90, CR4, F1 and L4. C88 retains the exact photographed 470 µF/50 V (the PAL donor and replica differ). Heights, mounting, dimensional precision and physical electrical continuity are not established. Both front and back remain explicitly replica-derived except the marked observed original parts.

The C64 scene data is kept separate under CERN-OHL-1.2, with upstream source/version, modification dates and reconstruction instructions in [the licence and source notice](../src/teardown-pcb/C64-REPLICA-NOTICE.md), exact licence, and preferred editable native source compressed with the converter and contributing optical data. Do not deploy the derived textures or packed placements without that notice, the unchanged license and downloadable native-source packet; the current exhibit includes third-party reference links but no original board raster in these textures.

### Completeness-first scene batch

This batch expands layout coverage without claiming complete original artwork. On the NES CPU-07, 89 photo-located fitted bodies replace most generic entries; a separate faint optical mask on each face is an **appearance approximation**, alongside the 15 explicitly checked rear spans. Mask gaps do not establish missing or present connections. The Spectrum Issue 4B gains 120 fitted passives and 16 DRAMs from original imagery; a more comprehensive external CAD comparison remains local-only pending reuse permission. The Atari 800 Rev F RAM card adds 12 IC bodies, 23 full visible passives, one partly seen body, 22 edge fingers and six observed trace fragments. The C64 replica view represents 215 named positions and source CAD copper on both faces with an in-preview native-source archive and licence, while measured donor portions remain distinct. The Game Boy JACK 03 is clearly detached; the seated case is unchanged. Heights, occluded bodies and incomplete original routing remain qualified in each exhibit.

## Completeness-first batch: component bodies and visible trace breadth

This batch prioritizes filling positions and route corridors before dimensional
refinement. Component envelopes are approximate. Optical copper follows visible
donor evidence, not guessed continuity; optical appearance is not a netlist.

- **IBM 5150:** component-face original-photo routing across 36 manually bounded
  corridors, preserving the 13 independently measured ISA spans. Back and
  internal planes remain unrepresented.
- **Atari 2600A:** Rev. 16 original-donor copper on both visible faces, with a
  detached underside preserving five checked paths and an opaque lower EMI
  shield. No routes inferred underneath the shield.
- **Atari 800:** the AB612981 processor card now uses 27 fitted bodies
  including the retained named parts, 28 measured J101 contacts, and a
  noninteractive front optical routing pass. The installed motherboard also
  replaces placeholder parts with 195 photo-located 3D bodies and adds
  approximate front routing. Both rear faces remain unrepresented.
- **NES:** the detached NES-SW-02 component face uses actual mounting and lead
  positions with approximate 3D switches, LED/light guide, bracket and harness.
  The separate solder face still shows only its seven observed copper regions.
- **ZX Spectrum:** Issue 4B board has 364 apparent front copper regions with
  the 12 previously checked fragments kept separate, plus fitted support
  packages, socket and coil. No revision-matched rear released.
- **C64:** upgraded nine Rev. B fitted connectors, fuse/switch assemblies and
  headers from proxy blocks. Replica copper and placement geometry are
  unchanged; RF internals remain unrepresented.

Exact enclosure travel, part dimensions, hidden tracks and some variant-specific
mechanical details remain open. This batch is not an all-board closure claim.

### Game Boy detached DMG-CPU-06 completeness pass

The fitted component exhibit models 47 visible donor bodies on the front (including four ICs, crystal, fitted cartridge/link/DC/harness connectors, volume wheel, switch, battery contacts and visible passives/filters), plus the rear display ribbon socket. The approximately positioned donor bodies are real 3D geometries. Eight major parts have the existing interactive teaching cards. The model is expressly a **DMG-CPU-06 detached study** and does not replace or imply the mounted CPU-04 board. Parts outside the motherboard, obscured body ends and unpopulated footprints are not counted. Heights, packages, through-holes and outlines are approximate; minor passives behind connectors, drill plating and the solder-side shield assembly are not claimed. The rear shield is intentionally hidden in the copper view.

Component coordinates are estimates derived from [Gekkio's Game Boy Hardware Database, unit G24364283](https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html) (CC BY-SA 4.0). The placement data is made available under the same license. Component-face donor SHA-256 `ceb4a843f07671bcc70275f2d2aee54927b7bb278f3b371df19c6c48914c340e` and solder-side donor SHA-256 `0906df78fff1a43c36f040cbd53f73fe80707c6a54fb10e73983b61008f58299`. The donors are not distributed as part of the runtime.

Both copper faces use [Gekkio's DMG-CPU-06 traced SVG after scans by Alex (ArcadeTV)](https://github.com/gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-CPU-06/DMG-CPU-06.svg), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and source SHA-256 `527d2cc66b8b3bf4deea930e731985b27c2767ebc3f3d66facf33c7b7dc7040c`. Converter verifies the pinned input, removes the raster layer, recolours traced SVG layers, crops to the two board faces, flips the rear into solder viewing orientation, and emits two palette PNG masks. These depict the routes from the original artist's vector study, not photos, inferred nets, measured wire gauge or continuity certification. Comparison only: [Natalie the Nerd's stripped PCB scans](https://github.com/nataliethenerd/boardscans/tree/main/DMG-CPU-06) also show the four-sided CPU fanout, two memory fanouts, large ground fill and the staggered cartridge pad geometry. No Natalie scan pixels or derivatives are used; no explicit reuse grant was found in that repository. The solid PCB clips the masks around selected physical openings, and each copper object rejects raycasts.

Reproduce: `python tools/pack_dmg_cpu06_copper.py <pinned-SVG> src/teardown-pcb` (Python/Pillow and Inkscape). No raster background is retained.

## Follow-up: connectors and RF assembly

- The IBM 5150 planar now separates both power headers, both eight-lever
  switch banks, the keyboard and cassette connectors, the speaker header,
  and the empty coprocessor socket into distinct fitted bodies.
- The NES CPU-07 donor's ALPS RF module has an installed 3D frame and fitted
  package bodies plus two detached views (visible solder face and shield).
  Its visible etched isolation artwork is approximate, not a continuity
  map. The shielded circuitry is not made up.


### Game Boy detached DMG-LCD-06 display and control board

The front assembly display replaces two generic shapes with approximate geometry from [Gekkio's March 1992 G24364283, stamped 203-19](https://gbhwdb.gekkio.fi/consoles/dmg/G24364283.html). It includes LCD frame/panel, driver packages and flexes, mounted passives and LED, round speaker, and tactile D-pad/A/B/Select/Start contact patterns. The rear view shows the fitted 18-pin Sharp IR3E02 bias package and its surrounding capacitors, resistors, diodes, transistor and contrast wheel, along with the six J1–J6 exposed physical jumper wires, contact clips and speaker harness. There are 15 front object groups and 33 rear body/position groups; do not count these as 48 unique electrical components because the visible sides of packages and contacts can be physically related, and some groups model board features. The exact rear electrical labels and 21-position main flex were checked against [Gekkio's measured DMG-LCD-06 schematic](https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-LCD-06/schematic/DMG-LCD-06.pdf) (CC BY 4.0). Contact and lead geometry is visual, not a pinout.

The front PCB has a noninteractive optical tint mask of selected exposed track areas, built from dark contrast and green hue in the original revision-matched front photograph, restricted to hand-inspected observable corridors and clipped at the 3D plate cutouts. No photographic background or colours are reused. Apparent edge/annular fragments and incomplete or occluded trails are not an electrical map. Copper hidden under the display, fitment and rear soldermask remains unverified and is not supplied from a different revision. The exact-revision [HDR stripped images](https://github.com/HDR/Nintendo-Scans/tree/main/DMG-LCD-06) are licensed CC BY-NC-SA 4.0; none of their images or derivatives are used here.

Fitted donor-derived placements and the optical front mask are adapted from Gekkio's G24364283 Game Boy Hardware Database photographs, licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and made available under that same license. Original front SHA-256 `8944809a9e8d8cf291f885c590bb19c21114b5e98af485b88dbc587ad3509679`, rear SHA-256 `64585e9cffe971c14dd2c85cfd9bb182a8745d6f9193d965038553f5ded2a5ac`. The donor photos are references and not distributed as runtime assets. Reproduce: `python tools/pack_dmg_lcd06_optical.py <G24364283_05_lcd_board_front.jpg> src/teardown-pcb/dmg-lcd06-observed-front.png` (Python/NumPy/Pillow/SciPy).

### Atari 800 OS personality card

The original C012989 Rev E card now has 23 observed fitted bodies, 22 front
edge contacts, two apertures, and visible front copper represented as an
approximate noninteractive appearance layer. The three OS/floating-point
ROM explanations are selectable. The donor's hidden and reverse routing is
not supplied. See the linked source and reproducibility instructions in
[the personality card evidence](pcb-evidence/ATARI800-OS-PERSONALITY-OPTICAL.md).

### ZX Spectrum Issue 4B fitted inventory correction

Four previously duplicated upper-bank memory bodies are removed. The
16 original DRAM positions are unchanged. The support set now includes
18 additional distinct fitted power, discrete and connector components
rather than overlap with the RAM row. Existing noninteractive approximate
front copper remains. See [fitted evidence](pcb-evidence/SPECTRUM-ISSUE4B-FITTED-COMPLETENESS.md).

### RF module and C64 factory inventory follow-up

The Atari 2600A teardown now includes a detached CA012174 RF service-module
comparison with 18 placed 3D packages and their leads. It does not claim the
exact installed revision or depict routing blocked by shielding. See
[component study](pcb-evidence/ATARI-RF-B-COMPONENT-STUDY.md).

The C64 Rev. B replica positions were reconciled with 208 identifiable factory
electrical designators. Positional inclusion does not prove fitted status on a
given unit. The original form of the folded VR2 heat sink, with its retaining
head, is modelled. Socket bodies and shield/guide details remain gaps. See
[factory cross-check](pcb-evidence/C64-OEM-REV-B-COVERAGE.md).

## Installed assemblies and inspection

Installed views now share one physical assembly. Choosing an installed item
moves the inspection camera and keeps adjacent parts in place. Separate
source comparisons (a different PCB revision or an underside that is not
visible in the case) remain labelled and use separate views. The panel's
**Back to assembly** control restores the open-case view.

- The Game Boy uses the reconstructed JACK 03 geometry at the lower-edge
  socket in the rear case, replacing the older proxy. The original housing
  shows the solder face. The LCD-06 display board sits on the inside of the
  removed front shell. The [Unit #1](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html)
  record confirms the CPU-04/LCD-06/JACK 03 combination. These mounts and
  housing clearances are approximate scene geometry; CPU-06 is a separate
  revision and is not installed in this cutaway.
- The [Atari 800 expanded example](pcb-evidence/ATARI800-INSTALLED-CARD-LAYOUT.md)
  shows the motherboard, rear processor card, three upright RAM cards and
  frontmost OS card simultaneously in socket order. Two RAM slots reuse the
  same reference model; card heights and the rear CPU socket are approximate.
- The NES front-left [switch assembly](NES-SW-02-ASSET.md) is seated behind
  the original controls. The CPU-07 component face still uses a
  [flipped teaching orientation](NES-CPU07-MOUNTED-ORIENTATION.md), not
  the factory solder-face-up orientation.

### Atari 800 power/I/O sideboard

The installed assembly now includes the right-hand CA014171 sideboard.
The Power and I/O view focuses it without hiding the motherboard or
CPU, RAM and OS cards. Both interconnects and all four front-right
console switches are individually identified. See the
[sideboard evidence](pcb-evidence/ATARI800-POWER-IO-SIDEBOARD.md).

### Installed and auxiliary PCB coverage

This pass adds the seated Game Boy Type A2 converter and both detached
study faces (including 18 visible underside fragments); the fitted and
separately identified comparison Spectrum RF modules; and the correctly
turned, solder-face-up NES assembly. The NES's component-face study
remains selectable without implying that it is installed that way.

The C64 now includes the perforated VIC-II shield, RF openings, expansion
shield ribs, and nine socket bodies. C204's pads stay in the replica
routing, but its unfitted position no longer sprouts a component.
The Atari 800 power/I/O board shows six documented component-face copper
fragments, and the IBM adds a detached monochrome/printer adapter with
photo-located visible parts and rough component-face artwork.

This does not establish complete routing on either face. There is still
no reusable, verified same-revision original artwork for several reverse
or internally shielded layers. See the per-board evidence notes.

### Further fitted coverage

The Game Boy's installed CPU-04 now carries a photo-registered fitted
population and clearly approximate front route fragments. Its original
stamped plate still obscures the rear; no unobserved traces are implied.
The C64 has a separate open cartridge guide and CN6 socket. The NES's
installed 72-contact cartridge connector now has a proper open slot
and opposing spring leaves. The Spectrum Issue 4B gains fitted heatsink,
keyboard sockets, links, cassette socket detail and speaker. The Atari
800 power/I/O board now has eleven observed span fragments and more
port, interconnect and power-component detail. IBM's optional diskette
adapter is a detached component-side exhibit, not falsely mounted in
the photographed 16–64 KiB machine. No missing rear routes are guessed.

### IBM 5150 assembled expansion cards

[IBM's 1981 Product Announcement, printed p. 11 fig. 1](https://www.minuszerodegrees.net/5150/doco/IBM%20Product%20Announcement%20-%20IBM%20PC%205150.pdf#page=11)
recommends the monochrome display/printer adapter in slot 2 and the
diskette adapter in slot 5 (viewed from the front). Both are now shown
seated together on the early planar in the PC's base. The planar's DIN
connectors face the case rear. The outer gold fingers set each card's
longitudinal fit in the corresponding ISA socket, while the expansion
brackets register separately to the rear chassis. Camera inspection
does not remove the other card or the motherboard. This is a
representative option configuration assembled from separate original
donor studies; case clearances and bracket heights are illustrative.
Neither reverse-side signal routing nor obscured copper is inferred.
