# Game Foundry: a drawing becomes a native game

This is original assistant-authored implementation, not a new Kiro execution or
an expanded claim about the provenance of the bundled Kiro sprite demos.

Open **Create**, choose **Playable signal quest**, draw an 8×8 indexed player and
paint a 16×12 world. Floor, walls, collectible signals, one exit and a player start
are editable. The editor checks that 1–16 signals can be reached without crossing
the locked exit and that the exit has a reachable approach. Moving an exit/player
keeps it singular. Map undo/redo is independent of sprite undo/redo. Incomplete maps
can be exported for later work but cannot generate a game until valid.

**Review source → choose its machine → replace build entry → Build & run → View running screen.**

The same portable map now generates a real game for every supported machine:

- Game Boy: RGBDS SM83, 32 KiB GB cartridge.
- NES: ca65 6502, 40,976-byte NROM cartridge.
- Spectrum 48K: strict Z80 assembly, 49,179-byte ROM-free SNA.
- Commodore 64: ca65 6510, native SYS2061 PRG.
- Atari 800: ca65 6502, native XEX.
- Atari 2600: ca65 6502, 4 KiB NTSC cartridge.
- DOS PC: NASM 8086, native COM.

Native exports use the existing verified binary-download path. Source projects,
world/drawing JSON, and native programs are separate. The world file contains the
map and player drawing; it is not an emulator snapshot or compiled program.

## Native rules and hardware adaptations

Walls, boundaries and the locked exit prevent movement. Entering a signal removes
it. Collect every signal, then enter the unlocked exit to win. Victory changes the
native screen and freezes movement until restart. Collision and game state run on
the native CPU. The optional [map playtest](WORLD-PLAYTEST.md) is a clearly labelled
JavaScript editor simulation for trying map rules before compiling. It is not
native-runtime evidence and does not change the authored map or source. A separate
explicit [NES route verification](WORLD-NATIVE-PROOF.md) compiles and replays the
captured map and recorded inputs, compares actual native RAM, and exports the
exact measured source/cartridge/receipt. Its verdict covers only that NES route.

The target picker explains controls and graphics conversion before source review:

- Game Boy/NES: fresh D-pad press steps; A / keyboard Z restarts. Native two-bit
  graphics preserve the drawing's four indices.
- Spectrum/C64: fresh joystick press steps; Space/fire restarts. Each nonzero
  drawing index becomes one-bit ink, preserving the exact 8×8 silhouette with a
  native per-tile colour.
- Atari 800: fresh joystick press steps; Space/fire restarts. ANTIC retains all
  four drawing indices in a fixed Atari palette; map redraw takes several frames.
- Atari 2600: fresh joystick press steps; Space/fire restarts. Native TIA shows
  solid walls, thin signals, an orange locked/green open exit and the authored
  monochrome 8×8 player. Other tile textures are intentionally reduced to shapes.
- DOS: arrows move, Z restarts, Escape returns to DOS. BIOS key-repeat counts as
  further steps. The four indexed colours use a fixed VGA palette with 2× pixels.

Holding restart does not repeatedly reset joystick/console versions. DOS uses the
BIOS keyboard event queue. No host overlay implements any target's gameplay.
See [computer backends](WORLD-FOUNDRY-PLATFORMS.md), [Atari 800](WORLD-FOUNDRY-ATARI.md)
and [Atari 2600](WORLD-FOUNDRY-VCS.md) for native details.

The **Follow my pixels** experiment deliberately remains a separate sprite-demo
experiment. Its native frame evidence does not certify or replay the world map.
The UI labels that distinction. The world uses its own native integration tests.

## Limits and privacy

One screen, one 8×8 player, at most 16 pickups. No scrolling, enemies, audio,
procedural generation, save state, arbitrary game import or existing-game port.
The world remains in this tab until explicit export; reload discards it. No network
request, automatic storage or Kiro request is made by composing a map. Source
application retains the existing overwrite confirmation and workspace protections.

## Verification

- `test_world_foundry_core.mjs`: strict data bounds, exact format, getter rejection,
  blocked/invalid worlds, portable unfinished maps, original source generation.
- `test_world_foundry_view.mjs`: actual editor module with DOM doubles, keyboard
  navigation, undo, singular player/exit, busy state, import races and export.
- `test_world_foundry_native.mjs`: actual bundled RGBDS/ca65 WASM compilation and
  binjgb/JSNES CPU/video execution. Checks native RAM and frame behavior for walls,
  locked exit, multiple pickups, victory, held keys/restart, edge bounds, complete
  frame restoration and cartridge reimport. Logs source/native/frame SHA-256s.
- `test_sprite_foundry_ui.cjs` and the shared room harness cover preserved source,
  overwrite cancellation, machine switch, late source reads and original sprite flow.

Node-hosted execution is not browser Worker/CSP, physical mobile, accessibility
technology or hardware acceptance. Browser checks, when run, report their exact
viewport and scope separately. No mock result is presented as native execution.

Opt-in browser acceptance: `node vintage-workbench-ui/tests/accept_world_foundry_browser.cjs`
requires an existing Playwright/Chromium installation. The `accept_` prefix keeps
this browser-only script out of the offline Node gate's `test_*` enumeration.
It records fallback-mode desktop/390px/320px screenshots and real compiler/runtime
results under `artifacts/world-foundry/`; never treat an absent record as a pass.

## Verified integration and extension boundary

The console-independent world format feeds a native generator registry.
`WORLD_NATIVE_TARGETS` and `WORLD_NATIVE_DETAILS` register the five additional
systems with exact workbench IDs: spectrum, c64, dos, atari and atari2600.
Each generator receives the validated world, original indexed pixels, signal
count, exit index and six 64-pixel tiles. The picker lists implemented targets
only. Sprite-demo mode and its two-console pixel experiment remain separate.

The final all-platform focused suite passed 47/47 Node checks without skips,
including 157 nested room-harness checks. Every primary
native gameplay test goes through the public composer dispatcher before invoking
the real compiler and CPU/video runtime. Additional tests check full native
artwork bytes, boundaries, 16 signals, stable 262-line VCS frames, strict source
project roundtrips and source application to all seven selected machines. The
exact combined log and evidence are under artifacts/world-foundry-platforms/.
This is not the complete product aggregate gate or all-platform browser acceptance.

The dated `artifacts/world-foundry/browser-smoke.json` records real desktop Chrome
fallback-mode smoke for Game Boy and NES only, actual downloaded files and independent
byte-for-byte recompilation. The older `focused-final.log` records that slice’s 29 passing focused tests.
Mobile viewport, WebGL, physical hardware and the full product gate are not certified
by these focused artifacts. Source-comment wording was updated after manual smoke;
current generated cartridge bytes still exactly match both browser downloads.
