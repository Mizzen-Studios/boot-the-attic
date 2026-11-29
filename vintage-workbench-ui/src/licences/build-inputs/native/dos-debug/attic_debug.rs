// Proof-only real-mode COM debugger; included in cpu.rs to reuse the pinned
// v86 interpreter, flags, hardware timers, and instruction memory.
static mut ATTIC_PROGRAM: [u8; 0xff00] = [0; 0xff00];
static mut ATTIC_DEBUG_LEN: u32 = 0;
static mut ATTIC_DEBUG_BASE: i32 = -1;
static mut ATTIC_DEBUG_STATE: u32 = 0;
static mut ATTIC_DEBUG_MODE: u32 = 0;
static mut ATTIC_DEBUG_SKIP: bool = false;
static mut ATTIC_DEBUG_RETIRED: bool = false;
static mut ATTIC_DEBUG_POINTS: [u16; 32] = [0; 32];
static mut ATTIC_DEBUG_POINTS_LEN: u32 = 0;
static mut ATTIC_DEBUG_COUNT: u32 = 0;

#[no_mangle]
pub unsafe fn attic_program_ptr() -> *mut u8 { ptr::addr_of_mut!(ATTIC_PROGRAM).cast() }

#[no_mangle]
pub unsafe fn attic_debug_start(len: u32) -> u32 {
    if !(1..=0xff00).contains(&len) || ATTIC_DEBUG_LEN != 0 { return 0; }
    ATTIC_DEBUG_LEN = len;
    1
}

#[no_mangle]
pub unsafe fn attic_debug_reason() -> u32 { ATTIC_DEBUG_STATE }

#[no_mangle]
pub unsafe fn attic_debug_com_base() -> i32 { ATTIC_DEBUG_BASE }

#[no_mangle]
pub unsafe fn attic_debug_count() -> u32 { ATTIC_DEBUG_COUNT }

#[no_mangle]
pub unsafe fn attic_debug_byte(offset: u32) -> i32 {
    if ATTIC_DEBUG_STATE == 0 || ATTIC_DEBUG_BASE < 0 || offset > 0xffff { return -1; }
    let address = (ATTIC_DEBUG_BASE as u32) + offset;
    if address >= 0xa0000 || address >= *memory_size { return -1; }
    *memory::mem8.offset(address as isize) as i32
}

#[no_mangle]
pub unsafe fn attic_debug_reg(reg: u32) -> i32 {
    match reg {
        0..=7 => read_reg16(reg as i32),
        8 => get_real_eip(),
        9 => *sreg.offset(CS as isize) as i32,
        10 => get_eflags() & 0xffff,
        11 => *sreg.offset(DS as isize) as i32,
        12 => *sreg.offset(SS as isize) as i32,
        _ => -1,
    }
}

#[no_mangle]
pub unsafe fn attic_breakpoints_ptr() -> *mut u16 { ptr::addr_of_mut!(ATTIC_DEBUG_POINTS).cast() }

#[no_mangle]
pub unsafe fn attic_breakpoints_len(count: u32) -> u32 {
    if count > 32 { return 0; }
    ATTIC_DEBUG_POINTS_LEN = count;
    1
}

// Pause-on-change byte watches (reason 6). Host state like breakpoints: up to 8
// unique 16-bit offsets into the bound COM segment (physical base + offset, plain
// conventional RAM below 0xa0000 and inside the runtime memory size). Bytes are
// read directly from mem8 at an existing prefetch; no v86 memory API, I/O or
// device is touched. A byte that cannot be read has baseline -1 and never reports.
// Scans run only at a prefetch in real mode with CS == bound base and physical
// prefetch == base + IP; elsewhere (e.g. BIOS/DOS handlers) baselines are kept, so a
// change is reported at the next matching prefetch. The baseline is re-read when a
// paused session resumes (host edits while paused do not report), at bind, and
// after a config change or checkpoint restore. Same-value writes never report.
// Reason 6 is used only if no higher-priority reason (2 pause, 3 step, 4
// breakpoint) applies at that stop; hit evidence is recorded in every case.
// With zero watches, the only per-instruction cost is one length test.
const ATTIC_WATCH_MAX: usize = 8;
// The host writes ATTIC_WATCH_STAGE only. ATTIC_WATCHES/ATTIC_WATCHES_LEN are the
// active configuration, changed solely by a fully validated attic_watches_len().
static mut ATTIC_WATCH_STAGE: [u16; ATTIC_WATCH_MAX] = [0; ATTIC_WATCH_MAX];
static mut ATTIC_WATCHES: [u16; ATTIC_WATCH_MAX] = [0; ATTIC_WATCH_MAX];
static mut ATTIC_WATCHES_LEN: u32 = 0;
static mut ATTIC_WATCH_BASELINE: [i32; ATTIC_WATCH_MAX] = [-1; ATTIC_WATCH_MAX];
static mut ATTIC_WATCH_DIRTY: bool = true;
static mut ATTIC_WATCH_HITS: [u32; ATTIC_WATCH_MAX] = [0; ATTIC_WATCH_MAX];
static mut ATTIC_WATCH_HIT_COUNT: u32 = 0;
static mut ATTIC_WATCH_SERIAL: u32 = 0;

