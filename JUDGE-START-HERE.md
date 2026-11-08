# SECOND LIFE: make old machines do something new

A browser-local retro programming workroom: edit real assembly on a modern PC,
compile native software, and run it on seven emulated machines in a 3D loft.
The point is to learn by changing a working program, not just watch a retro scene.

**Private review checkpoint. Not publicly released or submitted.** This guide
describes the Council integration built on `413c434`: visible first-build controls,
the measured Ghost Garden byte lens, current release documentation and offline
own-account Kiro ACP hardening, plus the source-reveal and verified VICE notice
follow-ups on `0b87f3e`. Historical test records keep their original scope. Git HEAD and MANIFEST.json identify this package; offline checks do not
create browser or live-Kiro evidence.

## Try one complete loop

1. From the repository root, run `python3 vintage-workbench-ui/serve.py --port 8779`.
   Open http://127.0.0.1:8779/ on the same computer. Keep the complete `src/` tree.
2. Choose Game Boy and the account-free **First creation** guide. Open Ghost
   Garden, use **Build & run**, then **View running screen**. Change only
   `DEF START_X EQU 80` to `96` and rebuild. **Follow this byte** in Guide
   compares the captured cartridges, measured CPU/memory and actual replay pixels.
   Use **Find the consuming instruction** to select and reveal `ld a, START_X`
   in the source editor. The lens is optional, bounded to this exact recipe and
   does not alter the live game.
3. Try arrows to move and Z to change the palette. Save/export the source project
   and export the native `.gb` separately: source is not the running cartridge.
4. Open **Learning** for 42 challenges, six per machine, with predict/edit/run/
   explain steps and explicit local completion records. No Kiro account is needed.
5. Use **Room** to move between editing and play. If WebGL fails, the accessible
   editor/screen fallback is available; its real-browser acceptance is still open.

A modern browser needs WebAssembly SIMD and module Workers. The 3D room needs
WebGL. Save source before clearing browser data or changing origins. Nothing in
this path requires a host emulator, cloud compilation or an account.

## Make something of your own

Open **Sprites** on the code screen for [Sprite Foundry](vintage-workbench-ui/SPRITE-FOUNDRY.md).
Draw an 8×8 character, inspect the different Game Boy/NES bitplane byte layouts,
review the generated original-template source, and explicitly apply it to the
named build entry. Use the normal Build & run controls, then play and export the
native .GB/.NES. Repeat for the second target with the same drawing. This is
one shared indexed artwork with different native encoding and hardware palettes,
not arbitrary game porting or simultaneous dual playback.

**[Follow my pixels](vintage-workbench-ui/FOUNDRY-PIXEL-EXPERIMENT.md)** now joins
that drawing to an actual two-console experiment. Choose **Build & verify both
consoles** to compile your captured art plus independent controls, measure both
real native frames, and select any drawing cell to inspect its cartridge bits,
source row and observed screen pixel. Explicit downloads keep the exact measured
cartridges, source projects and experiment receipt. This uses the two supported
templates, not arbitrary source, and leaves the editor/live game unchanged.
Browser Worker/CSP, visual/mobile and real-user acceptance remain unverified.

Three asymmetric drawings have genuine production compiler/core tests on both
targets, checking every frame pixel, native controls and byte reimport. Source,
drawing and cartridge exports stay distinct. The feature is assistant-authored,
not additional Kiro-use evidence. See the feature report for the retained initial
aggregate failure, focused checks and remaining manual browser gate.

## What exists now

- **DOS PC:** NASM runs inside a disposable v86 + FreeDOS Worker; native COM/MZ
  execution, shell/file sets, protected FAT12/FAT16 media, bounded read-only ISO
  and explicit machine states. DOSBox and js-dos are historical, not this runtime.
- **Game Boy / NES:** real RGBDS or ca65/ld65 compilation and real emulator output.
  NES builds target NROM; selected mapper imports have documented limits.
