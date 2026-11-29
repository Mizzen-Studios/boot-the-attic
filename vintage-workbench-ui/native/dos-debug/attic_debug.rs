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
    if ATTIC_DEBUG_BASE < 0 { return; } // Rebased when the program binds. // Rebased when the program binds.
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

#[no_mangle]
pub unsafe fn attic_debug_command(mode: u32) -> u32 {
    if ATTIC_DEBUG_BASE < 0 || mode > 2 { return 0; }
    if mode == 2 {
        if ATTIC_DEBUG_STATE != 0 { return 0; }
        ATTIC_DEBUG_MODE = 2; // Request pause at the next prefetch.
    } else {
        if ATTIC_DEBUG_STATE == 0 { return 0; }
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
    if !matches!(reason, 1..=4 | 6) || ATTIC_DEBUG_SKIP || ATTIC_DEBUG_MODE > 2 { return 0; }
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
        if ATTIC_DEBUG_STATE == 0 && ATTIC_WATCH_HIT_COUNT != 0 {
            ATTIC_DEBUG_STATE = 6; // Watched byte changed; lower priority than 2-4.
        }
    }
    ATTIC_DEBUG_SKIP = false;
    ATTIC_DEBUG_STATE != 0
}

unsafe fn attic_debug_loop() -> f64 {
    if ATTIC_DEBUG_STATE != 0 { return 20.0; }
    let start = js::microtick();
    loop {
        if *in_hlt {
            if ATTIC_DEBUG_MODE == 1 || ATTIC_DEBUG_MODE == 2 {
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
            let opcode = *memory::mem8.offset(phys as isize) as i32;
            *instruction_pointer += 1;
            jit_block_boundary = false;
            run_instruction(opcode | (*is_32 as i32) << 8);
            *instruction_counter = (*instruction_counter).wrapping_add(1);
            ATTIC_DEBUG_COUNT = ATTIC_DEBUG_COUNT.wrapping_add(1);
            if ATTIC_DEBUG_MODE == 1 { ATTIC_DEBUG_RETIRED = true; }
            if *in_hlt {
                if ATTIC_DEBUG_MODE == 1 {
                    ATTIC_DEBUG_STATE = 5;
                    return 20.0;
                }
                break;
            }
        }
        let now = js::microtick();
        let delay = js::run_hardware_timers(*acpi_enabled, now);
        handle_irqs();
        if *in_hlt { return delay; }
        if now - start > TIME_PER_FRAME { return 0.0; }
    }
}