#[no_mangle]
/// Host staging buffer (8 u16 offsets). Writing it never changes active watches.
pub unsafe fn attic_watches_ptr() -> *mut u16 { ptr::addr_of_mut!(ATTIC_WATCH_STAGE).cast() }

/// Installs the first `count` (0..=8) staged offsets as the active watches.
/// Returns 0 and changes nothing unless: count <= 8, staged offsets are unique,
/// and, for count > 0, the program is stopped (reason != 0) at the live bound
/// real-mode COM context and every base + offset is conventional RAM (< 0xa0000)
/// inside the runtime memory size. count == 0 clears the watches at any time.
/// On success the baselines are re-read and old hits are cleared. Watches cannot
/// be staged ahead of binding; after a checkpoint restore the module is bound and
/// paused, so the host installs them then.
#[no_mangle]
pub unsafe fn attic_watches_len(count: u32) -> u32 {
    if count as usize > ATTIC_WATCH_MAX { return 0; }
    let n = count as usize;
    let stage = *ptr::addr_of!(ATTIC_WATCH_STAGE);
    for i in 0..n {
        for j in 0..i { if stage[i] == stage[j] { return 0; } }
    }
    if n != 0 {
        if ATTIC_DEBUG_STATE == 0 { return 0; }
        let base = match attic_live_bound_ip() { Some((base, _)) => base, None => return 0 };
        for i in 0..n {
            let address = base + stage[i] as u32;
            if address >= 0xa0000 || address >= *memory_size { return 0; }
        }
    }
    // Validated: commit.
    let mut active = [0u16; ATTIC_WATCH_MAX];
    active[..n].copy_from_slice(&stage[..n]);
    ATTIC_WATCHES = active;
    ATTIC_WATCHES_LEN = count;
    ATTIC_WATCH_BASELINE = [-1; ATTIC_WATCH_MAX];
    ATTIC_WATCH_DIRTY = true;
    attic_watch_rebase();
    1
}

/// Number of changed watches in the most recent stop (0 if none or after resume).
#[no_mangle]
pub unsafe fn attic_watch_hit_count() -> u32 { ATTIC_WATCH_HIT_COUNT }

/// Packed hit `index`: offset | old byte << 16 | new byte << 24, or 0xffffffff.
#[no_mangle]
pub unsafe fn attic_watch_hit(index: u32) -> u32 {
    if index >= ATTIC_WATCH_HIT_COUNT { return 0xffff_ffff; }
    ATTIC_WATCH_HITS[index as usize]
}

/// Increments once per stop that carried watch hits, so hosts can detect fresh evidence.
#[no_mangle]
pub unsafe fn attic_watch_serial() -> u32 { ATTIC_WATCH_SERIAL }

unsafe fn attic_watch_read(base: u32, offset: u16) -> i32 {
    let address = base + offset as u32;
    if address >= 0xa0000 || address >= *memory_size { return -1; }
    *memory::mem8.offset(address as isize) as i32
}

unsafe fn attic_watch_rebase() {
    ATTIC_WATCH_HIT_COUNT = 0;
    ATTIC_WATCH_HITS = [0; ATTIC_WATCH_MAX];
    if ATTIC_DEBUG_BASE < 0 { return; } // Rebased when the program binds.
    let base = ATTIC_DEBUG_BASE as u32;
    for i in 0..ATTIC_WATCHES_LEN as usize {
        ATTIC_WATCH_BASELINE[i] = attic_watch_read(base, ATTIC_WATCHES[i]);
    }
    ATTIC_WATCH_DIRTY = false;
}

/// Called only at a non-skipped prefetch of a bound program with watches active.
unsafe fn attic_watch_scan(phys: u32) {
    ATTIC_WATCH_HIT_COUNT = 0;
    if *protected_mode || get_seg_cs() != ATTIC_DEBUG_BASE { return; }
    let ip = get_real_eip();
    if !(0..=0xffff).contains(&ip) || phys != ATTIC_DEBUG_BASE as u32 + ip as u32 { return; }
    if ATTIC_WATCH_DIRTY { attic_watch_rebase(); return; }
    let base = ATTIC_DEBUG_BASE as u32;
    let mut hits = 0usize;
    for i in 0..ATTIC_WATCHES_LEN as usize {
        let offset = ATTIC_WATCHES[i];
        let now = attic_watch_read(base, offset);
        let old = ATTIC_WATCH_BASELINE[i];
        if now != old {
            if old >= 0 && now >= 0 {
                ATTIC_WATCH_HITS[hits] = offset as u32 | (old as u32) << 16 | (now as u32) << 24;
                hits += 1;
            }
            ATTIC_WATCH_BASELINE[i] = now;
        }
    }
    ATTIC_WATCH_HIT_COUNT = hits as u32;
    if hits != 0 { ATTIC_WATCH_SERIAL = ATTIC_WATCH_SERIAL.wrapping_add(1); }
}

