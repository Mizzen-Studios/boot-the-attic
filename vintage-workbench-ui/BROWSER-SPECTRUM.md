# ZX Spectrum 48K: ROM-free machine-code homebrew

This is a focused real development lane, not general Spectrum compatibility.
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
RAM-entry homebrew lane. Reads/calls into $0000–$3FFF fail with an explicit
missing-ROM error, rather than pretending a ROM is present.

Machine behavior: 48 KiB RAM; 69888 T-states per nominal 50 Hz frame; actual
Z80 instruction execution; Spectrum interleaved 256×192 bitmap, 32×24 ink/paper
attribute map, BRIGHT and FLASH; 32/24-pixel border (320×240 total); ULA port $FE;
active-low 8×5 keyboard matrix; Kempston joystick at low port $1F. Arrows are
Kempston directions and Space is fire as well as the Spectrum Space key.
Left Shift is Caps Shift; right Shift is Symbol Shift. 50 Hz interrupts are
pulsed at frame boundaries. A ROM-dependent IM1 handler will fail if enabled.
This is frame-granular, not cycle-accurate contention or mid-line border timing.
No audio, ROM BASIC, tape, 128K/Next paging, floating bus or commercial-game
compatibility is claimed. Physical Spectrum hardware is untested.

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
requires exactly 49179 bytes, valid header/stack and a RAM entry point. It does
not prove arbitrary snapshots are ROM-independent; missing-ROM access stops
execution. No TAP/TZX/Z80 or 128K SNA support.

## Verification

From `vintage-workbench-ui`:

```
node --test tests/test_spectrum.mjs tests/test_browser_spectrum.mjs tests/test_spectrum_workers.mjs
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
