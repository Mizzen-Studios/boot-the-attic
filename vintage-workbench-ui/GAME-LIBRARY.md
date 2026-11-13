# Editable game and example library

The modern PC's **Library** opens a browser-local, read-only catalogue. It contains
seven independently licensed existing games or adaptations, one for each supported
machine, seven original examples, and seven native versions of one original
Signal Quest game. These are 21 catalogue items, not 21 historical games or a claim
of general compatibility with all software for those machines.

For a guided first use, choose **Explore the guided SNEK remix**, then **Open guided remix copy**. The [six-step remix journey](LIBRARY-REMIX-JOURNEY.md) connects this existing MIT game to a real baseline run, one source edit, rebuild, learner explanation and explicit source save. Ordinary library copies remain unguided.

## Understand, copy, edit, play

Choose a machine or search by title. Each entry identifies its purpose, controls,
language, supported build recipe, source and asset rights, provenance and runtime
verification limits. Reading an entry or switching the catalogue's machine does
not change an editor project or running program. The suggested source edit is
bounded and has native output evidence in that game's test receipts.

**Open my editable copy** creates an unsaved, uniquely named project with the exact
verified source, `LICENSE.txt`, `LICENSING.md` and `README.txt`. It preserves the
current source and destination-machine drafts by refusing replacement and asking
you to save unsaved source first. Writable Atari disk media retains its explicit
save/discard/cancel protection. The library neither saves nor builds
or runs automatically. Explicit Save uses the current transactional project store;
a conflicting save from another tab is rejected rather than overwritten. Select
Build and Run after reviewing or editing the new project. Keep all four files
when exporting source. Native program exports have their own per-item rights.

## Existing game coverage

- Game Boy: **Unbricked**, MIT game adaptation with CC0 hardware constants.
- NES: **SNEK**, MIT, ca65/ld65 NROM source.
- C64: **Wild Snake Boa**, MIT, adapted TMPx source for ca65 and the default
  chips/OpenROMs lane, joystick port 2.
- Atari 800: **Olympic Hockey**, MIT BASIC-to-ca65 single-player adaptation,
  replacement-firmware Atari800 runtime.
- Atari 2600: **2048**, MIT DASM-to-ca65 adaptation, NTSC 4 KiB cartridge.
- ZX Spectrum: **Futoshiki**, MIT puzzle adaptation for the supported Z80 subset;
  external glyphs with unverified rights were replaced with original seven-segment digits.
- DOS: **Paddle Blocks**, MIT adaptation compiled as an 8086 `.COM` program by
  the existing NASM/FreeDOS workflow.

Each source entry pins its upstream revision and retains the applicable notices.
Adaptations are explicitly identified, not presented as the upstream release.
The DOS Keyproof original example is a keyboard demonstration, not a game.

## Current integration and evidence boundary

This library was first developed separately on the retained learning-redesign
snapshot. The current integration starts from exact recovered commit
`aa2757764a460a3b2d2e6a32c15fc230352c891d`, tree
`0d5067e0d36e2287023dfca1a0ceb0d51311e70d`. The original six incremental bundles
independently confirm that identity. A previous complete private GitHub baseline
download verified all 4,717 files against the pinned Git identities. That archive
is unavailable in the November 12 reconstruction. The current publication retains
unchanged remote baseline objects and existing preview assets by verified hashes;
it does not claim a complete local checkout or a fresh full-gate pass.

Current source changes are additive library files and narrow integration in
`room.js`, `room.html` and `room-controller.js`. Transactional project storage,
document storage and recovery handlers are retained from the recovered candidate.
The current Room test harness imports the real library bridge.

Fresh November 12 checks passed 144 catalogue/native tests, 52 current storage
cases, 157 Room cases and 10 media cases, plus four-file exports for all 21
entries. Controller, accessibility, modern-workbench and workspace checks also
passed. These groups overlap and must not be
summed as one total. Native tests execute the real compilers and emulator cores;
some additionally exercise production Workers under Node. Storage/Room tests use
deterministic protocol doubles, not a browser's actual IndexedDB implementation.
The fresh licence-package suite has four passes, two failures and four errors
because nine unchanged corresponding-source archives are not locally available.
Those files and their notices remain referenced in the published tree and preview.
The complete clean-checkout gate has not been rerun for this reconstruction.
Historical 176-suite results belong to an earlier candidate, not this commit.

Browser/mobile, actual IndexedDB, audio-device and protected-preview acceptance
are separate gates. Existing screenshots are native framebuffer captures, not
proof of a rendered browser session. This document does not claim a deployment,
public release, broad emulator compatibility or legal clearance for the workbench.

Run the full offline gate as described in the repository's `CONTRIBUTING.md`.
The gate discovers the new library tests. Its configured serial Node/WASM profile
is required; retained default-host V8 crashes are not claimed fixed.