// Bounded Step Over / Step Out (advanced, opt-in; separate exports, never via
// attic_debug_command). Supports only a proven same-CS, 16-bit, unprefixed native
// E8 near CALL and the matching unprefixed C3 near RET, in a real-mode COM context.
//
// Side tracking (not checkpointed): a frame stack of up to 16 frames, each with
// return IP (call IP + 3), SP/SS after the CALL push (SP addresses the return word).
// A frame is pushed only after the E8 retired and was verified: CS unchanged, SS
// unchanged, SP == SP0 - 2, IP == IP0 + 3 + rel16, and the stack word in plain
// conventional RAM (< 0xa0000, < memory size, SP != 0xffff) equals the return IP.
// A frame is popped only when a real C3 retired at exactly SP == frame SP with the
// stack word still equal to the return IP and ended at SP + 2, IP == return IP.
// Any other way of reaching the same PC/SP (POP+JMP, prefixed/REP RET, edited return
// word, SP games) leaves SP above the top frame, which is detected as untracked.
//
// Detection is by observed state only. The code does not decode far transfers, INT,
// IRET, or faults, and makes no claim about arbitrary x86 behavior. Before and after
// every tracked instruction (generic ones included) it requires: real mode, not
// 32-bit, CS == bound COM CS, IP in 0..=0xffff, SS unchanged, SP not above the top
// frame's SP, and the top frame's return word still readable and equal to its return
// IP. Any violation, a frame depth > 16, an unreadable stack word, or a change of
// CS/IP/SP/SS across timer/IRQ servicing between instruction batches, ends tracking
// (reason 8 in an advanced run). Unprefixed POP SS (17) and MOV SS (8E /2) are
// untracked after retiring even if SS is unchanged; a prefixed form is caught only
// if SS actually changes. A same-CS transfer that keeps every invariant above is not
// distinguishable from a generic instruction and stays tracked; completion still
// needs an unprefixed C3 at exactly the frame SP. HLT also stops with reason 8
// (result 5) and is never treated as a return. Budget: ATTIC_ADV_BUDGET retired
// instructions, then reason 9.
// Reason 7: the target frame returned (a breakpoint at the return address reports
// reason 4 instead; completion is still recorded in the result; watch hits stay
// recorded and 7 outranks 6). Reasons 2/4/6 stop a run early; frames stay intact
// except that a pause (attic_debug_command mode 2) drops them.
// Advanced modes use ATTIC_DEBUG_MODE 3 (over) / 4 (out). When an advanced run stops
// or bails, the mode is reset to 0 (plain run), so an ordinary breakpoint or watch
// stop during an advanced run is capturable exactly like one from a plain run.
// Frames are never checkpointed. Capture still rejects a live advanced run, mode > 2,
// and reasons 7-9, so checkpoint scope is unchanged.
//
// Step Out needs an intact observed frame: a plain single step (mode 1) that retires a
// verified E8 (Step Into), or a prior tracked stop. Frames stay valid across plain
// steps whose invariants hold and are dropped by run, pause, restore, HLT, or any
// uncertainty.
const ATTIC_FRAME_MAX: usize = 16;
const ATTIC_ADV_BUDGET: u32 = 200_000;
static mut ATTIC_FR_RET: [u16; ATTIC_FRAME_MAX] = [0; ATTIC_FRAME_MAX];
static mut ATTIC_FR_SP: [u16; ATTIC_FRAME_MAX] = [0; ATTIC_FRAME_MAX];
static mut ATTIC_FR_SS: [u16; ATTIC_FRAME_MAX] = [0; ATTIC_FRAME_MAX];
static mut ATTIC_FR_N: u32 = 0;
static mut ATTIC_FR_OK: bool = false;
static mut ATTIC_ADV: u32 = 0; // 0 none, 1 over, 2 out
static mut ATTIC_ADV_FLOOR: u32 = 0;
static mut ATTIC_ADV_LEFT: u32 = 0;
static mut ATTIC_ADV_DONE: bool = false;
static mut ATTIC_ADV_RESULT: u32 = 0;

