# Seven-machine parity matrix (source inspection)

Private working document. Dated 2026-11-29 (workspace `attic-nasm-browser-candidate-20261129`).

## Baseline and status

- **Baseline:** this source audit is pinned to baseline revision `9483078`. Sections 1 to 4 below are that static reading and are kept as written, except for the two corrections noted in the update. Other workers own adjacent files, so a later reader should re-check the entry points against the tree they have. Section 5 records later verified results.
- **No public release exists.** `room.html` labels the build "PRIVATE LOCAL PROTOTYPE". This document does not propose or imply one.
- **Method (baseline audit):** static reading of exactly these files: `machine-catalog.js`, `room.html`, `console-inspector-core.mjs`, `console-inspector.mjs`, `ide-debug-workspace.mjs`, `world-replay-native.mjs`, `world-replay-contract.mjs`, `world-replay-pair.mjs`, `world-foundry-core.mjs`, and the seven `emulators/browser-*.js` adapters.
- **No runtime claims in sections 1 to 4.** Nothing in them was built, run, or opened in a browser. "Present" means the inspected source declares or implements it. It is not evidence that it works, passes tests, or is accepted on any browser or device. Runtime results are only in section 5, each with its stated scope. No model, visual, device, hook or competition evidence is asserted.
- **Not inspected, so unknown here:** the workers (`browser-*-worker.js`), `*-format.mjs`, `*-media.mjs`, `*-audio.mjs`, `room-startup.mjs`, `world-foundry-platforms.mjs`, `world-replay-dos.mjs`, `world-replay-gameboy.mjs`, `browser-dos.html`, and the compilers. Where a finding depends on them, it is marked "verify".

## Legend

- **Present:** implemented in the inspected source.
- **Partial:** present with a narrower scope than the machine's name implies. The scope is stated.
- **Absent (app):** the original hardware has this, and the app does not expose it. This is a gap.
- **N/A (hardware):** the original hardware has no such feature, so there is nothing to build.

## 1. Feature matrix

### 1a. Build & Run, import/export

All seven are registered in `machine-catalog.js` (`MACHINES`, `compilers`, `adapters`, `adapterLoaders`). `NES_READY`, `C64_READY` and `ATARI2600_READY` are `true`. Build & Run entry points are `idePrimaryAction`, `startBtn` and `nativeRunBtn` in `room.html`.

| Machine | Source language / build output | Native import (per catalog and adapter) | Native export | Boot with no program |
|---|---|---|---|---|
| Game Boy | RGBDS SM83 to `.gb` | `.gb`. `validateGameBoyROM` checks size, header and checksum. | `.gb` | No |
| NES | ca65 6502, NTSC NROM `.nes` | NROM, MMC1, UxROM, CNROM, MMC3, AxROM via `validateNesROM` and `inspectNesROM` | `.nes` | No |
| ZX Spectrum 48K | Z80 subset assembler to `.sna` (49,179 bytes) | 48K `.sna` and `.z80` via `validateSpectrumSnapshot` | `.sna` | Yes, with a local 16 KiB ROM. The ROM stays in the tab and is not saved. |
| C64 | ca65 6510 to `.prg` (SYS2061) | chips: PRG only. VICE: PRG, D64, G64, T64, TAP, CRT. Disk media needs a local 1541 ROM. | `.prg`. An imported T64 is exported unchanged. | Yes: replacement firmware via `c64Boot`, or local ROMs |
| DOS | NASM 8086 to `.com` | Catalog has no validator. Validation sits inside `browser-dos.js` (`validateDosExecutable`, `prepareDosFiles`, `copyDosDisk`, `copyDosHardDisk`, `copyDosIso`). The `room.html` workbench has no DOS media controls. It links to `/browser-dos.html` (not inspected). | `.com` | Yes: `start({shell:true})` |
| Atari 800 | ca65 6502 to `.xex` | XEX (segmented) and ATR via `validateAtari800Media`. An ATR boots as D1. | `.xex`. ATR through `atariDiskExport`. | Yes: replacement BASIC via `atariBoot` |
| Atari 2600 | ca65 6507, NTSC unbanked 4 KiB `.a26` | 2K/4K, F8, F6, F4 (no RAM). The board comes from the `atari2600Board` selector, because raw files carry no board metadata. | `.a26` | No |

Observations:
- `#programFile` in `room.html` declares `accept=".gb"` statically. Per-machine accept values must be set by script. Verify in `room-startup.mjs`.
- `room.html` shows the C64 and NES selector buttons as "PLANNED · VALIDATING". `machine-catalog.js` enables both. Verify that startup code rewrites the labels. If it does not, the labels are stale.

### 1b. Debugger

The shared editor chrome is `bindIdeDebug` in `ide-debug-workspace.mjs`. It provides gutter and F9 markers, breakpoints (up to 32), step line, run to cursor, and a register readout. Each adapter supplies `setDebugBreakpoints`, `debugCommand` and `pause`.

| Machine | Debug scope enforced in adapter | Step | Breakpoint range | Registers shown in editor bar | Notes |
|---|---|---|---|---|---|
| Game Boy | `start({debug:true})` requires a 32 KiB ROM-only build (`bytes[0x147]===0`). It uses `debugFactory` (`gameboy-debug-module.mjs`). | `step` and `inspect` | PC below `$8000` | PC, A, SP | Reads WRAM `$C000..$DFF0`. Also exposes `inspectDebug` for a bounded live read. |
| NES | Mapper 0 only (`debugSupported = ready && mapper===0`) | step, **over**, **out**, inspect | `$8000..$FFFF` | PC, A, X, Y, SP | Only machine with up to 8 RAM watches and "pause on change". Step over and out are shown only when the context key prefix is `nes`. |
| Spectrum | Always `debugSupported = true` after `ready` | `step` and `inspect` | Any word, but below `$4000` only with local ROM | PC, A, SP | RAM `$4000..$FFF0`. Sample carries `screenBytes`. |
| C64 | chips source runtime only (`debug` rejected for VICE and for state restore) | `step` and `inspect` | Any word | PC, A, X, Y, SP | State save is off while debugging (`stateSupported = !debugSupported`). |
| DOS | `.COM` only, no mounted media, no shell, no snapshot | `step` and `inspect` | Words (offsets) | PC, SP | Registers are 16-bit (`ax..ss`). The editor bar prints only PC and SP. |
| Atari 800 | XEX build only (`debugWorkerFactory`). Disk mount and capture are refused while debugging. | `step`, `inspect`, `resume`, `pause` | Any word | PC, A, X, Y, SP | `step` stops with an error after 12 frames with no retired instruction (`stepBudget`). |
| Atari 2600 | Unbanked 4K only (`board==='4k'`) | `step` and `inspect` | Addresses with bit `$1000` set | PC, A, X, Y, SP | RAM `$80..$F0` only. |

### 1c. Memory and visual inspector

Implemented in `console-inspector.mjs` and `console-inspector-core.mjs`. It is read-only and uses paused snapshots. The memory view is a 16-byte window in 8-byte rows, with paging and byte-change highlighting.

| Machine | Memory window (`memoryWindows`) | Disassembly decoder | Visual view |
|---|---|---|---|
| Game Boy | WRAM `$C000..$DFF0` | SM83 (base and CB) | **Tiles** (VRAM 6144 bytes, 2bpp, change highlight) |
| NES | CPU RAM `$0000..$07F0` | official 6502 | **Tiles** (PPU pattern memory, 8192 bytes) |
| Spectrum | `$4000..$FFF0` | Z80 base and CB. DD, ED and FD prefixes list as undecoded. | **Screen** (256x192 from 6912 bytes, cell address picker, changed cells) |
| C64 | backing RAM `$0000..$FFF0` | official 6502 | None |
| DOS | COM segment offsets `$0000..$FFF0` (initial `$100`) | Small 8086 subset (jumps, `MOV` reg/imm, `INT`, push/pop, a few flag ops). Most ALU and memory forms list as undecoded. | None |
| Atari 800 | backing RAM `$0000..$FFF0` | official 6502 | None |
| Atari 2600 | RIOT RAM `$80..$F0` | official 6502 | None |

Feed gap to verify (superseded by §5.3). `capture()` in `console-inspector.mjs` builds the disassembly from `current.fetchBytes`, with a DOS-only fallback to `current.instruction`. In the adapters inspected at baseline, only Game Boy (`fetchBytes`) and NES (validated `fetchBytes`) produce that field, and DOS supplies `instruction`. The validators for Spectrum and C64 name a 3-byte `opcode` field. The Atari 800 validator names a 1 to 3 byte `instruction` field. The Atari 2600 sample has no instruction bytes. The baseline suspicion that the Code view shows "No trustworthy instruction bytes" for those four machines was later checked in the workers and did not hold. See §5.3.

### 1d. Actual playable input

Key handlers are `key(code, down)` on every adapter, with `releaseKeys()` or `release()` on pause and focus loss. Touch buttons are in `room.html` (`.touch-keys`, filtered by `data-machinekey`).