- **C64:** default chips PAL homebrew plus optional VICE PAL/NTSC compatibility.
  VICE needs entitled local firmware and exposes bounded PRG/D64/G64/T64/TAP/CRT
  imports, opt-in D64 writes/export and supported paused `.slvice` states.
- **Atari 800:** source-built Atari800 with replacement OS/BASIC, XEX, protected
  ATR disk workflows and opt-in POKEY. **Atari 2600:** NTSC 4 KiB homebrew.
- **Spectrum 48K:** a documented Z80 assembler subset, SNA/Z80 imports, optional
  local firmware and beeper. This is not a full Spectrum compatibility promise.

See the [machine registry](vintage-workbench-ui/MACHINE-REGISTRY.md) for exact
formats, firmware, input, storage and exclusions. Seven lanes do not mean seven
complete emulators. Imported originals, source projects and changed disks/states
are different things; native exports are not a promise of physical-hardware testing.

## Evidence worth checking

- [Council follow-ups](vintage-workbench-ui/COUNCIL-FOLLOWUPS.md): source-reveal
  scroll repair and VICE notice/source correspondence with identical runtime bytes.
  Fresh combined verification passes 854/854 Node tests, 168 bridge tests and
  all 72 configured checks; source/runtime correspondence is independently verified.

- [Combined Council verification](vintage-workbench-ui/COUNCIL-INTEGRATION.md):
  850/850 configured Node tests across 106 offline entrypoints and 168 offline
  ACP bridge tests. Includes genuine byte-lens replays; preserves the initial
  archived-log whitespace failure and its packaging-only correction.

- [Combined offline validation](vintage-workbench-ui/T64-FALLBACK-INTEGRATION.md):
  825/825 Node tests across 103 entrypoints, plus bridge/package/route checks.
  [Exact run record](vintage-workbench-ui/artifacts/t64-fallback-integration/full/summary.json)
  names source `b1756eac60acff4e1a3fd645981e5c202fd8dfac`, Node v24.22.1,
  `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`, concurrency 1 and exclusions.
  These are retained results, not a new run performed by writing this guide.
- [Kiro development trace](KIRO-DEVELOPMENT-TRACE.md): follow the original Ghost
  Garden request and response through disclosed source corrections to real native
  build/frame evidence; inspect the separately recovered project-state module.
- [Kiro provenance](KIRO-PROVENANCE.md): genuine historical outputs/receipts are
  distinguished from later assistant edits, the unsuccessful NES request and
  fake-response tests. The current 42-lesson expansion is assistant-authored.
- [Measured byte lens](vintage-workbench-ui/GHOST-BYTE-LENS.md): genuine RGBDS/binjgb
  evidence, including the checksum byte and actual sprite pixels. Node transport
  shims are labelled; browser Worker/CSP and visual acceptance remain open.
- [First-success controls](vintage-workbench-ui/FIRST-SUCCESS-IMPROVEMENT.md):
  visible build/run navigation without automatic keyboard capture or lesson passes.
- [Offline ACP contract](vintage-workbench-ui/KIRO-ACP-CONTRACT.md): deterministic
  test-agent transport/permission checks, not a real model conversation.
- [Optional Your Kiro](vintage-workbench-ui/KIRO-PRIVATE.md): separate own-account
  Linux helper and reviewed Build/Learn proposals. Live login-to-chat and actual
  tutoring acceptance remain unverified; a fixture is not a model response.
- [Manual acceptance checklist](vintage-workbench-ui/MANUAL-TESTING.md): browser,
  3D/mobile, device audio/downloads and broader software acceptance remain open.
  Default-host reliability is not established by the configured Node pass.
- [Release-readiness checklist](RELEASE-READINESS.md): source/notice evidence and
  unresolved distribution/asset gates. The bundle is not MIT-only, and adding
  notices does not establish legal clearance.

Earlier checkpoint reports and receipts remain as history. No new deployment,
external sharing, paid call, video or live Kiro call is implied by this guide.
