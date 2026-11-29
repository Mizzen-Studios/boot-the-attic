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
u32 attic_debug_abi(void) { return 2; }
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
checkpoint=r'''
/* ---- Boot the Attic debugger checkpoint ABI v2 ----
 * One WebAssembly instance, 32 KiB ROM-only cart, no SGB. The host owns the
 * buffer; these functions never allocate and never serialize pointers, the
 * breakpoint table (attic_points/attic_count) or host callbacks. Layout, all
 * native little-endian: u32 header[17], EmulatorState, FrameBuffer,
 * color_to_rgba[3], pal[3], audio buffer bytes. Both calls return 1 on
 * success and 0 on refusal; a refused read changes nothing. */
#define ATTIC_CK_MAGIC 0x4b435441u
#define ATTIC_CK_ABI 2u
#define ATTIC_CK_WORDS 17u
#define ATTIC_CK_ROM_SIZE 32768u
#define ATTIC_CK_PAL_COUNT 3u
#define ATTIC_CK_MAX_AUDIO_FRAMES (1u << 20)

static EmulatorState attic_stage;

static u32 attic_ck_rom_hash(const u8* d) {
  u32 h = 2166136261u;
  for (u32 i = 0; i < ATTIC_CK_ROM_SIZE; ++i) { h ^= d[i]; h *= 16777619u; }
  return h;
}

static Bool attic_ck_instance_ok(Emulator* e) {
  if (!e || !e->file_data.data || e->file_data.size != ATTIC_CK_ROM_SIZE)
    return FALSE;
  if (e->cart_info_count != 1 || e->state.cart_info_index != 0 ||
      e->cart_info != &e->cart_infos[0] ||
      e->cart_info->data != e->file_data.data ||
      e->cart_info->rom_size != ROM_SIZE_32K)
    return FALSE;
  const CartTypeInfo* t = &s_cart_type_info[e->cart_info->cart_type];
  if (t->mbc_type != MBC_TYPE_NO_MBC ||
      t->ext_ram_type != EXT_RAM_TYPE_NO_RAM)
    return FALSE;
  if (IS_SGB || EXT_RAM.size != 0) return FALSE;
  return TRUE;
}

/* Returns the audio buffer byte length, or 0 if allocator/cursor are bad. */
static u32 attic_ck_audio_bytes(Emulator* e) {
  AudioBuffer* a = &e->audio_buffer;
  if (!a->data || a->end <= a->data || a->position < a->data ||
      a->position > a->end)
    return 0;
  if (a->frequency == 0 || a->frames == 0 ||
      a->frames > ATTIC_CK_MAX_AUDIO_FRAMES)
    return 0;
  size_t n = (size_t)(a->end - a->data);
  if (n != ((size_t)a->frames + AUDIO_BUFFER_EXTRA_FRAMES) * SOUND_OUTPUT_COUNT)
    return 0;
  if (((size_t)(a->position - a->data) % SOUND_OUTPUT_COUNT) != 0) return 0;
  if (a->freq_counter >= APU_TICKS_PER_SECOND) return 0;
  return (u32)n;
}

static Bool attic_ck_overlap(uintptr_t a, uintptr_t b, const void* p,
                             size_t n) {
  uintptr_t c = (uintptr_t)p, d = c + n;
  return a < d && c < b;
}

static Bool attic_ck_range(Emulator* e, const void* p, u32 size) {
  uintptr_t a = (uintptr_t)p, b = a + size;
  if (!p || size == 0 || b < a) return FALSE;
#ifdef __wasm__
  if ((u64)b > ((u64)__builtin_wasm_memory_size(0) << 16)) return FALSE;
#endif
  if (attic_ck_overlap(a, b, e, sizeof(Emulator)) ||
      attic_ck_overlap(a, b, e->audio_buffer.data,
                       (size_t)(e->audio_buffer.end - e->audio_buffer.data)) ||
      attic_ck_overlap(a, b, e->file_data.data, e->file_data.size) ||
      attic_ck_overlap(a, b, &attic_stage, sizeof(attic_stage)) ||
      attic_ck_overlap(a, b, attic_points, sizeof(attic_points)))
    return FALSE;
  return TRUE;
}

/* Reject values that would index outside fixed arrays during emulation. */
static Bool attic_ck_state_ok(Emulator* e, const EmulatorState* s) {
  if (s->cart_info_index != 0 || (s->is_cgb != 0) != (IS_CGB != 0) ||
      s->is_sgb != 0 || s->ext_ram.size != 0)
    return FALSE;
  if (s->memory_map_state.rom_base[0] != 0 ||
      s->memory_map_state.rom_base[1] != (1u << ROM_BANK_SHIFT) ||
      s->memory_map_state.ext_ram_base != 0)
    return FALSE;
  if ((u32)s->interrupt.state > CPU_STATE_HALT_DI) return FALSE;
  if ((u32)s->timer.clock_select > 3 ||
      (u32)s->timer.tima_state > TIMA_STATE_RESET)
    return FALSE;
  if ((u32)s->joyp.joypad_select > 3) return FALSE;
  if ((u32)s->serial.clock > 1 || s->serial.transferred_bits >= 8 ||
      s->serial.tick_count >= SERIAL_TICKS)
    return FALSE;
  if ((u32)s->dma.state > DMA_ACTIVE || s->dma.tick_count >= DMA_TICKS)
    return FALSE;
  if ((u32)s->hdma.state > DMA_ACTIVE || (u32)s->hdma.mode > 1 ||
      s->hdma.block_bytes >= 16)
    return FALSE;
  if ((u32)s->cpu_speed.speed > 1 ||
      s->cpu_tick != (s->cpu_speed.speed ? CPU_2X_TICK : CPU_TICK))
    return FALSE;
  if (s->vram.bank > 1 || (s->vram.offset != 0 && s->vram.offset != 0x2000))
    return FALSE;
  if (s->wram.bank > 7 || s->wram.offset < 0x1000 || s->wram.offset > 0x7000 ||
      (s->wram.offset & 0xfff) != 0)
    return FALSE;
  const Apu* apu = &s->apu;
  if (apu->frame >= FRAME_SEQUENCER_COUNT || (u32)apu->wave.volume > 3 ||
      apu->wave.position >= WAVE_SAMPLE_COUNT ||
      apu->noise.divisor >= NOISE_DIVISOR_COUNT ||
      apu->noise.clock_shift > 15 || (u32)apu->noise.lfsr_width > 1)
    return FALSE;
  for (u32 i = 0; i < APU_CHANNEL_COUNT; ++i) {
    const SquareWave* w = &apu->channel[i].square_wave;
    if ((u32)w->duty >= WAVE_DUTY_COUNT || w->position >= DUTY_CYCLE_COUNT ||
        (u32)apu->channel[i].envelope.direction > 1)
      return FALSE;
  }
  if ((u32)apu->sweep.direction > 1) return FALSE;
  const Ppu* p = &s->ppu;
  if ((u32)p->state >= PPU_STATE_COUNT || (u32)p->stat.mode >= PPU_MODE_COUNT ||
      (u32)p->stat.trigger_mode >= PPU_MODE_COUNT ||
      p->line_obj_count > OBJ_PER_LINE_COUNT ||
      p->line_y >= SCREEN_HEIGHT_WITH_VBLANK ||
      (p->stat.mode == PPU_MODE_MODE3 && p->line_y >= SCREEN_HEIGHT) ||
      p->bgcp.index >= 64 || p->obcp.index >= 64)
    return FALSE;
  if ((u32)p->lcdc.window_tile_map_select > 1 ||
      (u32)p->lcdc.bg_tile_data_select > 1 ||
      (u32)p->lcdc.bg_tile_map_select > 1 || (u32)p->lcdc.obj_size > 1)
    return FALSE;
  for (u32 i = 0; i < PALETTE_TYPE_COUNT; ++i)
    for (u32 j = 0; j < PALETTE_COLOR_COUNT; ++j)
      if ((u32)p->pal[i].color[j] >= PALETTE_COLOR_COUNT) return FALSE;
  for (u32 i = 0; i < OBJ_PER_LINE_COUNT; ++i)
    if (p->line_obj[i].palette > 1) return FALSE;
  for (u32 i = 0; i < OBJ_COUNT; ++i)
    if (s->oam[i].palette > 1) return FALSE;
  return TRUE;
}

#define ATTIC_CK_FIXED_BYTES                                         \
  (ATTIC_CK_WORDS * 4u + (u32)sizeof(EmulatorState) +                \
   (u32)sizeof(FrameBuffer) +                                        \
   2u * ATTIC_CK_PAL_COUNT * (u32)sizeof(PaletteRGBA))

/* Exact byte length for write/read, or 0 when this instance is unsupported. */
u32 attic_debug_checkpoint_size(Emulator* e) {
  if (!attic_ck_instance_ok(e)) return 0;
  u32 audio = attic_ck_audio_bytes(e);
  return audio ? ATTIC_CK_FIXED_BYTES + audio : 0;
}

u32 attic_debug_checkpoint_write(Emulator* e, u8* ptr, u32 size) {
  u32 expect = attic_debug_checkpoint_size(e);
  if (!expect || size != expect || !attic_ck_range(e, ptr, size)) return 0;
  AudioBuffer* a = &e->audio_buffer;
  u32 audio = (u32)(a->end - a->data);
  u32 h[ATTIC_CK_WORDS];
  h[0] = ATTIC_CK_MAGIC;
  h[1] = ATTIC_CK_ABI;
  h[2] = size;
  h[3] = (u32)sizeof(EmulatorState);
  h[4] = (u32)sizeof(FrameBuffer);
  h[5] = ATTIC_CK_ROM_SIZE;
  h[6] = attic_ck_rom_hash(e->file_data.data);
  h[7] = a->frequency;
  h[8] = a->frames;
  h[9] = audio;
  h[10] = (u32)(a->position - a->data);
  h[11] = a->freq_counter;
  h[12] = a->divisor;
  h[13] = attic_retired;
  h[14] = attic_skip ? 1u : 0u;
  h[15] = ATTIC_CK_PAL_COUNT;
  h[16] = 0;
  u8* c = ptr;
  memcpy(c, h, sizeof(h)); c += sizeof(h);
  memcpy(c, &e->state, sizeof(EmulatorState)); c += sizeof(EmulatorState);
  memcpy(c, e->frame_buffer, sizeof(FrameBuffer)); c += sizeof(FrameBuffer);
  memcpy(c, e->color_to_rgba, sizeof(e->color_to_rgba));
  c += sizeof(e->color_to_rgba);
  memcpy(c, e->pal, sizeof(e->pal)); c += sizeof(e->pal);
  memcpy(c, a->data, audio); c += audio;
  return (u32)(c - ptr) == size ? 1 : 0;
}

u32 attic_debug_checkpoint_read(Emulator* e, const u8* ptr, u32 size) {
  u32 expect = attic_debug_checkpoint_size(e);
  if (!expect || size != expect || !attic_ck_range(e, ptr, size)) return 0;
  AudioBuffer* a = &e->audio_buffer;
  u32 audio = (u32)(a->end - a->data);
  u32 h[ATTIC_CK_WORDS];
  memcpy(h, ptr, sizeof(h));
  if (h[0] != ATTIC_CK_MAGIC || h[1] != ATTIC_CK_ABI || h[2] != size ||
      h[3] != sizeof(EmulatorState) || h[4] != sizeof(FrameBuffer) ||
      h[5] != ATTIC_CK_ROM_SIZE || h[6] != attic_ck_rom_hash(e->file_data.data) ||
      h[7] != a->frequency || h[8] != a->frames || h[9] != audio ||
      h[10] > audio || (h[10] % SOUND_OUTPUT_COUNT) != 0 ||
      h[11] >= APU_TICKS_PER_SECOND || h[14] > 1 ||
      h[15] != ATTIC_CK_PAL_COUNT || h[16] != 0)
    return 0;
  const u8* c = ptr + sizeof(h);
  memcpy(&attic_stage, c, sizeof(EmulatorState));
  if (!attic_ck_state_ok(e, &attic_stage)) return 0;
  /* Commit: every check has passed. */
  memcpy(&e->state, &attic_stage, sizeof(EmulatorState));
  c += sizeof(EmulatorState);
  memcpy(e->frame_buffer, c, sizeof(FrameBuffer)); c += sizeof(FrameBuffer);
  memcpy(e->color_to_rgba, c, sizeof(e->color_to_rgba));
  c += sizeof(e->color_to_rgba);
  memcpy(e->pal, c, sizeof(e->pal)); c += sizeof(e->pal);
  memcpy(a->data, c, audio);
  a->position = a->data + h[10];
  a->freq_counter = h[11];
  a->divisor = h[12];
  attic_retired = h[13];
  attic_skip = h[14] ? TRUE : FALSE;
  return 1;
}
'''
if not text.endswith('\n'): text+='\n'
text+=checkpoint
src.write_text(text)
