# ZX Spectrum 48K: snapshots, local firmware and homebrew

This is an expanded 48K development lane, not a complete/cycle-accurate Spectrum
or a claim of general commercial-game compatibility.
Select **ZX Spectrum 48K** in the room, load the example, build, use the arrows
and Space, edit the source, rebuild, and export a native **.SNA** snapshot.
The CPU executes assembled Z80 instructions. Pixel changes come from writes
to Spectrum video RAM, not a simulated game renderer or a source-text demo.
All computation stays in local module Workers. The server is static-only.

## Scope and firmware decision

The pinned MIT Z80 interpreter is Molly Howell's core as maintained in
Daniel Crespo's MinZX, commit `5edf58059082a638c2250a5cc15782522e29430f`.
Both MIT notices, the exact original CPU source, derived ES module,
reproducible adaptation and hashes are in `src/vendor/minzx/`.
We do **not** copy MinZX's zx48.rom: an emulator code licence does not itself
license a bundled commercial ROM. No firmware is required for this direct
RAM-entry homebrew lane. Without optional firmware, reads/calls into
$0000–$3FFF fail with an explicit missing-ROM error. Under **Spectrum 48K options**, choose a 16,384-byte firmware
image you are entitled to use, then **Boot firmware** or run a snapshot. Firmware
maps read-only at $0000–$3FFF, stays in this tab and is never uploaded, included in
source projects, or included in native exports. **Forget firmware** clears it
while stopped. No original Sinclair ROM, copied font, or game is supplied.
Synthetic original firmware tests establish mapping/boot behavior, not Sinclair
BASIC or real-game compatibility. Firmware selection is not a redistribution grant.

Machine behavior: 48 KiB RAM; 69888 T-states at 3.5 MHz (50.08 Hz); actual
Z80 instruction execution; Spectrum interleaved 256×192 bitmap, 32×24 ink/paper
attribute map, BRIGHT and FLASH; 32/24-pixel border (320×240 total); ULA port $FE;
active-low 8×5 keyboard matrix; Kempston joystick at low port $1F. Arrows are
Kempston directions and Space is fire as well as the Spectrum Space key.
Left Shift is Caps Shift; right Shift is Symbol Shift. The maskable interrupt
line is held for the first 32 T-states of each frame;
IM1 requires firmware, while IM2 can use a RAM handler. Corrected and tested CPU
behavior includes immediate DI, EI's one-instruction inhibition and IFF2 behavior,
HALT's four-T-state refresh cycles, ignored prefixes within an instruction,
undefined ED timing, RETI, indexed CB timing, 16-bit ADC/SBC carry/overflow and
IX/IY addition wrapping, register/indexed BIT X/Y and block-I/O address ordering.
These regressions are not exhaustive Z80 qualification; WZ-dependent BIT (HL)
and undocumented block-I/O flag fidelity remain unqualified. The unchanged
upstream source plus explicit reviewed fixes reproduce the production module.

**Unmute beeper** enables local Web Audio only after your click. PCM is generated
at 44.1 kHz from real ULA speaker/MIC writes and a bounded playback queue is cleared
on pause, mute and stop. Instruction-boundary audio is approximate, not analog or
cycle-exact. Sound is muted at each start; audio-device access failure leaves the
CPU running. Audio buffers and lifecycle are tested under Node, but actual
browser audio playback is not acceptance-tested.

Screen rendering still uses frame-end RAM/border, not a raster history. ULA
contention, floating bus, mid-line border effects, tape, 128K/Next paging, AY and
other peripherals remain unsupported. Physical Spectrum hardware is untested.

## Honest, bounded assembler contract

The compiler is an original strict two-pass **Z80 subset assembler**, not
sjasmplus, Pasmo, z80asm, a complete assembler, or Kiro. Unsupported source
fails with a line-numbered diagnostic. No eval, macros, file includes,
external tools or canned output. Source is ASCII, at most 32 KiB.

- Case-insensitive. `;` starts a comment. One instruction per line.
- Labels use `name:`; forward branch/data-label references work.
- Integers: decimal, `$ABCD`, `0xABCD`, `%1010`. Expressions support only `+`
  and `-` on integers or labels. No multiplication, parentheses or strings.
- `NAME EQU numeric_expression` defines a constant. Symbolic EQU is rejected.
- Optional single `ORG address` must precede labels/emitted bytes. Default
  $8000; permitted $6000–$FEFF. Output must end below $FF00, reserving stack.
- `DB` emits comma-separated bytes, `DW` little-endian words. `DS count,fill`
  reserves a decimal literal count (1–32768), optional byte fill, default zero.
- LD: 8-bit B/C/D/E/H/L/A/(HL) register/immediate transfers; BC/DE/HL/SP
  immediate loads; A through (BC)/(DE); A or HL to/from absolute addresses.
- INC/DEC on those 8-bit registers/(HL) or BC/DE/HL/SP; ADD HL,rr;
  ADD/ADC/SUB/SBC/AND/XOR/OR/CP on A with 8-bit register/(HL)/immediate.
- JP/CALL (unconditional or NZ/Z/NC/C/PO/PE/P/M); JP (HL); JR unconditional
  or NZ/Z/NC/C; DJNZ; RET (unconditional or the eight conditions).
- PUSH/POP BC/DE/HL/AF; IN A,(n), OUT (n),A; IN r,(C), OUT (C),r;
  EX DE,HL; BIT/RES/SET on 8-bit registers/(HL); RLC/RRC/RL/RR/SLA/SRA/SRL.