#[derive(Clone, Copy)]
struct AtticPre { kind: u8, ip: u16, sp: u16, ss: u16, rel: u16 }

unsafe fn attic_trk_drop() {
    ATTIC_FR_N = 0;
    ATTIC_FR_OK = false;
    ATTIC_ADV = 0;
    ATTIC_ADV_DONE = false;
}

unsafe fn attic_trk_ctx() -> Option<(u16, u16, u16)> {
    if ATTIC_DEBUG_BASE < 0 || *protected_mode || *is_32 || get_seg_cs() != ATTIC_DEBUG_BASE {
        return None;
    }
    let ip = get_real_eip();
    if !(0..=0xffff).contains(&ip) { return None; }
    Some((ip as u16, read_reg16(4) as u16, *sreg.offset(SS as isize) as u16))
}

unsafe fn attic_trk_word(ss: u16, sp: u16) -> Option<u16> {
    if sp == 0xffff { return None; }
    let a = ((ss as u32) << 4) + sp as u32;
    if a + 2 > 0xa0000 || a + 2 > *memory_size { return None; }
    Some(*memory::mem8.offset(a as isize) as u16 | (*memory::mem8.offset(a as isize + 1) as u16) << 8)
}

/// True if the first `n` frames are empty or the top one is consistent with the
/// given SP/SS: same SS, SP not above the frame SP, return word readable and intact.
unsafe fn attic_trk_top_ok(n: usize, sp: u16, ss: u16) -> bool {
    n == 0 || (ss == ATTIC_FR_SS[n - 1] && sp <= ATTIC_FR_SP[n - 1] &&
        attic_trk_word(ss, ATTIC_FR_SP[n - 1]) == Some(ATTIC_FR_RET[n - 1]))
}

/// At a prefetch, before the instruction runs. None = tracking is uncertain.
/// kinds: 0 generic, 1 E8 CALL, 2 C3 RET at the top frame, 3 POP SS / MOV SS.
unsafe fn attic_trk_pre(phys: u32) -> Option<AtticPre> {
    let (ip, sp, ss) = attic_trk_ctx()?;
    if phys != ATTIC_DEBUG_BASE as u32 + ip as u32 { return None; }
    let n = ATTIC_FR_N as usize;
    if !attic_trk_top_ok(n, sp, ss) { return None; }
    let mut p = AtticPre { kind: 0, ip, sp, ss, rel: 0 };
    let op = *memory::mem8.offset(phys as isize);
    if op == 0xe8 {
        if ip > 0xfffc || sp < 2 || n >= ATTIC_FRAME_MAX || phys + 3 > 0xa0000 ||
           phys + 3 > *memory_size { return None; }
        p.kind = 1;
        p.rel = *memory::mem8.offset(phys as isize + 1) as u16 |
            (*memory::mem8.offset(phys as isize + 2) as u16) << 8;
    } else if op == 0xc3 && n > 0 && sp == ATTIC_FR_SP[n - 1] {
        p.kind = 2; // Top word already verified by attic_trk_top_ok.
    } else if op == 0x17 || op == 0x8e {
        if phys + 2 > 0xa0000 || phys + 2 > *memory_size { return None; }
        let modrm = *memory::mem8.offset(phys as isize + 1);
        if op == 0x17 || (modrm >> 3) & 7 == 2 { p.kind = 3; }
    }
    Some(p)
}

/// After the instruction retired. false = tracking lost.
unsafe fn attic_trk_post(p: &AtticPre) -> bool {
    let (ip2, sp2, ss2) = match attic_trk_ctx() { Some(v) => v, None => return false };
    // Fail closed at the first SS change for every kind, and after POP SS / MOV SS
    // even when the value is unchanged (interrupt-shadow instruction).
    if p.kind == 3 || ss2 != p.ss { return false; }
    let n = ATTIC_FR_N as usize;
    match p.kind {
        1 => {
            let ret = p.ip.wrapping_add(3);
            // The CALL must not sit on a substituted stack: SS equals the top frame's
            // SS and the existing top return word is still intact.
            if n >= ATTIC_FRAME_MAX || sp2 != p.sp.wrapping_sub(2) ||
               ip2 != ret.wrapping_add(p.rel) || attic_trk_word(ss2, sp2) != Some(ret) ||
               !attic_trk_top_ok(n, sp2, ss2) {
                return false;
            }
            ATTIC_FR_RET[n] = ret;
            ATTIC_FR_SP[n] = sp2;
            ATTIC_FR_SS[n] = ss2;
            ATTIC_FR_N += 1;
        }
        2 => {
            if n == 0 || sp2 != ATTIC_FR_SP[n - 1].wrapping_add(2) ||
               ip2 != ATTIC_FR_RET[n - 1] || !attic_trk_top_ok(n - 1, sp2, ss2) { return false; }
            ATTIC_FR_N -= 1;
        }
        _ => {
            if !attic_trk_top_ok(n, sp2, ss2) { return false; }
        }
    }
    true
}