| Machine | Input path in source | Notes |
|---|---|---|
| Game Boy | Arrows, `KeyZ`=A, `KeyX`=B, `Enter`=Start, `ShiftRight`=Select | Complete D-pad and button set. Touch has A/B, Start, Select. |
| NES | `NES_KEYS` (`nes-format.mjs`, not inspected) | Same touch layout as Game Boy. |
| Spectrum | `SPECTRUM_KEYS` (not inspected) | Touch buttons expose only arrows, Space and Enter. Full keyboard needs "Focus keyboard". |
| C64 | `C64_KEYS`. Two modes (`setInputMode`): joystick or keyboard. Joystick port 1 or 2 (`setJoystickPort`). | Touch buttons cover the joystick only. |
| DOS | `DOS_KEY_CODES` (scancode map, including E0-prefixed keys and Pause/PrintScreen), plus `mouse(dx,dy,buttons)` | No touch mouse control in the workbench. |
| Atari 800 | Two modes: joystick (arrows, Space, Enter, plus F2/F3/F4/F7 console keys) or keyboard (`ATARI800_MACHINE_KEYS`) | Touch has Option, Select, Start and Break. |
| Atari 2600 | `ATARI2600_KEYS` (not inspected) | Touch Space, Enter, Select. Paddles are unsupported per the `room.html` note. |

### 1e. Opt-in audio

Every adapter starts muted. The inspected adapters differ in what controls exist.

| Machine | Audio source in app | Control |
|---|---|---|
| Game Boy | **Absent (app).** The adapter passes a 48000 Hz sample rate and a 4096-sample buffer to `_emulator_new_simple` but never reads audio. Output says "audio muted". The Game Boy has an APU. | None |
| NES | APU via `createNesAudio` | `setMuted`, `setVolume` (`nesMute`, `nesVolume`). Only machine with a volume control. |
| Spectrum | Instruction-timed beeper (`createSpectrumAudio`) | `setMuted` (`spectrumMute`) |
| C64 | SID (`createC64Audio`) | `setMuted` (`c64Mute`) |
| DOS | PC speaker (`createDosSpeaker`) | `enableSpeaker` in the adapter. No control in `room.html`. Verify `browser-dos.html`. |
| Atari 800 | POKEY (`createAtari800Audio`) | `setMuted` (`atariMute`) |
| Atari 2600 | **Absent (app).** No audio code or control. `room.html` states "sound output [is] unsupported". The 2600 has TIA audio. | None |

### 1f. Native media or session save (emulator side)

Browser-local only, explicit, no autosave. Statements about "no autosave" and "no upload" come from `room.html` text and adapter structure, not from storage code (not inspected).

| Machine | Emulator-side save or media | Evidence |
|---|---|---|
| Game Boy | **None.** No state or battery-save API. The cartridge has no disk. | `browser-gameboy.js` |
| NES | **None.** `room.html` says battery saves are unsupported. | `room.html` limitations text |
| Spectrum | **None.** Snapshots import and export, but no machine-state capture exists. Tape loading is not implemented (**Absent (app)**). | `browser-spectrum.js` |
| C64 | `captureState()` gives `.slc64` (chips) or `.slvice` (VICE) while paused. `captureDisk()` gives a writable D64 copy. Restore starts paused and muted. VICE snapshots cover firmware, PRG (including selected T64 entries) and D64 sessions only. The chips state is unavailable in debug sessions. | `browser-c64.js`, `c64Options` |
| DOS | `saveState()`, `exportDisk('a'..'d')` (floppy A/B, hard disk C, ISO D) and `reset()`, and `start({snapshot})` restores. The adapter provides all of these. The workbench `room.html` exposes none of them. | `browser-dos.js` |
| Atari 800 | ATR runtime copy: `mountDisk`, `captureDisk`, `warmReset`. UI: `atariDiskSave`, `atariDiskExport`, saved-ATR dialog, discard dialog. **No CPU/RAM state save.** | `browser-atari800.js`, `room.html` dialogs |
| Atari 2600 | **None.** | `browser-atari2600.js` |

### 1g. Shared editor/source saves versus emulator saves

These are separate stores. The UI text says so explicitly, and this matrix keeps them apart.

**Shared across all seven machines (source side):**
- Save project (`saveBtn`, `ideSave`, Ctrl/Cmd+S). Open saved project (`ideProjectsOpen`, `diskDialog`). Export project (`exportBtn`). Import project (`importFile`).
- Multi-file import (`ideSourceImport`), folder sync (`ideSyncDialog`), GitHub source control (`scmPanel`), library copy (`libraryCopy`), Kiro replacement with undo (`kiroUndo`).
- Source projects contain source documents only. They do not contain ROMs, floppy images, ATR disks, firmware or emulator state. `room.html` says this in `diskDescription` and the limitations text.

**Per machine, outside the project:**
- Native program export (`binaryBtn`) is the compiled or imported bytes. It is neither source nor a saved game.
- Emulator saves are in §1f: C64 states and D64, Atari 800 ATR, DOS states and disks (adapter only).
- Local firmware (Spectrum ROM, C64 ROMs) is held in the tab and excluded from projects and states.

**Gap:** Game Boy, NES, Spectrum and Atari 2600 have no emulator-side save at all, so for those four there is only the shared source save and native export.

### 1h. World Foundry

- **Generation** (`generateWorldSource` in `world-foundry-core.mjs`): hand-written Game Boy and NES generators are in this file. Other targets go through `generateTargetWorld` from `world-foundry-platforms.mjs` (not inspected). `WORLD_TARGETS` is Game Boy, NES and `WORLD_NATIVE_TARGETS` (contents not inspected). Any target outside `WORLD_TARGETS` throws "not implemented".
- **Workbench UI:** `foundryTarget` in `room.html` has only Game Boy and NES options, and the review button reads "Review Game Boy source". Verify whether script adds the other targets.
- **Replay** (`world-replay-native.mjs`): `buildFor` and `createWorldReplayAdapter` have entries for all seven. `REPLAY_MACHINES` in `world-replay-contract.mjs` also lists all seven. Replay builds only generated World Foundry source, never arbitrary editor programs. Input is injected as arrow-key presses through each core's `key()`. Observation differs by machine (`observedBy`):

| Machine | Observation | Tile reading | Position | Checkpoints |
|---|---|---|---|---|
| Game Boy, NES, Spectrum, C64, Atari 800 | `ram` | yes | yes | NES only |
| Atari 2600 | `packed-ram` (playfield bits) | yes, except the exit cell | yes | yes |
| DOS | `vga-status` | no (`null`) | no (`null`) | no |

- **Pair comparison** (`world-replay-pair.mjs`): defaults to NES and Atari 2600. A verdict exists only when both sides complete, pass `validateWorldReplay`, and report identical counts. Trace comparison needs checkpoints, which only NES and Atari 2600 provide.
- **Not play:** replay uses fresh cores and is separate from the live session. It does not show a human playing the game.

## 2. Gaps and concrete code entry points

Each row is an absent app capability unless marked otherwise.

| # | Gap | Machines | Entry point |
|---|---|---|---|
| 1 | No audio at all | Game Boy, Atari 2600 | `browser-gameboy.js` `tick()` and `start()` (audio buffer is allocated but unread). `browser-atari2600.js` has no audio path. Follow the pattern in `browser-nes.js` (`audioFactory`, `setMuted`, `validateNesAudio`). Add `#gameboyMute` / `#atari2600Mute` beside `nesMute` in `room.html`. |
| 2 | No emulator save or state capture | Game Boy, NES, Spectrum, Atari 2600 | Add a `captureState` / `start({state})` pair like `browser-c64.js` (`capture('state')`, message types `saveState` and `state`). Cartridge battery RAM for Game Boy and NES is a separate item, and is a real hardware feature (**Absent (app)**). |
| 3 | No CPU/RAM state save | Atari 800 (ATR disk only) | `browser-atari800.js`: add a capture request like `requestDisk('diskSnapshot')`. |
| 4 | DOS save, disk export, speaker and mouse have no workbench controls | DOS | `browser-dos.js` exports `saveState`, `exportDisk`, `reset`, `enableSpeaker`, `mouse`. `room.html` has no DOS options block like `c64Options`. Verify `browser-dos.html` first. |
| 5 | Code view may have no instruction bytes (baseline suspicion, corrected in §5.3: bounded `fetchBytes` is present) | C64, Spectrum, Atari 800, Atari 2600 | `console-inspector.mjs` `capture()`: widen `current.fetchBytes ?? (DOS ? instruction : null)` to also use `opcode` and `instruction`, only once the worker samples are confirmed. The 2600 sample needs an instruction-byte field in its worker and in `validateDebugSample`. |
| 6 | Step over and step out exist only for NES | all others | `ide-debug-workspace.mjs` `renderEditor`: `buttons[action].hidden = prefix(c) !== 'nes'`. Needs a per-adapter call-depth tracker like NES `canStepOut`. |
| 7 | Pause/continue and run-to-cursor may not reach DOS and Atari 800 | DOS, Atari 800 | `invoke(c,'Pause')` clicks `#<prefix>DebugPause`. `room.html` has `dosDebugStep` and `atari800DebugStep` but no `dosDebugPause` or `atari800DebugPause`. F5 toggle and `runToCursor` would find no button. Verify whether script creates them. `invoke(c,'Inspect')` likewise targets `#<prefix>DebugInspect`, while those panels use `...DebugRead`. |
| 8 | Narrow debug scope | Game Boy (32 KiB ROM-only), NES (mapper 0), Atari 2600 (4K), Atari 800 (XEX only), DOS (COM, no media), C64 (chips) | The `debug` guards at the top of each adapter's `start()`. |
| 9 | Visual inspector only for NES, Game Boy, Spectrum | C64, DOS, Atari 800, Atari 2600 | `console-inspector.mjs` `tilesFor`, `render()` and `consoleTilePixel` (2bpp planar only). The 2600 has no tile hardware (N/A). C64 character and sprite data and Atari character sets would need new view code. |
| 10 | No chip-register or non-RAM memory views | all seven | `memoryWindows` limits reads to CPU-visible RAM. NES has no OAM, nametable or palette view. C64 has no VIC/SID/colour RAM view. Atari 800 has no ANTIC display list. 2600 has no TIA registers. |
| 11 | Disassemblers are partial | DOS (small subset), Spectrum (no DD/ED/FD), all 6502 targets (official opcodes only) | `console-inspector-core.mjs`: `dos()`, `eighty()`, `rows6502`. |
| 12 | Editor register bar is incomplete for DOS | DOS | `renderEditor` reads only `pc, a, x, y, sp`. The DOS sample has `ax, bx, cx, dx, cs, ds, ss, flags`. |
| 13 | Workbench labels disagree with the catalog | C64, NES | `room.html` selector small-text and `c64Availability`, versus `NES_READY`/`C64_READY` in `machine-catalog.js`. Verify the startup code. |
| 14 | World Foundry UI offers two targets | Spectrum, C64, Atari 800, Atari 2600, DOS | `room.html` `#foundryTarget`. The core and replay already accept more targets. |
| 15 | Spectrum tape loading | Spectrum | Not implemented. `room.html` says so. |
| 16 | Single native-import control | all | `#programFile` with `#nativeImport`. DOS media goes through a separate page. |

