# C64 native media, input and sound follow-up

> Superseded for native loading, local firmware and states by [C64-MACHINE-WORKFLOW.md](C64-MACHINE-WORKFLOW.md). This file retains evidence for the earlier checkpoint.

Isolated follow-up to `0ed983d`, retaining the existing seven-machine workbench.
This improves the current chips integration; it does not complete C64 emulation
or replace it with VICE. No browser launch, deployment or ROM acquisition occurred.

## Implemented

- Native PRG import now accepts one correctly linked tokenized BASIC SYS line,
  decimal entry addresses and optional surrounding spaces. The payload still
  loads at $0801 and ends below $A000. The entry must lie after the BASIC marker
  inside supplied machine code. Invalid links, extra commands, expressions and
  out-of-payload entries fail before replacing a selected native file.
- Compiler output keeps the exact original `10 SYS2061` prefix and strict map
  checks. Broader imports do not weaken the generated-program contract.
- C64 options expose replacement-firmware boot without compiling or replacing
  source, a keyboard mode, and joystick ports 1/2. Changing mode or port releases
  all held input. Physical keyboard aliases keep their matrix meaning.
- Genuine SID PCM is copied from the unmodified upstream m6581 core. The Worker
  returns bounded 44.1 kHz mono samples with frames. An explicit Unmute creates
  the Web Audio sink; pause/mute clears queued buffers and stop closes it. Late
  audio-resume completions cannot undo a newer mute, stop or restart.
- Native source, source saves and original imported/compiled exports remain
  separate. Firmware boot preserves dirty source and the previous native export.
  This change adds no persistent machine storage, autosave or upload.

## Provenance

The original wrapper is rebuilt with direct LLVM clang from the previously
installed official Emscripten SDK 4.0.10. This is a freestanding 87,426-byte WASM
with fixed 4 MiB memory and zero host imports, not an Emscripten JS runtime.
Two consecutive builds were byte-identical:

`9a4cfcb6dcb377001eb235cd4d5750d6336f210276ec76cf3a0c365768c9363a`

All pinned chips headers and MEGA65 Open ROMs firmware/source bytes are unchanged.
No proprietary Commodore firmware, commercial software or new dependency was
acquired. Wrapper, build-script, compiler, WASM and source-copy hashes are recorded
in `src/vendor/chips/provenance.json` and the C64 build receipt. The same-origin
licence/source index and native build-input copies were regenerated and checked.

## Offline evidence

Exact commands and logs are in `artifacts/c64-capabilities/`:

- **47 focused checks:** compiler/adapter/core/audio tests, including actual
  replacement RUN/SYS entry at $0900, $1234 and $9FF0; READY followed by firmware
  keyboard handling; real 6510 reads of both CIA joystick ports and matrix mode
  changes; malformed PRG validation and bounded mutation probes.
- **SID proof:** real original machine code writes the voice registers. Three
  frames yield 2688 deterministic samples; 50 PAL frames yield 44032 samples.
  Volume zero is silent. Production Worker transfer, queue cleanup, invalid PCM
  rejection and unmute races are tested. `sid-pcm.json` records the exact hash.
- **144 room cases:** includes firmware boot preserving dirty source and original
  exports, option locking during startup, mode/port release, mute UI, hidden-tab
  pause and cancelled machine switches. These use deterministic DOM doubles.
- **531/531 tests across 67 offline Node entrypoints:** all existing seven-system
  tests plus the new C64 files. Zero failures or skips. Browser-only entrypoints
  are intentionally excluded; the prior environment restriction is not bypassed.
- Firmware release bytes, licences and character-font source remain identical;
  9 licence-package tests verify 387 same-origin links; 3 route checks, 5 Atari
  source-package checks, 56 DOS dependency hashes and the v86 patch check pass.

Independent review found no runtime, security or data-loss blocker. Its test-only
finding was fixed: mutation-test bounds assertions no longer sit inside a catch
that could swallow their failures. The room helper now waits for a newly running
adapter instead of assuming asynchronous hashing finishes within a few milliseconds.
Generated historical test artifacts were preserved under `regenerated/` and the
prior files restored, avoiding unrelated timing-evidence churn.

## Remaining limits and next steps

- Open ROMs is incomplete. Booting its prompt is not full Commodore BASIC or
  original-ROM software compatibility. Native SYS acceptance is not a guarantee
  that all firmware calls or raster tricks work.
- No D64/T64/TAP/CRT, true drives, loading chains, persistent disk writes, arbitrary
  load addresses, NTSC selection or whole-machine save states are exposed.
- Upstream VIC timing and CIA TOD/serial gaps remain. SID analog/filter accuracy
  and broad diagnostic/game coverage are not qualified.
- Real browser Worker/CSP/Canvas/WebGL, audio devices, mobile input, accessibility
  and long sessions remain unverified. Node PCM is not speaker-output evidence.
- A mature drive-capable core requires a separately pinned lawful source/build
  and firmware plan. Source/project data must remain separate from future media
  persistence, with explicit export/recovery and loss protection.

Nothing was deployed or publicly published. The previously denied C64 deployment
upload was not retried. Authorized private GitHub source backup is a separate step.
