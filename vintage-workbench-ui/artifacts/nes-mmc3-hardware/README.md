# MMC3 integration diagnostics

This is original integration code, not an upstream JSNES modification. No game ROM,
third-party test ROM, firmware, or acquired implementation was used. The fixtures
assemble explicit 6502 instruction bytes created for this repository. All vendored
JSNES files and license notices remain unchanged.

## Integration

Import `installMmc3` from `src/emulators/nes-mmc3.mjs` and call
`installMmc3(nes)` immediately after `nes.loadROM(program)` and before running the
CPU. It replaces `nes.mmap` and calls its `loadROM()` itself. It returns `true` for
mapper 4, `false` without changing other mappers. Repeat installation after a load
or reset that replaces the mapper. Where the host installs `installNesCiram(nes)`,
install that first. No edits to the production validator/core are in this commit.
The parent integration is responsible for admitting only the supported board sizes.

Scope: ordinary MMC3B/C TxROM register model, up to 512 KiB PRG ROM, up to 256 KiB
CHR ROM or 8 KiB banked CHR RAM, and at most 8 KiB PRG RAM. Battery persistence is
not implemented by this module; the production importer must continue to reject
battery-backed images until a persistent save workflow exists. MMC6, MMC3A,
TQROM/TLSROM, mixed CHR ROM/RAM, NES 2.0 submappers and save states are not supported.
The initial register/RAM-control values are deterministic emulator defaults, not a
claim that hardware power-on register values are defined.

## Corrected behavior and evidence

`node --test tests/test_nes_mmc3.mjs` runs nine original diagnostics:

- A real 6502 program writes bank registers and reads mapped PRG ROM, including
  PRG mode changes without a subsequent data write and unused high-bit masking.
- CPU `$2006/$2007` accesses verify buffered CHR reads, even-aligned 2 KiB banks,
  immediate inversion, and ignored writes to CHR ROM.
- Banked CHR RAM writes persist across remaps; simultaneously aliased physical
  banks reflect writes in both visible slots and their decoded pattern tiles.
- CPU instructions verify PRG RAM enabled writes, write protection, disabled
  writes, retained content, and disabled reads returning the CPU data bus.
- CPU/PPU accesses verify horizontal/vertical mirroring and four-screen override.
- CPU-programmed IRQ latch/reload state is checked against explicit clock pulses,
  including counting while disabled and MMC3B/C zero-latch behavior. A separate
  rendering-enabled ROM executes a real CPU IRQ handler, acknowledges it, and
  verifies it is not repeatedly invoked after disabling.

The test fixture deliberately runs code from the fixed final 8 KiB bank; tests
observe CPU completion markers and real emulated CPU/PPU state, not only helpers.
The IRQ-clock state-machine test supplements, rather than replaces, execution tests.

## Important accuracy limits

**This is not a cycle-accurate MMC3 IRQ implementation.** JSNES invokes mapper
`clockIrqCounter()` once per rendering-enabled scanline. Its renderer does not
expose the complete PPU bus stream needed to detect A12 rising edges qualified by
sufficient A12-low time. CPU-driven PPU traffic, pattern-table selection, 8x16
sprites, rendering toggles, extra/missing edges and split-screen IRQ position can
therefore differ from hardware. No test here establishes conformance with an
external MMC3 timing suite or broad commercial-game compatibility.

The upstream CPU has one shared pending-IRQ slot. An instance-local `cpu.emulate`
wrapper reconstructs the wired-OR level from MMC3 `irqPending`, the enabled/active
APU frame IRQ, and DMC `irqGenerated` at each instruction boundary. A held source
survives masked instructions and RTI; `$E000` clears only the mapper contribution.
Queued reset/non-normal requests retain priority. An already pending/raised NMI
suppresses normal IRQ entry while retaining the normal sources for later.

This improves **level behavior**, not cycle-specific 6502 interrupt polling. It
does not implement penultimate-cycle sampling, CLI/SEI/PLP latency, exact NMI/IRQ
races or interrupt hijacking, or DMA-cycle interrupt timing. It uses the pinned
core's APU flag semantics and assumes MMC3/frame/DMC are its normal IRQ sources;
arbitrary external manually injected normal-IRQ pulses are not retained. The
wrapper applies only while the current mapper is this integration's MMC3 and is
installed once per CPU instance. These limits must remain visible in capability
claims. Save states explicitly throw instead of serializing incomplete state.

Additional original CPU tests program real APU frame and DMC registers, wait
through more than 50,000 masked CPU cycles, then execute CLI. The IRQ handler
returns twice before clearing the source on its third entry. In APU variants it
acknowledges MMC3 on its first entry, proving the APU source still re-enters after
RTI. A separate priority regression executes real reset/NMI/CLI instructions;
its pending-NMI edge is injected explicitly to isolate priority rather than claim
a PPU-generated NMI timing test.

Existing upstream Mapper4 was inspected for integration behavior. Its source
already references https://www.nesdev.org/wiki/MMC3; this patch does not embed
third-party source material. Register tests cover defects found by local source
inspection: delayed mode remaps, odd 2 KiB CHR banks, missing RAM control, mirrored
four-screen RAM, reversed IRQ latch/reload register behavior, and disabled-counter
handling.
