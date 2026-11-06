# Vintage hardware fidelity pass

2026-11-06. Private, original procedural geometry. Built from checkpoint `354d882`.
This is a reference-led interpretation, not a dimensionally certified replica.
No product photograph, logo, proprietary font, ROM or new dependency is shipped.
Existing public-release, trademark and third-party distribution gates remain open.

## Changes

- **Game Boy:** 90:149:33-inspired shell proportion and depth, broad lower-right
  curve, centered native LCD, narrower correctly sized cross pad, diagonal A/B
  pair, left-offset angled Select/Start pair, six diagonal speaker openings,
  battery indicator and functional button/utility markings. The native 160×144
  surface and all eight physical input targets remain registered. Controls sit
  in front of the shell even during key travel.
- **DOS PC:** adjacent 5.25-inch drive bays, drive levers and front vent slots,
  deeper vented CRT housing, left F1–F10 keyboard bank and right numeric pad.
  The shelf PC now has a landscape monitor rather than a tall compact-computer
  silhouette. Numeric-pad direction keys animate from accepted arrow input.
- **C64:** staggered period-style layout, RUN/STOP and SHIFT LOCK, paired cursor
  keys, four separate function keys, longer spacebar, ribbed upper housing and
  shell seam. Keyboard bindings remain browser key codes; key labels are original.
- **Atari 800:** purpose-built keyboard rather than a modern PC clone, vented rear
  cover, cartridge-cover seam, vertical right-hand amber system-key column and
  four front controller ports. RESET remains visual only, matching the existing
  limited runtime rather than inventing a reset action.
- **Spectrum:** forty low rubber-style keys, dedicated CAPS SHIFT, SYMBOL SHIFT
  and BREAK SPACE legends, small BASIC command legends and layered case seam.
- **NES:** front-loading lid seam, crosswise top grille, two front controller
  sockets, power/reset markings and separate marked A/B/Select/Start controls.
- **Atari 2600:** four-switch wood-front variant, black top fins instead of wood
  strips, inset cartridge surround and neutral functional switch markings.

Functional printing uses one 1024×512 atlas. Shelf-only opaque plastics use a
128×128 swatch atlas, then batch across nested geometry. Live keycaps, framebuffers,
nameplates and mutable surfaces remain separate. The existing limits of fewer
than 310 visible meshes and 125,000 triangles remain unchanged in the regression.
The inert-hardware accounting limit also remains below 120 batches.

## References consulted

Sources checked 2026-11-06. Images were inspected as visual references only and
are not repository assets. Product variants differ; native screen layout and
usable input take priority over branding or manufacturing-level reproduction.

- M+ Museum, original DMG-01: dimensions 14.9 × 9 × 3.3 cm.
  https://www.mplus.org.hk/en/collection/objects/game-boy-portable-video-game-console-model-dmg-01-2016546/
- Retrospiel front product photo, used for control layout and shell proportions.
  This listing has a replacement IPS display, so its pixels are not treated as
  original LCD hardware evidence.
  https://www.retrospiel.com/Nintendo-Game-Boy-Classic-console-grey-DMG-01-IPS-screen-replacement-EU-loose-very-good-condition-Nintendo-Game-Boy
- Snellings Museum C64 product photograph, inspected for key grouping and casing.
  https://www.snellingsmuseum.co.uk/artefact/computing/commodore-64
- Museums Victoria, Atari 800, ST 44480: collection record and documented views,
  control-key column and four-controller support. Direct image download was
  unavailable, so no pixel-level claim is made for that image.
  https://collections.museumsvictoria.com.au/items/406577
- The National Museum of Computing, Spectrum 40th anniversary: detailed device
  photograph inspected for forty rubber keys and layered command legends.
  https://www.tnmoc.org/news-releases/2022/4/13/sir-clive-sinclairs-son-and-zx-spectrum-technology-duo-reunited-the-national-museum-of-computing-beings-a-personal-touch-to-zx-spectrum-40th-anniversary-celebrations
- Smithsonian, IBM PC 5150 Microcomputer Processor: front photograph inspected
  for side-by-side drives, vent panel and desktop monitor silhouette.
  https://americanhistory.si.edu/collections/object/nmah_1323282
- IBM history: original PC and keyboard reference, left-hand function bank.
  https://www.ibm.com/history/personal-computer
- IGDB NES platform/product photograph, inspected for console lid, vent direction,
  ports and controller arrangement. The image, not the search caption's incorrect
  “top-loading” wording, was used: this model is front-loading.
  https://www.igdb.com/platforms/nes
- Nintendo Life, Science Museum Power UP exhibit: VCS four-switch/wood-front
  design reference. Image download timed out; the available exhibit description
  is supplementary, not a pixel-inspection claim.
  https://www.nintendolife.com/features/nintendo-reigns-supreme-at-the-science-museums-power-up-exhibition

## Verification and reproduction

`artifacts/hardware-fidelity/node.tap` records 217/217 passing Node tests across
48 files; the scene suite passes 25,344 assertions. Coverage includes
seven real compiler/emulator pipelines, scene geometry, native screen projection,
mobile/portrait bounds, held Game Boy input, raycasts, keyboard travel, return
navigation, accessibility wiring, renderer fallback and disposal. DOM and renderer
objects are test doubles. These checks are **not browser/WebGL or phone acceptance**.

Run the recorded 48-file suite from the repository root:

```sh
GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" \
  node --test --test-reporter=tap --test-concurrency=2 \
  $(cat vintage-workbench-ui/artifacts/window-gameboy-integration/node-files.txt)
```

`artifacts/hardware-fidelity/gameboy-offline.png` is an inspected Blender render
of exported actual Three.js geometry, not a browser screenshot. The offline
renderer now preserves material tint when a textured material is unlit. Camera,
lighting and browser tone mapping still differ; browser evaluation remains open.
To reproduce the focused diagnostic with the existing canvas/Blender environment:

```sh
node vintage-workbench-ui/scripts/export-hardware-study.cjs /tmp/hardware-study gameboy 1000 900
blender -b -t 4 --python vintage-workbench-ui/scripts/render-loft-offline.py -- /tmp/hardware-study
```

No deployment, purchase, submission, external account action or real-device claim
is made by this pass.
