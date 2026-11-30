/* Optional debug-capable build. Never overwrite the digest-pinned c64.wasm. */
#include "c64-wasm.c"
#include "c64-debug-ticks.h"

static uint16_t debug_points[32];
/* Stable packed uint32 ABI, independent of c64_t layout. */
static uint32_t debug_state[10];

EXPORT("debug_abi") unsigned debug_abi(void) { return 1; }
EXPORT("debug_points_ptr") uint16_t *debug_points_ptr(void) { return debug_points; }
EXPORT("debug_state_ptr") uint32_t *debug_state_ptr(void) { return debug_state; }
EXPORT("debug_audio_begin") void debug_audio_begin(void) { audio_count=0; }
EXPORT("debug_keyboard_frame") void debug_keyboard_frame(void) { kbd_update(&machine.kbd,19950); }

/* Logical VIC text-memory snapshot (standard text mode only). Little-endian record:
 *    0..1    screen base (VIC-local base | CIA-selected bank)
 *    2..3    glyph base  (VIC-local base | CIA-selected bank)
 *    4       background colour (bc[0] low nibble)
 *    5       border colour (ec low nibble)
 *    6..7    reserved, zero
 *    8..1007     1000 screen codes
 *    1008..2007  1000 colour-RAM low nibbles
 *    2008..4055  2048 glyph bytes
 * Reads use the VIC memory view (mem_vic | bank select) and colour RAM directly.
 * It does not tick, write emulated RAM, touch I/O or collision state, or change
 * serialized state. It is logical memory only: no raster timing, sprites, scroll,
 * or pixel-exact screenshot. No machine-state pointer is exposed. */
static uint8_t debug_vic_text[4056];

EXPORT("debug_vic_text_snapshot") uint8_t *debug_vic_text_snapshot(void) {
    const uint8_t c1=machine.vic.reg.ctrl_1, c2=machine.vic.reg.ctrl_2;
    if (!(c1&M6569_CTRL1_DEN) || (c1&(M6569_CTRL1_ECM|M6569_CTRL1_BMM)) ||
        (c2&(M6569_CTRL2_MCM|M6569_CTRL2_RES))) return 0;
    const uint16_t bank=(uint16_t)machine.vic_bank_select;
    const uint16_t mp=machine.vic.reg.mem_ptrs;
    const uint16_t screen=(uint16_t)((((mp&0xf0u)<<6))|bank);
    const uint16_t glyph=(uint16_t)((((mp&0x0eu)<<10))|bank);
    debug_vic_text[0]=(uint8_t)(screen&0xff);
    debug_vic_text[1]=(uint8_t)(screen>>8);
    debug_vic_text[2]=(uint8_t)(glyph&0xff);
    debug_vic_text[3]=(uint8_t)(glyph>>8);
    debug_vic_text[4]=machine.vic.reg.bc[0]&0x0f;
    debug_vic_text[5]=machine.vic.reg.ec&0x0f;
    debug_vic_text[6]=0;
    debug_vic_text[7]=0;
    for (unsigned i=0;i<1000;i++) {
        const uint16_t a=(uint16_t)(screen+i);
        debug_vic_text[8+i]=mem_rd(&machine.mem_vic,(uint16_t)(a|machine.vic_bank_select));
        debug_vic_text[1008+i]=machine.color_ram[a&0x03ff]&0x0f;
    }
    for (unsigned i=0;i<2048;i++) {
        debug_vic_text[2008+i]=mem_rd(&machine.mem_vic,(uint16_t)((glyph+i)|machine.vic_bank_select));
    }
    return debug_vic_text;
}

EXPORT("debug_advance") unsigned debug_advance(unsigned budget, unsigned point_count, unsigned mode) {
    if (mode>3 || !budget || budget>63u*312u*2u || point_count>32u) return 0;
    /* 0 = run/break; 1 = continue; 2 = one opcode; 3 = align to next eligible fetch. */
    const c64dbg_progress_t p=c64dbg_advance(&machine,budget,debug_points,mode>=2?0:point_count,mode==1||mode==2,mode==2,mode==3);
    debug_state[0]=p.ticks;
    debug_state[1]=p.reason;
    debug_state[2]=c64dbg_eligible(&machine);
    debug_state[3]=c64dbg_eligible(&machine)?c64dbg_pc(&machine):machine.cpu.PC;
    debug_state[4]=machine.cpu.A;
    debug_state[5]=machine.cpu.X;
    debug_state[6]=machine.cpu.Y;
    debug_state[7]=machine.cpu.S;
    debug_state[8]=machine.cpu.P;
    debug_state[9]=p.retired;
    return 1;
}