## 3. Hardware-inapplicable versus absent in the app

Do not count these as parity gaps:

- **N/A (hardware):** keyboard text entry on the Game Boy, NES and Atari 2600. BASIC or a shell on those three cartridge machines. Disk media on cartridge machines. User-supplied firmware for Game Boy, NES and 2600 (the cartridge is the whole program). A mouse on every machine except DOS. A tile/pattern viewer for the 2600, which has no tile hardware. Original Commodore, Atari and Sinclair ROMs are not bundled for licensing reasons. That is a distribution limit, not a missing hardware feature.
- **Absent (app), real hardware features:** Game Boy and 2600 audio. Battery saves on cartridges. Spectrum tape. 2600 paddles, PAL, and Superchip RAM. Atari 800 peripherals not exposed (`room.html`). Mouse or lightpen where the hardware had them. NES boards beyond the listed mappers. PAL on NES and VICE-less C64 NTSC (chips is PAL only).

## 4. Limits of this document

- It reads only the listed files (baseline `9483078`). Workers, formats and storage were not opened for sections 1 to 4. Findings that depend on them say "verify".
- Sections 1 to 4 record what the source declares. They do not say any item builds, runs, plays or passes on a browser or device. Section 5 carries the later runtime results and their limits.
- The Atari 800 row follows `room.html`: browser, device and general-game compatibility are unverified, and not all hardware diagnostics are claimed to pass.
- No product code was changed by this document or its companion test update.

## 5. Verified update (after baseline `9483078`)

Results below were supplied by the people who ran them and are recorded here as reported. This edit did not rerun them. They apply only to the scope named in each line.

### 5.1 Build, run, export and replay

- **Desktop Chromium, default build and run:** an actual default Build & Run was performed for all seven machines. Native export bytes and hash were checked for all seven. The hash values are not recorded in this document.
- **World Foundry replay tests:** 55 replay tests pass. Actual World Foundry traces cover all seven machines, on desktop and on 390 px mobile emulation. For DOS the traces are counts only, consistent with `vga-status` observation having no tile or position reading (§1h). Mobile emulation is a viewport emulation, not a physical device.

### 5.2 IDE debugger and audio

- **IDE pause, continue, pause:** works in actual runs for DOS and Atari 800. This narrows gap 7 for those two machines. Run to cursor and the Inspect button path were not part of this check.
- **Opt-in native PCM audio, real emulator:** Game Boy and Atari 2600 each produce opt-in native PCM at 48000 Hz and 31440 Hz, with pause and stop behaviour checked. Only Game Boy has a volume control in this batch. Atari 2600 has no volume control yet. This supersedes the "Absent (app)" audio rows in §1e and gap 1 for those two machines.
- **Limit on audio evidence:** tests that inject synthetic dependencies (fake audio contexts or fake factories) are not real audio device tests, and none is claimed as one. No claim is made about audible output on a physical device.
- **DOS PC speaker:** the speaker logic already exists in `browser-dos.js`. It is now exposed with an opt-in mute control, and that was checked in Chrome (see §5.5). This supersedes the earlier "in progress" status. No Sound Blaster claim is made.

### 5.3 Inspector caveat, corrected

The baseline concern that the Code view might lack instruction bytes for Spectrum, C64, Atari 800 and Atari 2600 is corrected. A real bounded `fetchBytes` is present in all the suspected core and worker paths for those four machines. The visual views are still per hardware: tile or screen views exist only where §1c lists them, and this is not full parity.

### 5.4 Outstanding

- Save-state parity (§1f, gaps 2 and 3). Narrowed by §5.5: Game Boy (ROM-only) and NES (NROM) now have a volatile current-run slot. **Spectrum part superseded by §5.6.** Still open: a runtime save slot for Atari 2600, CPU/RAM state for Atari 800 (disk only today), and aligning the existing, different C64 and DOS persistence.
- Instructions for hardware-specific media inputs.
- Step Over and Step Out for machines other than NES (gap 6). Watchpoints beyond NES also remain open.
- A deeper audit of the visual inspector (gaps 9 and 10). Visual-inspector gaps remain open.
- Test baseline: the broad prior machine readiness suite has six failures, in C64 and the Kiro mocks. They are not fixed in this lane.
- `test_machine_catalog.cjs` now checks lazy wrappers by exact enabled key set, callability and dispatch through a synthetic import callback, instead of identity against eager mocks. The strict C64 native-validator identity check is kept. It is a wiring test, not a real module or audio test.
- No publication is made or implied.

### 5.5 Follow-up verification: runtime save slot (Game Boy, NES) and DOS speaker

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. They narrow the "no emulator save" rows in §1f and gap 2 for the two machines named, within the scope stated here.

**Scope.** Real Chrome, local stock Game Boy (binjgb, ROM-only) running Ghost Garden, and NROM NES running Lantern Patrol, both on the native runtime.

**Native runtime checks (both machines):**
- Capture while paused.
- Move right and confirm the rendered image changes.
- Restore: the exact saved frame and the frame counter come back, paused.
- Resume: play continues from the saved position.
- Repeated restore and recapture work.
- A foreign state, and a stale state after restart, are rejected.

**Additional native NES tests:**
- Exact RAM and deterministic continuation after restore.
- Rejection of a state from another ROM identity.
- Mid-frame debugger step.

**Flat IDE flow.** Verified for both machines with a desktop click run at 1440 px and a touch-emulation run at 390 px. Steps: build, pause, save, resume and pause, restore, confirm still paused, confirm the original editor source is unchanged, then Stop clears the slot. Zero page errors and zero off-host requests were observed. Touch emulation is a viewport and input emulation, not a physical device.

**Limits.**
- It is a single volatile current-run slot. It is not an imported or exported save, and it is not battery RAM.
- No Game Boy debug-sidecar claim.
- No non-NROM NES claim.
- No physical device claim.

**DOS PC speaker.** The existing speaker is exposed in the workbench with an opt-in mute, checked in Chrome. No Sound Blaster claim.

**Still outstanding.**
- ~~Full runtime saves for Spectrum and Atari 2600.~~ Superseded for Spectrum by §5.6. Atari 2600 remains open.
- Atari 800 has only disk saves, with no CPU/RAM state.
- Align the existing, different C64 and DOS persistence.
- Debugger Step Over, Step Out and watchpoints outside NES, and the visual-inspector gaps.

No release or deploy is made or implied.

### 5.6 Follow-up verification: Spectrum runtime save slot

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. §1f, gap 2, §5.4 and §5.5 are kept as written. Where they say Spectrum has no emulator save or that a Spectrum runtime save is outstanding, §5.6 supersedes that statement for the scope below only.

**Native Chrome Worker, normal play.** Program: generated Spectrum "Lights". Steps and results:
- Pause and save.
- Movement changed the frame.
- Restore reproduced the exact pixel hash and frame counter, and stayed paused (no resume).
- Resume continued from the saved position.
- Repeated restore worked.
- Stale and forged handles were rejected.

**Firmware cases.** The same browser probe passed without firmware, and with a scratch 16 KiB zero-filled test ROM. The scratch ROM is a test fixture only. This is not a claim of official ROM compatibility.

**Flat IDE flow.** Shared Build/Run and save/restore were verified in desktop Chrome at 1440 px and in 390 px touch-emulation Chrome. The editor source was unchanged. Stop cleared the slot. No outside requests and no errors were observed. Touch emulation is a viewport and input emulation, not a physical device.

**Actual Z80 tests.** These confirmed byte-equivalent PCM with a one-shot beep, and visual FLASH restoration across frame 16.

**Limits.**
- One volatile current-run local slot only.
- No portable save file, no import or export, and no arbitrary state input.
- No physical device claim.
- No release, deploy or video is made or implied.

**Still outstanding.** A runtime save slot for Atari 2600. Atari 800 CPU/RAM state (disk saves only today). Aligning the existing, different C64 and DOS persistence. Debugger Step Over, Step Out and watchpoints outside NES, and the visual-inspector gaps.

### 5.7 Follow-up verification: Spectrum Step Over and Step Out

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. Advanced Spectrum Step Over and Step Out now supersede the earlier missing-row statements for Spectrum in gap 6, §1b, §5.4, §5.5 and §5.6, which are kept as written. Spectrum watchpoints are not covered and remain open.