unsafe fn attic_adv_bail(reason: u32, code: u32) -> f64 {
    attic_trk_drop();
    ATTIC_DEBUG_STATE = reason;
    ATTIC_ADV_RESULT = code;
    if ATTIC_DEBUG_MODE > 2 { ATTIC_DEBUG_MODE = 0; }
    20.0
}

unsafe fn attic_adv_finish() {
    if ATTIC_ADV_DONE { ATTIC_ADV_RESULT = if ATTIC_ADV == 1 { 1 } else { 2 }; }
    ATTIC_ADV = 0;
    ATTIC_ADV_DONE = false;
    // Advanced modes are not checkpoint modes; a stop is equivalent to a plain run's.
    if ATTIC_DEBUG_MODE > 2 { ATTIC_DEBUG_MODE = 0; }
}

/// Returns 1 if started, else the refusal code 16/17/18. A refusal never writes
/// ATTIC_ADV_RESULT, which keeps describing the last observed stop.
unsafe fn attic_adv_start(kind: u32) -> u32 {
    if ATTIC_DEBUG_STATE == 0 || ATTIC_ADV != 0 || ATTIC_DEBUG_SKIP ||
       !matches!(ATTIC_DEBUG_STATE, 1..=4 | 6 | 7) { return 16; }
    let ip = match attic_live_bound_ip() { Some((_, ip)) => ip as u16, None => return 16 };
    let (_, sp, ss) = match attic_trk_ctx() { Some(v) => v, None => return 16 };
    if !ATTIC_FR_OK { ATTIC_FR_N = 0; }
    let n = ATTIC_FR_N as usize;
    let phys = ATTIC_DEBUG_BASE as u32 + ip as u32;
    let floor;
    if kind == 1 {
        if *memory::mem8.offset(phys as isize) != 0xe8 || ip > 0xfffc || sp < 2 ||
           n >= ATTIC_FRAME_MAX || phys + 3 > 0xa0000 || phys + 3 > *memory_size { return 17; }
        // Existing frames must still match the live stack, else stale frames could
        // be extended on a substituted stack.
        if !attic_trk_top_ok(n, sp, ss) {
            attic_trk_drop();
            return 17;
        }
        floor = n as u32;
    } else {
        if !ATTIC_FR_OK || n == 0 { return 18; }
        let t = n - 1;
        if !attic_trk_top_ok(n, sp, ss) {
            attic_trk_drop();
            return 18;
        }
        floor = t as u32;
    }
    ATTIC_ADV_RESULT = 0;
    attic_watch_rebase();
    ATTIC_ADV = kind;
    ATTIC_ADV_FLOOR = floor;
    ATTIC_ADV_LEFT = ATTIC_ADV_BUDGET;
    ATTIC_ADV_DONE = false;
    ATTIC_FR_OK = true;
    ATTIC_DEBUG_STATE = 0;
    ATTIC_DEBUG_MODE = 2 + kind; // 3 over, 4 out
    ATTIC_DEBUG_RETIRED = false;
    ATTIC_DEBUG_SKIP = true;
    1
}

/// Step Over the E8 CALL at the stop. Returns 1 if started, else the refusal reason
/// 16/17/18 (ATTIC_ADV_RESULT is left unchanged on refusal).
#[no_mangle]
pub unsafe fn attic_debug_step_over() -> u32 { attic_adv_start(1) }

/// Run until the innermost observed frame returns via C3. Returns 1 if started, else
/// the refusal reason 16/17/18 (ATTIC_ADV_RESULT is left unchanged on refusal).
#[no_mangle]
pub unsafe fn attic_debug_step_out() -> u32 { attic_adv_start(2) }

/// Last observed advanced outcome: 0 none, 1 over done, 2 out done, 3 untracked,
/// 4 budget, 5 untracked HLT. Refusals are reported only by the start functions'
/// return value: 16 (not stopped/bound/real-mode COM context or state), 17 (not a
/// provable E8, or frame depth full), 18 (no intact frame); they never change this.
#[no_mangle]
pub unsafe fn attic_debug_adv_result() -> u32 { ATTIC_ADV_RESULT }

/// Intact observed frame count (0 when tracking is not valid).
#[no_mangle]
pub unsafe fn attic_debug_frames() -> u32 { if ATTIC_FR_OK { ATTIC_FR_N } else { 0 } }

