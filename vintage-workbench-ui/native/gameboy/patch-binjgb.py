"""Apply Boot the Attic debug hooks to the exact pinned binjgb emulator.c."""
from pathlib import Path
import sys

src=Path(sys.argv[1])
text=src.read_text()
def replace(old,new):
    global text
    if text.count(old)!=1:
        raise RuntimeError('Unexpected binjgb revision at '+old[:60])
    text=text.replace(old,new)

signature='static void execute_instruction(Emulator* e) {'
replace(signature,'''/* Boot the Attic sidecar; ABI belongs to one WebAssembly instance.
 * No changes to the original binary, machine memory or any guest code. */
static u16 attic_points[32];
static u32 attic_count, attic_retired;
static Bool attic_skip;
u32 attic_debug_abi(void) { return 1; }
/* Snapshot VRAM bank zero at a paused boundary without advancing the PPU or
 * applying CPU-access restrictions in mode 3. The host copies, never writes. */
const u8* attic_debug_vram(Emulator* e) { return VRAM.data; }
u16* attic_debug_points(void) { return attic_points; }
u32 attic_debug_count(u32 count) {
  if (count > 32) return 0;
  attic_count = count;
  return 1;
}
u32 attic_debug_retired(void) { return attic_retired; }
void attic_debug_skip(void) { attic_skip = TRUE; }
u32 attic_debug_waiting(Emulator* e) {
  return HDMA.state != DMA_INACTIVE || INTR.state == CPU_STATE_HALT ||
    INTR.state == CPU_STATE_HALT_DI || INTR.state == CPU_STATE_STOP;
}
static Bool attic_debug_break(Emulator* e) {
  if (attic_skip) { attic_skip = FALSE; return FALSE; }
  for (u32 i = 0; i < attic_count; ++i) {
    if (attic_points[i] == REG.PC) {
      e->state.event |= EMULATOR_EVENT_BREAKPOINT;
      return TRUE;
    }
  }
  return FALSE;
}

''' + signature)
replace('''  if (LIKELY(INTR.state == CPU_STATE_NORMAL)) {
    should_dispatch = INTR.ime && (INTR.new_if & INTR.ie) != 0;
    opcode = read_u8_tick(e, REG.PC);''','''  if (LIKELY(INTR.state == CPU_STATE_NORMAL)) {
    should_dispatch = INTR.ime && (INTR.new_if & INTR.ie) != 0;
    if (!should_dispatch && attic_debug_break(e)) return;
    opcode = read_u8_tick(e, REG.PC);''')
replace('''      case CPU_STATE_ENABLE_IME:
        should_dispatch = INTR.ime && (INTR.new_if & INTR.ie) != 0;
        INTR.ime = TRUE;''','''      case CPU_STATE_ENABLE_IME:
        should_dispatch = INTR.ime && (INTR.new_if & INTR.ie) != 0;
        if (!should_dispatch && attic_debug_break(e)) return;
        INTR.ime = TRUE;''')
replace('''  REG.PC = new_pc;
}

#ifdef RGBDS_LIVE
static inline''','''  REG.PC = new_pc;
  if (!(e->state.event & EMULATOR_EVENT_INVALID_OPCODE)) ++attic_retired;
}

#ifdef RGBDS_LIVE
static inline''')
src.write_text(text)
