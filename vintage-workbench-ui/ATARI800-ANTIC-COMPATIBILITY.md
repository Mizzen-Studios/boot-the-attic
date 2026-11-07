# Atari 800 ANTIC expansion and complete-machine path

6 November 2026. Isolated from `46e6f17` on `feat/atari800-hardware`.
This is an implemented hardware advance, **not completion of the full-emulator
request**. Seven targets, project files, local saves, reviewed Kiro proposals,
input release and native import/export remain intact. No deployment, spending,
proprietary ROM acquisition or browser restriction workaround was performed.

## Implemented

- Six character modes (2–7) and all eight bitmap modes (8–F), with normal and
  narrow playfields. Each mode has its own byte count, pixel geometry and height.
- Original RAM-font rendering, aligned CHBASE, CHACTL inversion/blanking/reflection,
  mode-3 descenders, mode-4/5 alternative fourth pixel colour, and mode-6/7
  per-character colours. The sample font is original geometric data, not firmware.
- Screen bytes are cached for the complete mode line, while character glyph rows
  are fetched each scanline. CPU screen writes no longer change repeated rows.
- A live display-list pointer; JMP consumes a blank scanline and JVB preserves
  its target across frames. CPU DLIST writes redirect the next instruction.
- Existing 1 KiB display-list and 4 KiB screen-memory wraps, E/F behaviour,
  actual 6502 execution and active-low joystick/fire/Start are retained.

The new `antic-field-guide.asm` source compiles to an ordinary native XEX and
mixes every mode using a RAM font. Production compiler/runtime Workers execute
it, source edits change real pixels, and exact native reimport reproduces output.
This is additional material, not a replacement for the saved source or sample.

Hardware semantics were checked against Avery Lee's [Altirra Hardware Reference
Manual](https://www.virtualdub.org/downloads/Altirra%20Hardware%20Reference%20Manual.pdf),
sections 4.3–4.6, and the [ANTIC instruction table](https://user.xmission.com/~trevin/atari/antic_insns.html)
and [register reference](https://user.xmission.com/~trevin/atari/antic_regs.html).
The implementation is original project code; no emulator source was copied.

## Honest remaining boundary

- No OS/BASIC mapping or services, POKEY keyboard/timers/audio/serial, complete
  PIA, SIO, disks/tapes, cartridges or expanded RAM.
- No player/missile graphics/collisions, GTIA special modes, DLI/VBI/IRQ integration,
  horizontal/vertical scrolling, wide playfield, suspended display-list DMA, or
  DMACTL width changes during an active mode line. These remain rejected.
  Select width before display, during blank instructions or in Vblank.
- Wide mode is deliberately rejected rather than pretending that 48 bytes of
  pixels alone model overscan, truncated DMA and bus-derived right-edge pixels.
- CPU/video scheduling, refresh/DMA stealing and WSYNC are still approximate.
  Fetches and register effects are scanline-level. Mid-scanline changes, abnormal
  DMA are not accurately reproduced. The unsupported display-list-DMA/width
  transitions above fail explicitly instead of silently blanking/stalling video.
- The XEX loader still accepts exactly one payload at $2000–$BFFF plus RUNAD.
  It does not implement ordinary multi-segment/INITAD loader semantics.
- There is no bundled OS font; character programs must supply their own RAM font.
  Input is joystick/fire/Start, not a working Atari keyboard. Native export is the
  original file, not live RAM or a machine-state save.
- NTSC colours remain an analytical approximation. No ordinary game compatibility,
  real browser/WebGL/mobile acceptance or physical Atari testing is claimed.

## Mature-core decision

The primary candidate is [Atari800](https://github.com/atari800/atari800).
Its own [README](https://github.com/atari800/atari800/blob/master/DOC/README)
documents cycle-exact ANTIC/GTIA and broad Atari models/media. Its licence is
GPL-2.0-or-later, not MIT; the project would need to retain notices and provide
corresponding source/build material and review the distribution arrangement.
A worker boundary alone is not treated as clearing combined licensing.

The project's [400/800 Altirra replacement OS](https://raw.githubusercontent.com/atari800/atari800/master/src/roms/altirraos_800.c)
uses a separate permission to redistribute modified/unmodified files with notices.
That is a viable non-proprietary firmware path, not permission to distribute
Atari's original ROM. An exact selected release and its complete firmware/source
inventory must still be pinned and audited; these moving links are research,
not a vendored dependency or verified build. Nothing from them is bundled here.

Recommended next implementation is a pinned, reproducible Atari800 WASM worker
with lawful replacement firmware, real keyboard/POKEY audio, loader/media APIs
and a corpus of distributable diagnostic programs. Compare pixels/registers/audio
against its reference build, then test offline worker/CSP/lifecycle behavior and
real browsers before exposing broader compatibility. This is materially more
credible than continuing to label incremental glue as a complete Atari machine.

## Verification

- `tests/test_atari800_antic.mjs`: 27 new hardware tests, including explicit
  mode geometry, bit/pair colour vectors, row strides, descenders and character
  controls, cache-vs-live-RAM writes, DLIST/JMP/JVB, address wraps and rejections.
  Independent review reproduced two DMACTL mismatches; both now have actual-CPU
  negative regressions and explicit unsupported errors.
- Existing hardware, compiler, production Worker and adapter lifecycle tests.
- Kiro/room labels and constraints match actual modes; unsupported features stay
  explicit. All seven target and local source/project/native workflows remain.
- `artifacts/atari800-antic/` holds exact source/binary/frame hashes, an XEX,
  valid PNG captures and test logs. Captures are Node-generated framebuffers,
  **not browser screenshots**.
- The worker PNG writer's pre-existing CRC polynomial typo was fixed. The three
  older Beacon capture PNGs were regenerated without changing their pixels.
  Each PNG chunk is checked independently with Node's zlib CRC-32 implementation.

Reproduction commands and final counts are in `artifacts/atari800-antic/README.md`.