/// Frame field: 0 return IP, 1 SP of return word, 2 SS; -1 if unavailable. Index 0 = outermost.
#[no_mangle]
pub unsafe fn attic_debug_frame(index: u32, field: u32) -> i32 {
    if !ATTIC_FR_OK || index >= ATTIC_FR_N { return -1; }
    let i = index as usize;
    match field {
        0 => ATTIC_FR_RET[i] as i32,
        1 => ATTIC_FR_SP[i] as i32,
        2 => ATTIC_FR_SS[i] as i32,
        _ => -1,
    }
}

#[no_mangle]
pub unsafe fn attic_debug_command(mode: u32) -> u32 {
    if ATTIC_DEBUG_BASE < 0 || mode > 2 { return 0; }
    if mode == 2 {
        if ATTIC_DEBUG_STATE != 0 { return 0; }
        attic_trk_drop();
        ATTIC_DEBUG_MODE = 2; // Request pause at the next prefetch.
    } else {
        if ATTIC_DEBUG_STATE == 0 { return 0; }
        ATTIC_ADV_RESULT = 0;
        if mode == 0 { attic_trk_drop(); } else if !ATTIC_FR_OK { ATTIC_FR_N = 0; }
        attic_watch_rebase(); // Baseline before the first resumed opcode.
        ATTIC_DEBUG_STATE = 0;
        ATTIC_DEBUG_MODE = mode;
        ATTIC_DEBUG_RETIRED = false;
        ATTIC_DEBUG_SKIP = true; // Execute the paused instruction once.
    }
    1
}

// Opt-in checkpoint ABI (in-memory only, not a persisted format). Eight words:
// 0 magic, 1 bound base, 2 reason, 3 packed (bits 0-1 mode, bit 2 retired,
// all other bits reserved zero; skip is always false at these stops),
// 4 effective EFLAGS as u32 (get_eflags(), including lazily computed arithmetic
// bits), 5 retired count, 6 armed COM length, 7 real-mode IP.
// Restore requires the non-arithmetic EFLAGS bits to already equal the live
// ones, then materializes the saved arithmetic bits (FLAGS_ALL) directly into
// the v86 flags static and marks them computed (flags_changed = 0), because the
// portable v86 state restores flags_changed/last_op1/last_op_size but not the
// arithmetic result, so lazy evaluation would otherwise change them.
// Breakpoints are host state and are neither captured nor changed.
const ATTIC_CHECKPOINT_MAGIC: u32 = 0x3243_4441; // "ADC2": layout v2
static mut ATTIC_CHECKPOINT: [u32; 8] = [0; 8];

#[no_mangle]
pub unsafe fn attic_debug_checkpoint_ptr() -> *mut u32 {
    ptr::addr_of_mut!(ATTIC_CHECKPOINT).cast()
}

/// Live bound real-mode prefetch location as (base, ip), or None.
unsafe fn attic_live_bound_ip() -> Option<(u32, u32)> {
    if ATTIC_DEBUG_LEN == 0 || ATTIC_DEBUG_BASE < 0 || *protected_mode || *in_hlt { return None; }
    let base = ATTIC_DEBUG_BASE as u32;
    if get_seg_cs() != ATTIC_DEBUG_BASE { return None; }
    let ip = get_real_eip();
    if !(0..=0xffff).contains(&ip) { return None; }
    match get_phys_eip() {
        Ok(phys) if phys == base + ip as u32 => Some((base, ip as u32)),
        _ => None,
    }
}

unsafe fn attic_checkpoint_geometry_ok(base: u32) -> bool {
    base >= 0x1000 && base & 15 == 0 &&
        base + 0x100 + ATTIC_DEBUG_LEN <= 0xa0000 &&
        base + 0x100 + ATTIC_DEBUG_LEN <= *memory_size
}

#[no_mangle]
pub unsafe fn attic_debug_checkpoint_capture() -> u32 {
    let reason = ATTIC_DEBUG_STATE;
    if !matches!(reason, 1..=4 | 6) || ATTIC_DEBUG_SKIP || ATTIC_DEBUG_MODE > 2 ||
       ATTIC_ADV != 0 { return 0; }
    let (base, ip) = match attic_live_bound_ip() { Some(v) => v, None => return 0 };
    if !attic_checkpoint_geometry_ok(base) { return 0; }
    if (reason == 3) != (ATTIC_DEBUG_RETIRED) { return 0; }
    if ATTIC_DEBUG_RETIRED && ATTIC_DEBUG_MODE != 1 { return 0; }
    let words = [
        ATTIC_CHECKPOINT_MAGIC, base, reason,
        ATTIC_DEBUG_MODE | (ATTIC_DEBUG_RETIRED as u32) << 2,
        get_eflags() as u32,
        ATTIC_DEBUG_COUNT, ATTIC_DEBUG_LEN, ip,
    ];
    ATTIC_CHECKPOINT = words;
    1
}

