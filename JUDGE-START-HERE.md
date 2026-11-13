# SECOND LIFE: make old machines do something new

**Latest: [play the exact route-verified NES cartridge](WORLD-PLAYBACK-INTEGRATION-20261113.md).**
World Foundry now connects a matched native route proof to an explicit guarded
live run of the same cartridge bytes. Source stays unchanged; machine switching
and replacement retain their normal protections. Live play starts from reset,
not the proof finale. See the report for actual browser checks and input limits.

**Latest: [compact Cartridge Club opening](CARTRIDGE-MOBILE-OPENING-20261113.md).**
On narrow screens, Search and Filters share one row so cartridges appear first.
Secondary filters remain available in a native disclosure, with active-count and
empty-result recovery. [Kiro's follow-up record](KIRO-CARTRIDGE-MOBILE-RUN.md)
separates its image-bearing proposal from reviewed integration repairs.

**New: [Cartridge Club and World Foundry playtest](CARTRIDGE-CLUB-INTEGRATION-20261113.md).**
Browse illustrated cartridges from the real source catalogue, inspect the exact
export files, and explicitly open an editable copy. World Foundry now offers a
labelled editor-only map playtest before you review, apply or build source.
See the [genuine Kiro UI/UX record](KIRO-CARTRIDGE-CLUB-RUN.md) and
[playtest contribution](KIRO-WORLD-PLAYTEST-RUN.md) for authorship and limits.

A browser-local retro programming workroom: edit real assembly on a modern PC,
compile native software, and run it on seven emulated machines in a 3D loft.
The point is to learn by changing a working program, not just watch a retro scene.

For the newest guided path, open **Games & source → Explore the guided SNEK remix**.
It connects one licensed game's original build, a source edit, a different native
cartridge, a learner explanation and an explicitly saved project. The
[13 November integration review](COUNCIL-INTEGRATION-20261113.md) separates its
new focused checks from the dated browser observations below.

For an independent follow-up, choose Game Boy and open **Learning → Can you reach
a new coordinate?** Build the original, work out both coordinate values yourself,
build your attempt and check the actual source, native operands and replayed
pixels. The [Kiro development and review record](KIRO-COORDINATE-TRANSFER-RUN.md)
retains the original proposal and clearly separates review corrections and UI work.
The [browser captures](vintage-workbench-ui/artifacts/coordinate-transfer-browser-20261113/README.md)
show a measured result and rejected attempts, with explicit coverage limits.

**Private review checkpoint. Not publicly released or submitted.** This guide
separates the latest observed product behavior from historical Council integration
reports. Git HEAD and MANIFEST.json identify a complete source package; the
preview's build metadata identifies its deployed source. A local partial recovery
checkout is not a complete release, and offline checks are not browser evidence.

## Latest observed experience: 10 November 2026

The protected preview of candidate `b77674ffb035cb48075cf6415f1446db93d08da6`
was exercised through actual browser clicks, keys, source edits and downloads:

- All seven native targets compiled and displayed output. Movement was observed
  on five; the DOS prompt reported the typed key's ASCII value.
- The Game Boy lesson completed prediction, original run, source change, changed
  native build, visual comparison, explanation and a persisted completion.
- Sprite Foundry verified all 64 indexed cells on both real native runtimes,
  exported its receipt, and played the exact measured NES cartridge.
- A two-file project was created, renamed, searched, edited, saved, exported,
  restored after reload, then reimported through the browser file chooser.
- Kiro preparation remained local. No login, request, model response or paid call
  is established by this acceptance pass.

That live browser had WebGL disabled, so it exercised the real fallback. Separate
hosted Chrome/SwiftShader checks exercised the actual 3D room, mesh clicks,
camera drag/Escape, machine switching, code-screen navigation and native Game
Boy build/play/input. See the [3D interaction run](https://github.com/Mizzen-Studios/second-life-retro-workbench/actions/runs/42902081707)
and [compact rendering run](https://github.com/Mizzen-Studios/second-life-retro-workbench/actions/runs/42900722268).
The complete-source [product gate](https://github.com/Mizzen-Studios/second-life-retro-workbench/actions/runs/42861573824)
passed its product checks; that run's separate initial layout step failed and is
not presented as a wholly successful workflow.

**Limits:** this is not exhaustive testing of 42 interactive lessons, arbitrary
programs/media, optional VICE firmware, audio, restored machine states, every
editor command, real assistive technology, physical phones or physical GPUs.
SwiftShader is software rendering. High-detail 1280×800 capture timed out.
Source and deterministic fixes made after that candidate need their own exact
release validation; these dated observations do not automatically transfer to
a later build. Saved learning completion is a local historical record, not live
runtime evidence or measured learning effectiveness.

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
   editor/screen fallback is available and was exercised within the scope above.
   Use **Full workspace** when the code screen is too small for comfortable work.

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
The 10 November live-browser pass exercised its Worker/CSP and export/play path.
Full mobile interaction, physical-device and real-user acceptance remain open.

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

## Kiro contribution, not just a feature label

The [development trace](KIRO-DEVELOPMENT-TRACE.md) follows the preserved Ghost
Garden request/output through disclosed corrections and actual build/frame
evidence. The [Foundry lifecycle contribution](KIRO-FOUNDRY-IMPORT-RUN.md) records
a later genuine Kiro suggestion accepted for cancelling stale imports, together
with the assistant's replacement regression test. The [provenance record](KIRO-PROVENANCE.md)
separates original responses, subsequent assistant edits and fake-agent tests.
The current lesson catalog is assistant-authored. Root `.kiro` files alone do
not prove Kiro executed specs or hooks, and the protected static preview does
not offer live tutoring.

## Historical evidence worth checking

The records below describe their named snapshots, not the current release.
Their then-open browser gates are superseded only by the bounded observations
above, not by a blanket claim that all browser/device paths now pass.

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
- [Manual acceptance checklist](vintage-workbench-ui/MANUAL-TESTING.md): use the
  current scope above for exercised browser paths. Physical-device audio,
  broader mobile interaction and broader software acceptance remain open.
  Default-host reliability is not established by the configured Node pass.
- [Release-readiness checklist](RELEASE-READINESS.md): source/notice evidence and
  unresolved distribution/asset gates. The bundle is not MIT-only, and adding
  notices does not establish legal clearance.

Earlier checkpoint reports and receipts remain as history. No new deployment,
external sharing, paid call, video or live Kiro call is implied by this guide.

## Verify your own World Foundry route on NES

Create a playable signal quest, test a route, then choose **Verify route on NES**.
The workbench captures your map and artwork, compiles the exact NES cartridge
locally and compares production JSNES CPU state after every recorded attempt.
It shows the actual replay frame and offers the cartridge, exact assembly source
and an unsigned verification receipt. A match covers this recorded route only;
it does not certify all routes, other systems or physical hardware.

See [the native-route guide](vintage-workbench-ui/WORLD-NATIVE-PROOF.md),
[the genuine Kiro contribution](KIRO-WORLD-NATIVE-PROOF-RUN.md) and
[the combined integration evidence](WORLD-NATIVE-INTEGRATION-20261113.md).
