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