#[no_mangle]
pub unsafe fn attic_debug_checkpoint_restore() -> u32 {
    // Only a fresh, armed, unbound module may be restored.
    if ATTIC_DEBUG_LEN == 0 || ATTIC_DEBUG_BASE >= 0 || ATTIC_DEBUG_STATE != 0 ||
       ATTIC_DEBUG_MODE != 0 || ATTIC_DEBUG_SKIP || ATTIC_DEBUG_RETIRED ||
       ATTIC_DEBUG_COUNT != 0 { return 0; }
    let w = ATTIC_CHECKPOINT;
    let (magic, base, reason, packed, saved_eflags, count, len, ip) =
        (w[0], w[1], w[2], w[3], w[4], w[5], w[6], w[7]);
    let mode = packed & 3;
    let retired = packed & 4 != 0;
    if magic != ATTIC_CHECKPOINT_MAGIC || !matches!(reason, 1..=4 | 6) || mode > 2 ||
       packed & !7 != 0 || len != ATTIC_DEBUG_LEN || ip > 0xffff ||
       base > 0xa0000 || (reason == 3) != retired || (retired && mode != 1) ||
       !attic_checkpoint_geometry_ok(base) { return 0; }
    // Live engine state must already match the checkpoint before anything changes.
    if *protected_mode || *in_hlt || get_seg_cs() != base as i32 ||
       get_real_eip() != ip as i32 { return 0; }
    match get_phys_eip() {
        Ok(phys) if phys == base + ip => {}
        _ => return 0,
    }
    // Non-arithmetic effective EFLAGS bits must match; only FLAGS_ALL is restored.
    if (saved_eflags ^ get_eflags() as u32) & !(FLAGS_ALL as u32) != 0 { return 0; }
    // All checks passed: first writes.
    *flags = (*flags & !FLAGS_ALL) | ((saved_eflags as i32) & FLAGS_ALL);
    *flags_changed = 0;
    ATTIC_DEBUG_BASE = base as i32;
    ATTIC_DEBUG_STATE = reason;
    ATTIC_DEBUG_MODE = mode;
    ATTIC_DEBUG_SKIP = false;
    ATTIC_DEBUG_RETIRED = retired;
    ATTIC_DEBUG_COUNT = count;
    attic_trk_drop(); // Step Over/Out side tracking is never restored.
    ATTIC_ADV_RESULT = 0;
    // Watches are not checkpointed. The module was unbound, so no watches are
    // active (they can only be installed while bound). Clear stale hit metadata
    // and baseline from current memory so the restored value does not re-fire.
    ATTIC_WATCH_DIRTY = true;
    attic_watch_rebase();
    1
}

unsafe fn attic_is_program_start(phys: u32) -> bool {
    let base = get_seg_cs();
    if *protected_mode || get_real_eip() != 0x100 || base < 0x1000 ||
       base & 15 != 0 || (base as u32) + 0x100 != phys ||
       phys + ATTIC_DEBUG_LEN > 0xa0000 || phys + ATTIC_DEBUG_LEN > *memory_size {
        return false;
    }
    let psp = memory::mem8.offset(base as isize);
    if *psp != 0xcd || *psp.add(1) != 0x20 { return false; }
    let actual = std::slice::from_raw_parts(memory::mem8.offset(phys as isize), ATTIC_DEBUG_LEN as usize);
    let expected = std::slice::from_raw_parts(attic_program_ptr(), ATTIC_DEBUG_LEN as usize);
    actual == expected
}

#[inline]
unsafe fn attic_stop(phys: u32) -> bool {
    if ATTIC_DEBUG_BASE < 0 {
        if attic_is_program_start(phys) {
            ATTIC_DEBUG_BASE = get_seg_cs();
            ATTIC_DEBUG_STATE = 1; // Bound at entry, before its first instruction.
            ATTIC_WATCH_DIRTY = true;
            attic_watch_rebase();
        }
    } else if !ATTIC_DEBUG_SKIP {
        if ATTIC_WATCHES_LEN != 0 { attic_watch_scan(phys); }
        if ATTIC_DEBUG_MODE == 2 {
            ATTIC_DEBUG_STATE = 2; // User pause.
        } else if ATTIC_DEBUG_MODE == 1 && ATTIC_DEBUG_RETIRED {
            ATTIC_DEBUG_STATE = 3; // Exactly one decoded instruction retired.
        } else if !*protected_mode && get_seg_cs() == ATTIC_DEBUG_BASE {
            let ip = get_real_eip();
            if (0..=0xffff).contains(&ip) && std::slice::from_raw_parts(
                attic_breakpoints_ptr(), ATTIC_DEBUG_POINTS_LEN as usize
            ).contains(&(ip as u16)) {
                ATTIC_DEBUG_STATE = 4; // Matching COM segment breakpoint.
            }
        }
        if ATTIC_DEBUG_STATE == 0 && ATTIC_ADV_DONE {
            ATTIC_DEBUG_STATE = 7; // Step Over/Out target frame returned via C3.
        }
        if ATTIC_DEBUG_STATE == 0 && ATTIC_WATCH_HIT_COUNT != 0 {
            ATTIC_DEBUG_STATE = 6; // Watched byte changed; lower priority than 2-4, 7.
        }
        if ATTIC_ADV != 0 && ATTIC_DEBUG_STATE != 0 { attic_adv_finish(); }
    }
    ATTIC_DEBUG_SKIP = false;
    ATTIC_DEBUG_STATE != 0
}