- No-operand NOP, HALT, DI, EI, EXX, RLCA, RRCA, RLA, RRA, DAA, CPL, SCF,
  CCF, NEG, RETN, RETI, LDI, LDIR, LDD, LDDR, CPI, CPIR.
- IX/IY, additional ED instructions, RST, IM, alternative register LD/EX forms,
  strings, macros and include files are not assembler syntax in this version.
  Native CPU execution is broader than this authoring subset.

The exported file is a standard uncompressed 48K SNA: 27-byte CPU header plus
49152 bytes RAM, with the initial PC stored on the stack at $FFFE. It is not a
custom file disguised as a SNA. Built code starts at ORG, interrupts disabled;
programs should initialize SP (the example uses $FF00). Export is the original
compiled/imported snapshot, **not** a current running-memory save. Import
requires exactly 49179 bytes and valid header/stack; a ROM entry point requires
selected firmware. Import does not prove arbitrary snapshots are ROM-independent; missing-ROM access stops
execution. No TAP/TZX or 128K SNA support.

Native import additionally accepts **plain 48K .Z80 v1/v2/v3** snapshots:
uncompressed and bounded ED-ED run-length compression, alternate registers,
independent IFF1/IFF2, R's high bit, 48K page numbers 4/5/8, and v3 frame phase.
The import limit is 200,000 bytes; decompression always produces exactly 48 KiB.
Malformed/truncated/duplicate/missing pages, expansion overruns, low-memory
RAM mappings in v3, SamRam, Interface 1/MGT, AY, 16K variants, and 128K/other models are rejected. Z80 imports
preserve the real format and filename on export, with no stack conversion or
mutation. Export still returns the original imported file, not live RAM.

## Verification

From `vintage-workbench-ui`:

```
node --test tests/test_spectrum.mjs tests/test_browser_spectrum.mjs tests/test_spectrum_workers.mjs tests/test_spectrum_hardware.mjs tests/test_spectrum_audio.mjs
node tests/test_machine_catalog.cjs
node tests/test_project_state.cjs
node tests/test_room_controller.cjs
node tests/test_room_scene.cjs
node tests/test_room_ui.cjs
```

The focused tests verify known opcode bytes, source errors/bounds, genuine CPU
RAM/port writes, bitmap layout, attributes, keyboard/Kempston bits, changed
source/output/pixels, production Workers, input movement, export/reimport,
cancellation, repeated starts, pause/release, watchdogs and resource cleanup.
Room tests include Spectrum source persistence, import rejection, source/native
separation, dirty-switch cancellation, build abort and distinct screen geometry.
The DOM/renderer tests use doubles. They do not establish browser acceptance.

`artifacts/browser-spectrum/lights-*.png` are exact RGBA captures of the real
CPU/ULA core under Node, not browser screenshots. `worker-results.json` records
source, binary and framebuffer hashes. The packaged `test_spectrum_browser.cjs`
is a proposed real-Chromium acceptance test. On this executor Chromium failed
at startup (`socket() failed: Operation not permitted`), before any UI check
ran. Browser/WebGL/mobile acceptance remains **unverified**. Do not describe
its script assertions as passed or these core captures as browser screenshots.

This checkpoint is private and un-deployed. Kiro login remains blocked and was
not bypassed or used. Public redistribution still requires a complete combined
licence review of all workbench components; this lane does not relicense them.

## Room browser verification (27 November 2026)

The earlier executor startup failure above remains part of the original
checkpoint. The maintained opt-in test now follows the current Room menu,
machine transport and editor panels. It launches sandboxed headless Chrome
against the actual static app, with the local origin as the only allowed
request destination. From the repository root, set CHROME_FOR_TESTING to your
installed Chrome or Chromium executable and run:

~~~sh
node vintage-workbench-ui/tests/test_spectrum_browser.cjs
~~~

Set PLAYWRIGHT_MODULE if Playwright Core is installed outside the checkout.
Python is needed for the local server. Screenshots, the exported snapshot and
a JSON report go to the printed temporary directory by default. Set
ATTIC_QA_OUTPUT to put them in its spectrum subdirectory. The report covers
desktop and 390 × 844 portrait viewport emulation with reduced motion. It is
not physical phone, hardware, audio or broader release-gate evidence.

## Core and firmware research (6 November 2026)

[JSSpeccy 3](https://github.com/gasman/jsspeccy3) is the strongest browser-native
candidate reviewed: its GPL-3.0 AssemblyScript/WASM worker covers 48K/128K/Pentagon,
cycle-accurate scanline effects, beeper/AY and several snapshot/tape formats.
It was researched, **not integrated or downloaded** here. A follow-up should pin
its source/build, inventory separately licensed firmware, satisfy applicable
combined-distribution obligations, and run a lawful diagnostic/software corpus.
GPL itself is not a reason to reject it; silently treating its ROM bundle as
licensed by the emulator's GPL would be a mistake.

The present changes improve the existing MIT lane independently. Format/timing
references consulted:
- https://worldofspectrum.net/faq/reference/z80format.htm
- https://worldofspectrum.net/faq/reference/48kreference.htm
- https://www.zilog.com/docs/z80/um0080.pdf

The Spectaculator legal page describes Amstrad's retained ROM copyright and its
own distribution context, not a license granted to this workbench:
https://www.spectaculator.com/docs/spectaculator/9.0/getting_started/legal.html
No third-party firmware was acquired as part of this work.
