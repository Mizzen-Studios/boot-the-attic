# Atari 2600 native-cartridge expansion

Private follow-up to integrated checkpoint `525d071`. This is a bounded increase
in usable hardware/media support, not completion of the seven emulators. New
mapping, integration and diagnostic code is assistant-authored. No deployment,
submission, commercial-ROM download, new dependency, external network request, live Kiro
call or paid service was used for implementation.

## Implemented

- Raw .A26 imports: mirrored unbanked 2K, unbanked 4K, F8 (8K/two banks), F6
  (16K/four banks) and F4 (32K/eight banks), plain-ROM versions only.
- F8 hotspots $1FF8-$1FF9, F6 $1FF6-$1FF9 and F4 $1FF4-$1FFB decode both CPU
  reads and writes, including high address mirrors on the 6507's 13-bit bus.
  A hotspot read returns the byte from the newly selected bank. Writes ignore
  the value and never modify ROM. Debugger peeks never select a bank.
- At power-on the adapter deterministically selects the final bank. This is an
  explicit initialization policy, not a guarantee about physical cartridge
  power-on behavior. The console Reset button remains its real RIOT input; it
  does not power-cycle the cartridge or erase its bank state.
- Native reset vectors may reference any cartridge mirror (A12 set). The 6507
  has no external IRQ/NMI inputs, so their unused vector words are not restricted.
  Source compilation independently retains its strict 4K/$F000 layout and all
  three source vectors. The built-in Signal Garden cartridge is unchanged.
- The Atari 2600 import options expose explicit board selection. Raw cartridge
  files contain no metadata, so banked mapping is never guessed from file size.
  Size and reset checks occur before the Room stops an existing runtime.
- Each imported file retains its selected board independently of the option for
  the next import. Changing the option cannot reinterpret an existing cartridge.
  Stale reads after selection, source or machine changes are discarded, and the
  file input is cleared so the same filename can be selected again.
- Original native bytes remain separate from editor projects and runtime state.
  Export is exact .A26 bytes, with no appended header or metadata. Choose the
  documented board again when importing an exported banked file.

## Dependency and source boundaries

`src/emulators/atari2600-cartridge.mjs` is original board mapping using the
already-bundled Cartridge4k interface/event plumbing. This repository's pinned
upstream source includes Cartridge4k, not the wider upstream board implementations.
No upstream board factory, detector, extra firmware or source was fetched.
All existing `src/vendor/` files and generated hardware remain byte-identical.
Their original MIT and supplemental notices remain applicable. This does not
close the overall project's separate release/provenance gates.

## Verification

Evidence lives in `artifacts/atari2600-cartridges/`.

- 37 focused Atari tests pass with Node string code generation disabled. The 14
  added cases cover strict board selection/size/reset validation, 2K mirrors,
  all F8/F6/F4 banks on read/write, ROM ownership, nonmutating peeks, production
  Worker transport and failure recovery, and adapter lifecycle metadata.
- CPU probes boot from the real reset vector, execute hotspot instructions and
  write observed bank bytes to RIOT RAM. No forced PC or fabricated bank results.
- Source-built bank-switching Signal Garden variants execute in the production
  Worker, with exact expected real TIA frames at frame 30. Test canvas/DOM are
  doubles. Existing source compilation, controls, frame timing, cancellation and
  watchdog regressions remain passing.
- 149 Room integration cases pass, including three new bank-selection, file-read
  cancellation, mismatch-before-stop and source-linker independence regressions.
  Room tests use production controller/UI code with deterministic DOM/runtime
  doubles, not a real browser.
- Independent review found no scoped blocker. Extra real-bus probes pass all
  eight CPU address mirrors, A12 cartridge-select gating, all banks and console
  Reset press/hold/release preserving the CPU-selected nonstartup bank.
- The final offline aggregate passes 603/603 tests across 77 entrypoints with
  real NASM and the existing Game Boy fixture, zero failures/skips. All 131
  bridge/policy, 3 route, 9 licence/387 links, 5 Atari package and remaining
  dependency/firmware/index checks pass. `summary.json` records the exact scope.
  Initial command setup mistakes are retained separately: a route check first run
  from the wrong directory, a nonexistent Game
  Boy fixture path and accidental inclusion of the browser-only Spectrum test.
  The latter failed before page load because Chromium's process socket was not
  permitted. It was not retried or bypassed. Corrected offline testing uses the
  existing original Game Boy fixture and excludes both browser-only entrypoints.

Reproduce from the repository root:

```
node --disallow-code-generation-from-strings --test vintage-workbench-ui/tests/test_atari2600*.mjs vintage-workbench-ui/tests/test_browser_atari2600*.mjs
node vintage-workbench-ui/tests/test_room_ui.cjs
GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" WORKSPACE_TEST_NASM=1 node --test --test-concurrency=1 $(cat vintage-workbench-ui/artifacts/atari2600-cartridges/node-files.txt)
```

Some inherited tests regenerate historical artifact files. Preserve their new
results separately before restoring original tracked evidence; do not claim
those historical snapshots were originally produced by this revision.

## Explicit remaining limitations

No Superchip/F8SC/F6SC/F4SC or other cartridge RAM, E0/E7/3F/FE/UA/DPC or other
bank schemes, PAL/SECAM, paddles, second controller, gamepad API, sound playback,
battery saves or machine snapshots. Original probes do not certify commercial
titles or every timing-sensitive cartridge. The fixed 160x192 NTSC crop, existing
bounded frame policy and single-player keyboard/joystick controls remain.

Actual browser Worker/CSP/Canvas/WebGL, native download completion, mobile/touch,
accessibility and physical-hardware comparisons remain open. Broad lawful
software qualification, all other system gaps, live Kiro acceptance and public
release/provenance review remain open. See `MANUAL-TESTING.md` for browser steps.