unsafe fn attic_debug_loop() -> f64 {
    if ATTIC_DEBUG_STATE != 0 { return 20.0; }
    let start = js::microtick();
    loop {
        if *in_hlt {
            if ATTIC_ADV != 0 { return attic_adv_bail(8, 5); }
            if ATTIC_DEBUG_MODE == 1 || ATTIC_DEBUG_MODE == 2 {
                attic_trk_drop();
                ATTIC_DEBUG_STATE = 5; // HLT: no next instruction is runnable.
                return 20.0;
            }
            if *flags & FLAG_INTERRUPT == 0 { return 100.0; }
            let delay = js::run_hardware_timers(*acpi_enabled, js::microtick());
            handle_irqs();
            if *in_hlt { return delay; }
        }
        for _ in 0..2048 {
            let ip = *instruction_pointer;
            *previous_ip = ip;
            let phys = match get_phys_eip() { Ok(address) => address, Err(_) => break };
            if attic_stop(phys) { return 20.0; }
            let track = ATTIC_ADV != 0 || ATTIC_DEBUG_MODE == 1;
            let mut pre: Option<AtticPre> = None;
            if track {
                if ATTIC_ADV != 0 {
                    if ATTIC_ADV_LEFT == 0 { return attic_adv_bail(9, 4); }
                    ATTIC_ADV_LEFT -= 1;
                }
                pre = attic_trk_pre(phys);
                if pre.is_none() {
                    if ATTIC_ADV != 0 { return attic_adv_bail(8, 3); }
                    attic_trk_drop();
                }
            }
            let opcode = *memory::mem8.offset(phys as isize) as i32;
            *instruction_pointer += 1;
            jit_block_boundary = false;
            run_instruction(opcode | (*is_32 as i32) << 8);
            *instruction_counter = (*instruction_counter).wrapping_add(1);
            ATTIC_DEBUG_COUNT = ATTIC_DEBUG_COUNT.wrapping_add(1);
            if ATTIC_DEBUG_MODE == 1 { ATTIC_DEBUG_RETIRED = true; }
            if *in_hlt {
                if ATTIC_ADV != 0 { return attic_adv_bail(8, 5); }
                if ATTIC_DEBUG_MODE == 1 {
                    attic_trk_drop();
                    ATTIC_DEBUG_STATE = 5;
                    return 20.0;
                }
                break;
            }
            if let Some(p) = pre {
                if !attic_trk_post(&p) {
                    if ATTIC_ADV != 0 { return attic_adv_bail(8, 3); }
                    attic_trk_drop();
                } else if ATTIC_ADV != 0 {
                    if p.kind == 2 && ATTIC_FR_N == ATTIC_ADV_FLOOR {
                        ATTIC_ADV_DONE = true;
                        // Stop here, before any IRQ delivery, with normal priorities/evidence.
                        match get_phys_eip() {
                            Ok(next) => { if attic_stop(next) { return 20.0; } }
                            Err(_) => return attic_adv_bail(8, 3),
                        }
                    }
                } else {
                    ATTIC_FR_OK = true; // Plain step: frame state observed intact.
                }
            }
        }
        // IRQ delivery pushes onto the stack and may land in the same CS, which the
        // per-instruction checks would not flag. Any change of CS/IP/SP/SS across
        // timer/IRQ servicing ends tracking.
        let before = (*instruction_pointer as i32, read_reg16(4), *sreg.offset(SS as isize) as i32,
            *sreg.offset(CS as isize) as i32);
        let now = js::microtick();
        let delay = js::run_hardware_timers(*acpi_enabled, now);
        handle_irqs();
        if ATTIC_ADV != 0 || ATTIC_FR_OK {
            let after = (*instruction_pointer as i32, read_reg16(4), *sreg.offset(SS as isize) as i32,
                *sreg.offset(CS as isize) as i32);
            if after != before {
                if ATTIC_ADV != 0 { return attic_adv_bail(8, 3); }
                attic_trk_drop();
            }
        }
        if *in_hlt { return delay; }
        if now - start > TIME_PER_FRAME { return 0.0; }
    }
}