**Actual Chrome run.** Desktop clicks at 1440 px and a 390 px touch run. Program: the original recursive Z80 source, compiled in the workbench.
- Real breakpoint at PC `8009`, SP `FFFE`, source line 8.
- Clicking Over reached `800C`, SP `FFFE`, line 9. It did not stop in the inner call at SP `FFFC`.
- Clicking Out reached `8005`, SP `0000`, line 4.
- The editor highlight was visible at each stop.
- The editor source was unchanged, and no external traffic was observed.
- Touch emulation is a viewport and input emulation, not a physical device.

**Scope.**
- The tracker follows observed CALL, RST and RET only.
- It is bounded, and conservative when execution is interrupted or the call state is unknown.
- A breakpoint takes priority where it applies.
- Restore clears the tracked calls.

**Limits.**
- No claim of arbitrary Z80 execution.
- No watchpoint coverage for Spectrum.
- Other machines besides NES and Spectrum are unchanged.
- No release, deploy or video is made or implied.

**Still outstanding.** Watchpoints outside NES and Spectrum (see §5.8 for Spectrum), Step Over and Step Out for the remaining machines, a runtime save slot for Atari 2600, Atari 800 CPU/RAM state, C64 and DOS persistence alignment, and the visual-inspector gaps.

### 5.8 Follow-up verification: Spectrum RAM watchpoints

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that Spectrum has no watchpoints (§5.7 and the NES-only watch rows in §1b and §5.4) are kept as written. §5.8 supersedes them for Spectrum within the scope below.

**Feature.**
- Spectrum offers RAM value-change watches, up to eight RAM bytes.
- There is no same-value pause: a write that leaves the byte unchanged does not stop execution.
- A hit shows the old and new values and whether it came from an interrupt or an instruction.

**Actual Chrome run (real build).** Desktop clicks at 1440 px and a 390 px touch run.
- Watch `$8200`. The hit changed 42 to BD and was attributed to PC `$8002`.
- Clear the watch and continue.
- The editor source was unchanged.
- Touch emulation is a viewport and input emulation, not a physical device.

**Native tests.**
- An interrupt stack write is reported before the handler runs, and the breakpoint and save phase are preserved.
- A same-valued LDIR transfer is ignored.

**Limits.**
- RAM bytes only. No ROM or port watches are claimed.
- No physical device claim.
- Other machines besides NES and Spectrum are unchanged.
- No product change elsewhere, and no release, deploy or video is made or implied.


### 5.9 Follow-up verification: Atari 800 runtime save slot

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that Atari 800 has no CPU/RAM state save (§1f, gap 3, §5.4, §5.5, §5.6 and §5.7) are kept as written. §5.9 supersedes them for the narrow scope below only.

**Scope.** One volatile current-run slot for the Kiro Atari 800 path.
- Applies to a normal XEX after the loader has finished, with no mounted disk.
- BASIC-only and debug sessions are not covered.
- Warm reset, disk mount and Stop invalidate the slot.

**Native checks.**
- Real CPU RAM at `$3000` and the exact saved RGBA and frame counts were checked.
- A deterministic three-frame visual and RAM continuation was checked in the microprogram, including repeated restore.
- Audio is not replayed on restore. No claim is made that future PCM will be exact.

**Flat IDE flow.** Actual desktop Chrome at 1440 px and 390 px touch emulation. Steps: flat IDE, Build & Run, Save, Restore. The editor source was unchanged. Restore stayed paused. Stop cleared the slot. Touch emulation is a viewport and input emulation, not a physical device.

**Tests.** The 100 existing Node tests pass, with the upstream wasm 12 integration checks and 15 disk checks. No browser hardware or physical device claim is made.

**Limits.**
- Disk-backed runtime saves remain unverified. Disk file export is unchanged.
- Other platform gaps are unchanged.
- No release, deploy or video is made or implied.

### 5.10 Audit: Atari 2600 checkpoint overlay build (core level)

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. Earlier sections, including the Atari 2600 "no emulator save" statements in §1f, gap 2, §5.4 to §5.9, are kept as written. The "browser room has not been checked" and "Atari 2600 no emulator save" statements are historical. The "Browser verification (added later)" block at the end of §5.10 supersedes them for the Atari 2600 runtime save slot only, within the scope stated there. No other section is changed.

**Build.** `node native/atari2600/build-core.mjs` is the baseline command. `node native/atari2600/build-core.mjs --checkpoint-overlay` applies the fixed 16-file context patch `native/atari2600/checkpoint-overlay.patch` to temporary copies of vendored files. The upstream pinned files stay unchanged. Both compile through esbuild 0.28.2. See `src/vendor/6502ts/README-SECOND-LIFE.md` for the allowlist and containment rules.

**Hashes (SHA-256).**
- Patch: `ad46cc4171c896f00d3b74552828bfcf14b5154da777240f22ae47e096cb893c`.
- Overlay hardware build: `22eef0dcddf00f010d8d3b80eb3a64a540e3a87c412aff5f9991c396c343a431`, reproduced twice.
- Baseline hardware build, unchanged: `da261822f4b21181b0c05f5e7478e8842b8b9a4ebd96f64af3d139f4139ecb3c`.

**Scope.** One volatile local checkpoint within the same run. There is no replay and no raw input recording.

**Core-level checks.**
- A probe that assembles a program through the genuine core and adapter verified F8, F6 and F4. After the active bank is restored, the real CPU writes `$42`. It would write `$BD` if the startup bank were used.
- Direct core test, 2K cartridge: frame and RAM restore.
- 4K Board proof from the previous wave: the next frames run, PCM is nonzero, and a real WSYNC halt was observed.

**Limits.**
- ~~Browser room verification is pending. No Chrome, flat-IDE, touch or device result exists for this checkpoint.~~ Superseded by the browser verification block below, for the scope stated there.
- Not deployed. No release, deploy or video is made or implied.
- The debugger is not introduced on non-4K boards. It remains limited to unbanked 4K (§1b).
- ~~Atari 2600 runtime save slot stays outstanding until the room flow is verified.~~ Superseded below for the scope stated there.

**Browser verification (added later).** Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them.

*Room flow, actual browser.* In the actual room at desktop 1440 px and at 390 px touch emulation: Atari 2600 was selected, the original 4 KiB "Signal Garden" was built, then paused, saved, resumed, paused again and restored. Stop cleared the slot. The editor source was unchanged. No external requests and no page errors were observed.

*Worker and Canvas adapter, separate run.* A real browser Worker and Canvas adapter ran original homebrew-compatible fixtures for each of 2K, 4K, F8, F6 and F4, in both viewports.
- Joystick input visibly changed a frame.
- The first restore and a repeated restore painted the exact saved pixels and frame counter.
- The session stayed paused throughout.
- Stop invalidated the handle.

*Bank resumption, separate coverage.* Non-startup bank resumption for F8, F6 and F4 was tested independently in the native Board and in the core, by an actual guest RAM write. It is not part of the browser Worker run above.

*Boundaries.*
- 390 px runs are viewport and touch emulation, not a physical phone. No physical device claim.
- No remote run, release or deploy.
- The banked debugger remains unsupported. The debugger stays limited to unbanked 4K.
- This does not establish full seven-machine parity. Other outstanding items are unchanged.
- No claim is made about later browser performance. The earlier 0.3 ms direct core result is a core measurement and is not a prediction for the browser.

### 5.11 Follow-up verification: C64 source-debugger same-run Save/Restore (chips)

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that the C64 chips state is unavailable in debug sessions (§1b, §1f, "State save is off while debugging") are kept as written. §5.11 supersedes only those missing chips debug-snapshot statements, for the scope below.

**Scope.**
- C64 chips runtime only. The native ROM and WASM are unchanged.
- One volatile, opaque slot, valid only for the current run.
- Save is accepted only while paused at a safe instruction stop.
- The slot holds the counters (cycles remaining and frames), the prior-breakpoint skip, the packed registers, and the native RAM and pixels.

**Native checks.**
- A real continuation after Restore was compared with an uninterrupted twin run.
- The SID PCM was exactly equal and nonzero. It is prepended once on the next full frame. Restore itself emits nothing.

**Flat IDE flow, actual browser.** Desktop at 1440 px and touch emulation at 390 px. The original sample was compiled with two breakpoints.
- Save at the highlighted line 5.
- Continue to line 6, with the marker incremented.
- Restore returned to line 5, still paused.
- Continue hit line 6 exactly again.
- A repeated restore worked.
- The source was unchanged, there were no external requests or page errors, and Stop cleared the slot.

**Limits.**
- The 390 px run is viewport and touch emulation, not a physical phone. No 3D room claim.
- VICE is not covered.
- The existing portable state format and its validation are unchanged. The slot is not a portable save.
- No release, deploy or video is made or implied.

### 5.12 Follow-up verification: Game Boy source-debugger same-run Save/Restore

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that Game Boy has no debug-sidecar save claim (§5.5 "No Game Boy debug-sidecar claim") are kept as written. §5.12 supersedes only that statement, for the scope below.

**Scope.**
- Game Boy debug sidecar, ABI v2 (see `src/vendor/binjgb/DEBUG-BUILD.md`). The sidecar hash there was updated to `0e12023f025368eac41f395161b4f1de066f031e95004c4e8bec0746e8aaa90b`.
- One volatile, opaque private checkpoint, valid only for the current run.
- 32 KiB ROM-only debug builds, as in §1b.

