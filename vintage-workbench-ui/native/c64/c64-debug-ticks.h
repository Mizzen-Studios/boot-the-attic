#ifndef SECOND_LIFE_C64_DEBUG_TICKS_H
#define SECOND_LIFE_C64_DEBUG_TICKS_H
/* Include after the pinned chips C64 implementation, which owns all hardware.
 * Host-facing JS must decide how to account for partial frames and keyboard time.
 * No changes to c64_t, callback pointers or the serialized state format here. */

typedef enum {
    C64DBG_LIMIT, C64DBG_BREAKPOINT, C64DBG_STEPPED
} c64dbg_reason_t;

typedef struct {
    unsigned ticks;
    unsigned retired;
    c64dbg_reason_t reason;
} c64dbg_progress_t;

/* Match the decision at m6502_tick() on the incoming bus pins. A held
 * read, a pending interrupt sequence or reset is not a guest opcode. */
static bool c64dbg_eligible(const c64_t *sys) {
    const uint64_t pins=sys->pins;
    const m6502_t *cpu=&sys->cpu;
    return (pins & M6502_SYNC) && !(pins & (M6502_RDY|M6502_RES)) &&
        !(cpu->irq_pip & 0x400) && !(cpu->nmi_pip & 0xFC00) && !cpu->brk_flags;
}

static uint16_t c64dbg_pc(const c64_t *sys) {
    return M6502_GET_ADDR(sys->pins);
}

static c64dbg_progress_t c64dbg_advance(c64_t *sys, unsigned budget,
        const uint16_t *breakpoints, unsigned point_count, bool skip_entry, bool single_step, bool align) {
    c64dbg_progress_t progress={0,0,C64DBG_LIMIT};
    bool issued=false;
    if (budget>63u*312u*2u || point_count>32u || (point_count && !breakpoints)) return progress;
    while (1) {
        const bool eligible=c64dbg_eligible(sys);
        if (eligible) {
            if (align) { progress.reason=C64DBG_BREAKPOINT; break; }
            if (issued) {
                ++progress.retired;
                issued=false;
                if (single_step) { progress.reason=C64DBG_STEPPED; break; }
            }
            if (!skip_entry) {
                const uint16_t pc=c64dbg_pc(sys);
                for (unsigned i=0;i<point_count;i++) {
                    if (breakpoints[i]==pc) { progress.reason=C64DBG_BREAKPOINT; return progress; }
                }
            }
        }
        if (progress.ticks==budget) break;
        if (eligible) { issued=true; skip_entry=false; }
        sys->pins=_c64_tick(sys,sys->pins);
        ++progress.ticks;
    }
    return progress;
}
#endif