**Flat IDE flow, actual Chrome.** Desktop at 1440 px and touch emulation at 390 px, using the shared save and restore controls. The original small RGBDS sample was compiled in the workbench with a breakpoint at line 10.
- Save while paused at line 10.
- Continue to line 11.
- Restore returned to line 10, still paused.
- Continue reached line 11 again.
- A repeated restore worked.
- Stop cleared the slot.
- The editor source was unchanged. No off-host requests and no page errors were observed.

**Native and build verification (reported).** This replaces the earlier provisional statement that no native partial-pixel test was claimed.
- Two fresh builds of the sidecar matched byte-for-byte at the current hash above.
- Eight Game Boy debugger tests and 33 normal Game Boy tests passed, with no skips.
- An independent restored-versus-uninterrupted Wasm twin comparison covered the saved partial pixels, a distinct first completed frame, the PC and register state, and the tick and event sequence across two audio-full rollovers.
- Extra check: 100 Ghost Garden checkpoint restores matched ticks, PC and native pixels.
- The twin comparison verifies timing. It does not verify host PCM output or audible audio.

**Limits.**
- No host PCM or audible-audio claim.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No 3D room claim.
- Not a portable save, not battery RAM, and no import or export.
- No remote run, release, deploy or video is made or implied.
- This does not establish full seven-machine parity. Other outstanding items are unchanged.

### 5.13 Follow-up verification: Kiro DOS pause-only shared Save/Restore (normal v86)

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that DOS has no workbench save control (§1f, gap 4) and that DOS debugging has no snapshot (§1b) are kept as written. §5.13 supersedes only the missing shared Save/Restore for normal v86 DOS, for the scope below.

**Scope.**
- Normal v86 DOS only. This is not the separate DOS debugger.
- Pause-only: Save and Restore are available through the shared controls while paused.
- One opaque slot, valid only for the same run.
- Restore returns the CPU and VGA state. It rewinds only the live writable disk working copies.
- No imported file and no previously exported file is overwritten.
- The portable save envelope is unchanged.
- A fresh candidate is verified before it replaces the current slot. After a failed candidate, the existing slot remains reusable.

**Flat IDE flow, actual Chrome.** Desktop at 1440 px and touch emulation at 390 px. Steps: build, pause, shared Save, resume and pause again, shared Restore (still paused), then Stop, which invalidated the slot. The editor source was unchanged. No off-host requests and no page errors were observed.

**Separate adapter matrix, real Chrome.** Run at the same two viewports, with drive A only and with drive A plus a managed drive C. An original generated guest program writes `MARK.BIN` to the drives.
- The marker went A, then B, then A again across Save, continue and Restore.
- The exact captured frame and count were restored.
- A repeated restore worked.
- After a restore, the real guest advanced from A to B again.
- This is an emulator run in a browser. It is not hardware testing.

**Separate all-drive run, real Chrome.** This is a different run from the matrix above, which stays as recorded (standalone A, and A plus C). It fully passed at 1440 px and at 390 px touch emulation.
- The original guest wrote identical one-byte markers, A and then B, to the writable drives A, B and C.
- An exact checkpoint rewound each of those three drives to marker A.
- The real guest then advanced again.
- The exact captured VGA frame and counter were restored.
- A repeated restore worked.
- An original read-only ISO on drive D stayed byte-identical, at the first restore and at the repeated restore.
- This is an emulator run in a browser. It is not hardware testing. Touch emulation is a viewport and input emulation, not a physical device.

**Controlled Worker fault and race cases.** These are separate deterministic tests that use real ArrayBuffer transfer. They are not part of the Chrome runs above.
- A failed candidate kept the old export.
- Retry and repeat.
- Competing resume.
- Stop during restore.
- Reentrant Stop.

**Limits.**
- No separate debug-session save is claimed.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No 3D room claim.
- No release, deploy or video is made or implied.
- This does not establish full seven-machine parity. Other outstanding items are unchanged.

### 5.14 Follow-up verification: DOS debugger same-run Save/Restore

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The §5.13 statement that no separate debug-session save is claimed is kept as written. §5.14 supersedes it only for the DOS COM debugger and the scope below. See `src/vendor/v86/DEBUG-BUILD.md`.

**Scope.** One opaque slot, valid only for the current run. The original COM and the current breakpoints are owned by the run and are not serialized in the slot. It is not a portable file.

**Actual Chrome, flat IDE.** Desktop at 1440 px and touch emulation at 390 px.
- Source line 7, 8, 7 (restored, immediately paused), 8.
- AX 5, 6, 5, 6.
- A repeated restore worked.
- Stop invalidated the slot.
- The source was unchanged. No off-host requests and no page errors were observed.

**Actual v86 in Node.** Two breakpoints with the same stop reason.
- Exact registers, count and native RAM bytes matched.
- Branch JNS was driven by the preserved effective sign.
- The current breakpoints were retained.
- Repeat used the latest handle.
- A HLT stop was refused.

**Tests and build.** 26 focused tests passed, plus a separate HLT invocation. The existing baseline binary was reproduced, and the final build was reproduced twice.

**Limits.**
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No 3D room claim.
- No public release, deploy or video is made or implied.
- This does not establish full seven-machine parity. Other outstanding items are unchanged.

### 5.15 Follow-up verification: regular C64 same-run shared pause Save/Restore (chips and VICE)

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that C64 state is portable-file only, and that the shared controls do not cover regular C64 runs (§1f, §5.4 to §5.14), are kept as written. §5.15 supersedes only the missing shared pause Save/Restore for regular C64, for the scope below.

**Scope.**
- Regular (non-debug) local C64 runs on the chips runtime and on the supported VICE runtime.
- The shared Save and Restore controls work while paused. The slot is the latest save of the same run only.
- VICE covers supported firmware and PRG sessions, including selected T64 entries and D64 sessions only.
- The existing portable `.slc64` and `.slvice` state formats and their validation are unchanged.

**Frame and settle behaviour.**
- A FIFO frame that arrives after Pause is painted silently as the final frame, and Save settles after it.
- An injected regular-run failure preserves the current paused runtime and the current slot.
- Repeated Restore works.
- Stop or a restart makes the slot stale.

**Flat IDE flow, actual Chrome (chips).** Desktop at 1440 px and touch emulation at 390 px. Steps: Build, pause, shared Save, resume and pause again, Restore (still paused), then Stop, which invalidated the slot. The editor source was unchanged.

**Actual browser adapter.** Run on chips PAL and on VICE NTSC, at both widths.
- Native joystick input changed the frame.
- Restore painted the exact saved pixels and counters.
- The session continued from the saved state, and a repeated restore matched again.

**Real production Worker.** Verified:
- An actual 6510 frame and deterministic keyboard continuation.
- Input settings.
- Exact isolated D64 bytes and policy, read-only or writable, using the original inert drive fixture. This is not an actual guest disk-write test.

**Limits.**
- One volatile current-run slot. It is not a portable file, and nothing is imported or exported.
- The 390 px runs are viewport and touch emulation, not a physical phone. No physical hardware claim.
- No production binary changes.
- No public release, deploy or video is made or implied.
- This does not establish full seven-machine parity. Other outstanding items are unchanged.

**Added later: native VICE disk-write test.** 60 focused Node tests passed. A separate nonbundled native VICE test-only link wrote real sector bytes 0x5A then 0x33. A fresh staged portable restore returned exact 0x5A, a repeat worked, and the old working core and the caller original remained unchanged. This is not production Worker guest DOS, physical hardware or a new deploy.

### 5.16 Follow-up verification: Atari 800 mounted-disk same-run Save/Restore

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The §5.9 limit that disk-backed runtime saves are unverified, and the earlier statements that Atari 800 has no CPU/RAM state save, are kept as written. §5.16 supersedes only the disk-backed limit, for the normal mounted Atari scope below and only for the tested fixtures.

**Scope.** One volatile current-run slot for the normal mounted Atari path.
- One owned D1 ATR. The disk may be read-only, writable, or header protected.
- An XEX may be loaded before or after the mount.
- An ATR cold boot runs with BASIC off, after 180 frames.
- Audio is flushed. Restore does not replay audio.

**Not supported.**
- BASIC-enabled boot.
- Standalone BASIC.
- Debug sessions.
- A save taken mid-SIO.
- Portable states.
- Exact future PCM.

**Verified results (reported).** Desktop at 1440 px and touch emulation at 390 px, on the tested fixtures only.
- Immediate pixels after Restore matched exactly.
- Restore stayed paused, and Resume continued from the saved state.
- The real guest wrote to D1, and Restore rewound the disk to the saved bytes.
- The shared IDE Save and Restore controls were visible and worked in both viewports.

**Failure handling (reported).**
- A recoverable failure, code 103, rolled back and left the session usable.
- A refusal, code 106, left the existing slot in place.
- A fatal failure, code 105, yielded the exact prior disk.

**Limits.**
- Exact results are claimed only for the tested fixtures. No general game or disk compatibility claim, and not all hardware diagnostics are claimed to pass.
- The slot is not a portable save, not an exported ATR, and not an autosave. Disk bytes are not a source project.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No release, deploy or video is made or implied.
- This does not establish full seven-machine parity. Other outstanding items are unchanged.

### 5.17 Follow-up verification: Atari 800 BASIC-enabled same-run checkpoint (native)

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The §5.16 "Not supported" entries for BASIC-enabled boot and standalone BASIC are kept as written. §5.17 supersedes only those two entries, for the native scope below.

**Scope.** Standalone Altirra BASIC, and BASIC-enabled boot of one owned D1 ATR (read-only, writable or header-protected). A checkpoint is available only after a latched live Ready proof.

**Native checks (reported, targeted fixtures).** Restore matched exact PC, RAM, pixels and frame, and D1 bytes for the ATR cases. A restored run matched an unrewound twin.

**Browser verification (added later).** Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. Real Chrome, desktop at 1440 px and touch emulation at 390 px, each run independently, four passes in total. Flow for both the actual standalone "Boot replacement BASIC" and "Enable replacement BASIC on next ATR boot": pause, Save, resume, pause, Restore. The session stayed paused after Restore, the editor source was untouched, and Stop cleared the slot.

**Limits.**
- No browser-pixel-comparison claim for this slice. Exact pixel equality is claimed only in the native checks above. The 390 px runs are viewport and touch emulation, not a physical phone.
- No writable guest mutation under BASIC was measured.
- No general compatibility claim. No full register coverage (the fixtures read PC only). No exact PCM.
- No debug or warm-start support.
- The legacy XEX checkpoint record is unchanged.

### 5.18 Follow-up verification: C64 chips built-source Step Over, Step Out and RAM watches

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that Step Over and Step Out exist only for NES and Spectrum, and that watchpoints exist only for NES and Spectrum (gap 6, §1b, §5.4 to §5.8), are kept as written. §5.18 supersedes them only for the C64 chips built-source debugger, for the scope below.

**Scope.**
- Step Over and Step Out are bounded. They cannot follow an untrusted frame across interrupt or stack tricks.
- Up to eight RAM watches, in `$0002` to `$9FFF`.
- A write that leaves the byte unchanged does not stop execution.
- A watch starts at an instruction boundary and is not applied retrospectively.
- State restore clears the tracked return frames.

**Reported results.**
- WASM cases: recursive same-address breakpoint, step and watch.
- Chrome at desktop 1440 px and touch emulation at 390 px: source lines 2, 3, 4, 6, 5 in that order. A watch on `$4010` stopped at line 7. The checkpoint regression passed.

**Limits.**
- No VICE coverage. VICE and the normal (non-debug) runtime are unchanged.
- No physical phone claim. The 390 px run is viewport and touch emulation.
- No all-RAM or full watchpoint parity claim.
- No release, deploy or video is made or implied.

### 5.19 Follow-up verification: Game Boy source-debugger Step Over, Step Out and WRAM change watches

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that Step Over and Step Out exist only for NES, Spectrum and C64 chips, and that Game Boy has no watchpoints (gap 6, §1b, §5.4 to §5.8, §5.18), are kept as written. §5.19 supersedes them only for the Game Boy source debugger, for the scope below.

**Scope.**
- 32 KiB ROM-only debug builds, as in §1b.
- Step Over is bounded. Step Out uses tracked frames.
- Up to eight unbanked WRAM change watches. `C000` to `CFFF` is always allowed. `D000` to `DFFF` is allowed only in non-CGB mode.
- Tracking clears on restore and on resume.

**Real WASM interrupt fixture (reported).**
- Step Over from `015C`/`CFF0` reached `015F`/`CFF0`, and the marker rose by 2.
- Step Out from the nested ISR helper at `0170`/`CFEA` reached `0043`/`CFEC`, and the marker rose by 1.
- Step Out with no tracked frame is refused.
- A write that leaves the byte unchanged does not stop execution.
- Restore re-baselines the watches.

**Chrome flat IDE (reported).** Desktop at 1440 px and touch emulation at 390 px, with the source highlight visible at each stop.
- Step Over after an interrupt reached line 17.
- Step Into reached line 21.
- Step Out reached line 18.
- A watch on `C100` stopped at line 23.
- The editor source was unchanged.

**Limits.**
- No all-cartridge claim. Banked WRAM is not covered.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No release, deploy or video is made or implied.

### 5.20 Follow-up verification: Atari 2600 4K advanced stepping and RIOT RAM watches

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that Step Over and Step Out exist only for NES, Spectrum, C64 chips and Game Boy, and that Atari 2600 has no watchpoints (gap 6, §1b, §5.4 to §5.8, §5.18, §5.19), are kept as written. §5.20 supersedes them only for the Atari 2600 source debugger, for the scope below.

**Scope.**
- Unbanked 4K only, as in §1b.
- Advanced stepping uses bounded tracked returns.
- Up to eight distinct RIOT RAM value watches, in `$80` to `$FF`.

**Native checks (reported).**
- Flags held WSYNC at `F022`/`3022`.
- Step Out retired the remaining subroutine and reached `F00E`, SP `FF`, RAM `$80` = 1.
- A watch on the canonical `FE` address caught the JSR write of `$0D` through `$01FE`.

**Chrome flat IDE (reported).** Desktop at 1440 px and touch emulation at 390 px. Source lines: Over 7, Into 9, WSYNC-held 10, Out 8. A change to `$80` stopped with line 11 highlighted.

**Tests.** 53 focused tests passed, including the existing 4K exact checkpoint and the banked game regression.

**Limits.**
- No new banked debugger. The debugger stays limited to unbanked 4K.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No public release, deploy or video is made or implied.

### 5.21 Follow-up verification: Atari 800 XEX source-debugger RAM watches

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that watchpoints exist only for NES, Spectrum, C64 chips, Game Boy and Atari 2600, and that Atari 800 has no watchpoints (gap 6, §1b, §5.4 to §5.8, §5.18 to §5.20), are kept as written. §5.21 supersedes them only for the Atari 800 XEX source debugger, for the scope below.

**Scope.**
- Up to eight watches on plain RAM addresses `$2000` to `$BFFF`.
- The build used for normal Atari800 runs is unchanged.

**Real Wasm and worker (reported).**
- A write that stores the same value is ignored.
- A replacement made while paused was caught by the immediate next INC.
- Address `4000` changed 10 to 11, with next PC `200E`.
- Address `4100` changed 10 to 11, with next PC `2011`.
- When a breakpoint and a watch coincide, the watch hit is kept.
- The raw PC is the stop location. It is not the address of the writer.

**Chrome, actual editor (reported).** Desktop at 1440 px and mobile Chrome touch emulation at 390 px. The source line went 7, then 8, with the inspected RAM shown and the editor source unchanged.

**Build and tests (reported).**
- Offline builds with pinned Emscripten 4.0.10 reproduced identical JS and WASM.
- 80 focused tests passed.

**Limits.**
- No Step Over or Step Out for Atari 800.
- No debugger save.
- No debugging of an imported XEX.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No release, deploy or video is made or implied.

### 5.22 Follow-up verification: DOS COM source-debugger RAM value watches

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that watchpoints exist only for NES, Spectrum, C64 chips, Game Boy, Atari 2600 and Atari 800, and that DOS has no watchpoints (gap 6, §1b, §5.4 to §5.8, §5.18 to §5.21), are kept as written. §5.22 supersedes them only for the DOS COM source debugger, for the scope below.

**Scope.**
- Up to eight read-only value watches at base-relative conventional RAM addresses of the bound COM.
- A write that leaves the byte unchanged produces no event.
- A change is reported when the bound COM resumes.
- Source COM only. Normal v86 DOS runs and shell sessions are not covered.

**Actual FreeDOS/v86 fixture (reported).**
- A decoy write of `31` at `0210`, made with DS=CS+1, did not stop execution.
- A write through an alias at `0200` changed `00` to `42` at `010F`.
- A write with a CS override changed `42` to `57` at `0115`.
- A real DOS root directory query changed the marker from `A5` to `00` at `010B`, with carry clear.

**Private checkpoint (reported).** A private checkpoint taken at a watch stop restored the exact marker and IP. A repeated restore resumed without a stale watch hit.

**Chrome (reported).** Actual desktop Chrome and touch emulation Chrome showed real source lines 9 and 10. The earlier checkpoint flow was validated again in the browser.

**Tests and build (reported).** 20 focused tests passed. The pinned native binary was reproduced on a repeat build.

**Limits.**
- No claim beyond the source COM debugger.
- The touch run is viewport and touch emulation, not a physical phone. No physical device claim.
- No public release or deployment is made or implied.

### 5.23 Follow-up verification: Atari 800 XEX source-debugger Step Over and Step Out

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The §5.21 limit "No Step Over or Step Out for Atari 800", and the earlier statements in gap 6, §1b and §5.4 to §5.22, are kept as written. §5.23 supersedes them only for the Atari 800 XEX source debugger, for the narrow scope below. See `src/vendor/atari800/DEBUG-BUILD.md` for the updated debug hashes.

**Scope.**
- Step Out is offered only directly after a proven Step Into of a JSR.
- The actual fetched opcode is retained for the retirement event.
- Completion needs both SP and stack proof. A manual stack unwind or an IRQ ends as untracked, not as a false success.
- Budget is 100k by default and 120k at most. Breakpoints and watches pause under their existing policy.
- Existing watch and normal run paths are unchanged.

**Real WASM (reported).**
- A tail JMP+RTS case: Over and Out each reached `$2006`, SP `FF`, marker 0.
- Both PLA variants were untracked at `$2019`, before any caller op.
- A faulty last-op `05` was fixed. The real last-op is `60`.

**Chrome, actual editor (reported, added later).** This replaces the earlier caveat that no browser result was claimed. Local Chrome, offline, 8 flows in total: two commands (Over and Out) at two viewports (desktop 1440 px and touch emulation 390 px), as recorded below.
- Over and Out each made a true return and highlighted the caller at source line 5.
- A manual stack unwind stopped as untracked at line 9, for both commands and both viewports.
- The editor source was unchanged. No page errors and no off-host requests were observed.

**Build (reported).** Two pinned offline builds were byte identical.

**Limits.**
- The 390 px runs are viewport and touch emulation. No physical phone claim.
- No further browser or test result is claimed beyond what is recorded in this section. Any further verification must be recorded separately.
- No release, publish, preview or video is made or implied. No editor checkpoint is made or implied.

### 5.24 Update: DOS COM debugger restricted stepping and sidecar hashes

Build facts below were supplied by the people who ran them and are recorded as reported. This edit did not execute anything. The earlier statements in gap 6, §1b, §5.4 and §5.14 to §5.23 are kept as written. See `src/vendor/v86/DEBUG-BUILD.md`.

**Sidecar hashes (SHA-256), final native build.** Two network-isolated builds were equal.
- Current raw: `844a38248be80b7fc813a4cb1c2d76cf640fc47f8a900c7fe5dc288282d3ccb5`
- Current gzip: `82e2b0cc5ddb775e3e3f96a44bb101c14abd1c041971a1adbfd3050ca9052791`

**Restricted stepping (description).**
- Source-built COM only. CS is the same real-mode code segment as the bound COM. SS is the same as at the observed CALL, not necessarily the SS at initial entry.
- Observed `E8` and `C3` near frames only.
- Conservative abort when the call state is not provable.
- Capped at 200000 instructions and 16 frames.
- No far-call or disk general debugging.

**Checkpoint.** A checkpoint is refused for stop reasons 7 to 9. The established checkpoints for ordinary stops (breakpoint, watch and the like) are unchanged. Tracked frames are not persisted in the slot.

**Limits.**
- No release, deploy or video is made or implied.

**Verification (reported, final binary).** Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. They cover the final hashes above and the restricted DOS COM stepping only. See `src/vendor/v86/DEBUG-BUILD.md`.
- 15 focused Node tests passed. They include a real v86 Worker case with a DS-only change (DS becomes CS+1 and SS stays unchanged), and a step that stopped at the caller (`0109`, SP `0300`, marker zero).
- A negative SS+1 decoy and a POP+JMP sequence were each rejected as untracked, for both step controls.
- A refusal on a non-call preserves the stop, including through Inspect.
- A coincident breakpoint keeps the breakpoint outcome. The ordinary debugger capture and restore cases pass.
- **Not verified:** a checkpoint at a coincident stop. The fixture rendered no frame, so there is no result for it.
- Local, sandboxed Chrome ran 8 toolbar flows at desktop 1440 px and mobile emulation at 390 px. On the actual source, line 9 was a tracked success and line 14 stopped as untracked. The source was unchanged.
- 18 licence package tests and 527 link byte checks passed.

**Verification limits.**
- Scope is observed near `E8`/`C3` frames in the source-built COM. This is not full x86 or general DOS coverage, and Step Over and Step Out for DOS media, far calls and interrupts remain unsupported.
- The 390 px runs are viewport and touch emulation. No physical phone claim.
- No deployment, public release, preview or video is made or implied.

### 5.25 Follow-up verification: Atari 800 XEX debugger same-run memory Save/Restore (cold replay)

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that Atari 800 has no debugger save (§5.21 limits) and that debug sessions are not covered (§5.9), are kept as written. §5.25 supersedes them only for the Atari 800 XEX source debugger, for the scope below. See `src/vendor/atari800/DEBUG-BUILD.md`, which also carries the currently shipped debugger hashes measured on the private candidate: WASM `b03cf1886c86148fd1bbebe788de3a910cd83c07d2c725250f050f19d03e669c` and JS `ff4a66b58da1b7bc043cc79bf0d4a1fb13ac83dd2dadeef99adb5a3fb7e1d245`.

**Scope.**
- One memory slot per run, for the same editor-built XEX run only.
- Requires at least one painted frame.
- Replay is bounded to 1800 emulated frames (about 30 seconds of running emulation, not a wall-clock pause) and 100 million instructions at most.
- Not portable and not persistent. No disk and no BASIC.
- No direct native snapshot, and no saved call or watch proof.
- The currently configured watches and breakpoints are preserved.
- Restore is a transactional cold replay against the exact ordinal. It must match all six registers and the 64 KiB RAM. Video comes from the last painted frame. A failure leaves the old worker in place.

**Reported results.**
- A verified 3-frame held Right with keyboard input queued while paused. The original and the restored run gave identical RGBA and PCM for the remainder and for the next frame.
- A callback from the old Worker was ignored, for both a stale frame and an error.
- Real room Save and Restore, twice each, at desktop 1440 px and 390 px touch emulation. The source line went 8 to 9, and the source was unchanged.

**Limits.**
- The 390 px runs are viewport and touch emulation, not a physical phone. No physical device claim.
- Coverage is not exhaustive.
- No push, deploy, release or video is made or implied.

### 5.26 Follow-up verification: Atari 2600 local debugger parity for native unbanked 2 KiB imports

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that the Atari 2600 debugger is limited to unbanked 4K (§1b, §5.10, §5.20) are kept as written. §5.26 supersedes them only for locally imported native unbanked 2 KiB cartridges, for the scope below.

**Scope.**
- Native unbanked 2 KiB imports get the local debugger, with the same advanced stepping and RIOT RAM watches described in §5.20.
- Existing 4 KiB behaviour is preserved.
- Existing banked play and Save State behaviour is preserved (§5.10).
- Source builds remain 4 KiB. A 2 KiB import is not produced by the build.
- An import has no editor-source mapping, so a stop is not tied to an editor source line.
- The debugger is not offered for F8, F6 or F4 boards.

**Tests (reported).** 77 focused Node tests passed. They include:
- A crossing JMP at the end of the 2 KiB image, at `F7FF`, with exact bytes `4C 20 F8`, which reaches `F820`.
- A distinct address `F020` is not falsely matched as that target.
- A RIOT `$80` RAM watch.
- A proven JSR with Step Over and Step Out, both returning to `F806`.
- Paused rewind.

**Browser verification (added later).** Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. They cover the actual local room in desktop Chrome at 1440 px and in 390 px touch emulation.
- A native 2048-byte `.A26` file was imported.
- A breakpoint at `F7FF` was set and hit.
- Step Into reached `F820`.
- A RIOT RAM watch halted at `F822` and showed the old and new values.
- Save and Restore at `F822` worked, and the session remained paused.
- The source stayed unmapped, and the editor source was unchanged.
- No page errors and no off-origin requests were observed.

**Limits.**
- ~~No browser result is claimed for this slice. No Chrome, flat-IDE, touch or physical device outcome was supplied.~~ Superseded for the browser results above only. The 390 px run is viewport and touch emulation, not a physical phone.
- No physical device claim.
- No banked debugger.
- No release or deployment is made or implied.

### 5.27 Follow-up verification: Atari 2600 native banked F8/F6/F4 limited raw debugger

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that the Atari 2600 debugger is limited to unbanked 4K and 2 KiB, and is not offered for F8, F6 or F4 boards (§1b, §5.10, §5.20, §5.26), are kept as written. §5.27 supersedes them only for locally imported native F8, F6 and F4 cartridges, for the limited raw scope below.

**Scope.**
- Controls: Pause, Step and Inspect.
- The debugger reports the true active bank, zero-based.
- Breakpoints use exact 16-bit PC values. Watches are RIOT RAM watches.
- Save State, taken while paused, restores the CPU and the active bank.
- Instruction bytes are suppressed entirely in banked sessions. The Code view does not show a fetched opcode or operands for a banked stop. The real opcode and operands can be read across multiple banks, so a single-bank read would not be trustworthy.
- No source mapping. An import has no editor-source mapping, as in §5.26.
- Breakpoints and watches are not bank-qualified. A breakpoint matches the PC in any bank.
- No advanced Step Over or Step Out for banked boards.
- No new compiler format. Source builds are unchanged.

**Browser verification (reported).** Local Chrome, actual room, native imports.

| Board | Viewport | Bank switch | Active bank |
|---|---|---|---|
| F8 | desktop 1440 px | `$FFF8` to `F020` | 1 |
| F6 | 390 px touch emulation | `$FFF6` to `F020` | 2 |
| F4 | desktop 1440 px | `$FFF4` to `F020` | 2 |

- In all three runs, Save State restored the paused PC and the bank.
- Each run stepped again after the restore.
- Each run triggered a RIOT watch on `$80` at `F022`.
- The editor source was unchanged.
- No page errors and no external requests were observed.

**Limits.**
- No PCM parity claim for the banked boards.
- Node tests (verified): 80 focused Node tests passed. They include all three core fixtures (F8, F6, F4), each run cold at the first hotspot. Repeated inspect leaves the last bank selected, and no fetch bytes are returned. A real step reaches `F020` in bank 1, 2 and 2 for F8, F6 and F4. Restore returns the original PC and bank, and a repeat restore works. This is a focused-suite result for the banked raw debugger only, not a total for any broader suite.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No deploy, release or video is made or implied.

### 5.28 Follow-up verification: Atari 2600 native banked F8/F6/F4 proven Step Over and Step Into/Out

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The §5.27 limit "No advanced Step Over or Step Out for banked boards", and the earlier statements in gap 6, §1b and §5.10 to §5.27, are kept as written. §5.28 supersedes only that limit, for locally imported native F8, F6 and F4 cartridges and the scope below.

**Scope.**
- Step Over and Step Into/Out work only after the call is proven. Each ends at the raw PC `F003`.
- The caller's bank is restored. A step that would end in the wrong bank (bank 0) is refused with a different-bank message.
- Unsupported or partial workers stay raw only.
- Restoring a checkpoint clears the call proof.
- Banked sessions still omit instruction bytes and have no source mapping, as in §5.27.
- Raw PC breakpoints are not bank-qualified.
- Source builds are unchanged.

**Browser verification (reported).** Local Chrome, the `room.html` flat fallback, real native banked imports.

| Board | Viewport | Restored caller bank |
|---|---|---|
| F8 | desktop 1440 px | 1 |
| F6 | 390 px touch emulation | 3 |
| F4 | desktop 1440 px | 7 |

- Each run tested the proven Step Over and the proven Step Into/Out. Both ended at raw `F003` with the caller bank restored.
- Each run also tested the wrong-bank (bank 0) case, which was refused with the different-bank message.
- Save and Restore to `F000` worked, and repeated independent paths were run.
- No app page errors and no external requests were observed.
- The source was unchanged.

**Tests.** 88 focused Node tests passed in the initial run.

**Limits.**
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No instruction bytes, source mapping or bank-qualified breakpoints for banked sessions.
- No credit claim.
- No deploy or release is made or implied.

### 5.29 Follow-up verification: C64 VIC screen and character inspector view

Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. The earlier statements that the C64 has no visual view and only a backing-RAM memory window (§1c, gap 9, gap 10 and §5.4 to §5.28) are kept as written. §5.29 supersedes them only for the VIC view described below.

**Browser verification (reported).** Same-origin local Chrome, flat room, at desktop 1440 px and at 390 px touch emulation. The actual debug binary was served through a local test substitution.
- The selected VIC view showed a relocated screen at `$6000` and glyph data at `$7950`.
- Bitmap mode hid the canvas, and standard mode restored it.
- The view has no link to the CPU backing RAM view.
- The editor source was unchanged.
- No page errors and no outside requests were observed.

**Native checks (reported).**
- The native side returned color 13, char code 42 and glyph row 165.
- The actual chargen ROM view and the CIA-selected bank were verified.
- Repeated snapshots changed no serialized state, PC or audio count.

**Core behaviour (reported).**
- The core copies the view into pause, Save and Restore, and Inspect.
- On an old binary the field is absent.
- In an unsupported mode the field is an explicit null.

**Limits.**
- The view excludes VICE, sprites and raster.
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- No release or deployment is made or implied.

### 5.30 Follow-up verification: DOS COM debugger logical VGA Screen view

Results below were supplied by the people who ran them and are recorded as reported. This edit did not run anything. The earlier statements that DOS has no visual view (§1c, gap 9 and §5.4 to §5.29) are kept as written. §5.30 supersedes them only for the logical VGA text Screen view of the DOS COM debugger, for the scope below.

**Real Worker (reported, independent run).** A native Worker fixture assembled with NASM, run on the actual v86 debugger Worker.
- Mode 03h. A decoy pair `$41`/`$17` sits at VGA offset `$0000`.
- The CRTC page start is programmed to `$1000`.
- The Screen view reported the exact first pair `$42`/`$4F`, then `$43`/`$1E`. The decoy at offset `$0000` was not shown.
- After a checkpoint Restore, the same stops and values repeated.
- Graphics mode 13h returned `null`.
- The source-debugger scope is unchanged: source-built COM only, as in §5.14 and §5.24.

**Controlled test (reported, not a guest run).** This test called the exact snapshot helper and the upstream row arithmetic on a mock 80x25 VGA. The mock is synthetic, so guest timing and a real guest program are not exercised.
- Row stride 164 (a byte count, not a count of cells or words), with the split at row 2, preserved the remapped words.
- VGA memory, retrace state and the start latch were unchanged by the snapshot.

**Browser verification (reported, added later).** Results below were supplied by the people who ran them and are recorded as reported. This edit did not rerun them. They cover local Chrome and the `room.html` flat fallback, at desktop 1440 px and at 390 px touch emulation.
- The tests observed VGA offset `$1000` with raw bytes `$42`/`$4F`.
- Column selection moved to `$1002`.
- The next breakpoint showed one highlighted cell, `$43`/`$1E`.
- Mode 13h hid the grid.
- No source edits were made and no off-loopback requests were observed.
- The 390 px run is viewport and touch emulation, not a physical phone.

**Tests (reported).** 45 focused Node checks passed. This is a focused-suite result for this slice only, not a total for any broader suite.

**Scope.**
- The view returns packed raw character and attribute bytes with their VGA offsets.
- It covers 40 and 80 columns, up to 50 rows.

**Limits.**
- No console-host font fidelity. The view is logical data, not a rendering of the original glyphs.
- No cursor or blink.
- No graphics modes. Mode 13h gives `null`.
- No COM memory mapping.
- No raster or video.
- ~~No browser result is claimed for this slice. No test counts are claimed here.~~ Superseded by the browser verification and tests above, for the scope stated there. No physical device claim.
- Nothing was pushed or deployed. No release, deploy or video is made or implied.

### 5.31 Follow-up verification: Atari 800 ANTIC raw display-list byte inspector view

Results below were supplied by the people who ran them and are recorded as reported. This edit did not run any command and did not rerun them. The earlier statements that the Atari 800 has no visual view and no ANTIC display data (§1c, gap 9, gap 10 and §5.4 to §5.30) are kept as written. §5.31 supersedes them only for the raw ANTIC display-list byte view below.

**Actual native Worker (reported).**
- With ANTIC DMA off, the view reported `null`.
- With DMA enabled, it reported DMACTL `$22` and CHBASE `$44`.
- The view is exactly 96 raw display-list bytes.
- The live cursor at `$27FF` pointed to raw `$42`. The next two raw display-list bytes were `$41` and `$40`, at `$2400` and `$2401`. The cursor address wraps within the 1 KiB ANTIC display-list address page. It does not wrap within a screen memory block.
- A memory write changed the byte from `$41` to `$55`.
- Repeated Inspect returned the same result.
- Copy isolation: a later guest write did not alter the earlier retained snapshot. QA did not write to the snapshot.

**Browser verification (reported).** Local Chrome, flat fallback in `room.html`, at desktop 1440 px and at 390 px touch emulation. Both runs used an actual compiler and runtime fixture.
- The view showed the exact wrapped raw display-list byte address.
- The changed byte was highlighted.
- When the view was unavailable, the table was hidden.
- Save then Restore rewound `$55` to `$41`. Continuing changed it again.
- No browser source edits were made after the fixture was filled, and no external requests were observed.
- The 390 px run is viewport and touch emulation, not a physical phone.

**Build (reported).** Two offline debug builds matched. No hash is recorded in this document.

**Tests (reported).** 178 focused Node checks passed. This is a focused-suite result for this slice only, not a total for any broader suite.

**Limits.**
- The view shows raw display-list bytes only. It does not decode display-list instructions, characters, glyphs or colour, and it is not a raster or video rendering.
- A vertically scrolled LMS (load memory scan) can stop with the cursor on an operand in the pinned upstream code. Raw bytes are therefore shown without decoding.
- No physical device or hardware validation is claimed.
- Nothing was pushed or deployed. No release, deploy or video is made or implied.

### 5.32 Follow-up verification: Atari 2600 debugger TIA writes disclosure

Results below were supplied by the people who ran them and are recorded as reported. This edit did not run any command and did not rerun them. The earlier statements that the Atari 2600 has no chip-register view and no TIA register visibility (§1c, gap 10 and §5.4 to §5.31) are kept as written. §5.32 supersedes them only for the TIA writes disclosure described below.

**What the disclosure shows.** The Atari 2600 debugger has a TIA writes disclosure. It lists actual CPU bus writes to TIA, as observed on the bus. It shows the newest 32 entries. Each entry has:
- the raw 13-bit bus address, including its mirror (for example `$004D`);
- the canonical TIA register that the address maps to (for example `$0D` PF0);
- the value written;
- a relative observation clock, counted since the last load or successful Restore.

**What it does not show.**
- It never reads a TIA register back.
- It does not show the pixel or scanline position of a write.
- It does not show delayed or applied TIA state. An entry records that the CPU wrote a value, not when or whether the chip acted on it.

**History and Restore.**
- A successful Restore intentionally clears the history, and recording then resumes.
- An invalid Restore preserves the existing history.

**Actual ROM and shipped core (reported).** The actual ROM was run on the shipped core. The proven bus observations were:
- `$004D` mapped to `$0D` PF0 with value `$A5`;
- then `$000D` mapped to `$0D` PF0 with value `$57`.

RIOT writes are ignored by the disclosure. The history is bounded.

**Browser verification (reported).** Chrome on localhost, with all off-origin requests blocked and none observed. Both runs used an actual imported original test ROM, and no source edits were made.
- Desktop at 1440 px, with an unbanked 4K cartridge.
- 390 px touch emulation, with an F8 cartridge.
- In both runs, Restore cleared the history and recording then resumed.

**Tests (reported).** 92 focused checks were recorded. This is a focused-suite result for this slice only, not a total for any broader suite.

**Limits.**
- The 390 px run is viewport and touch emulation, not a physical phone. No physical device claim.
- The disclosure is a log of bus writes. It is not a TIA register view, a raster or video view, or a hardware timing claim.
- No release, deployment or video is made or implied.
