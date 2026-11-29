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

#[no_mangle]
pub unsafe fn attic_debug_command(mode: u32) -> u32 {
    if ATTIC_DEBUG_BASE < 0 || mode > 2 { return 0; }
    if mode == 2 {
        if ATTIC_DEBUG_STATE != 0 { return 0; }
        ATTIC_DEBUG_MODE = 2; // Request pause at the next prefetch.
    } else {
        if ATTIC_DEBUG_STATE == 0 { return 0; }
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
    if !(1..=4).contains(&reason) || ATTIC_DEBUG_SKIP || ATTIC_DEBUG_MODE > 2 { return 0; }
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
    if magic != ATTIC_CHECKPOINT_MAGIC || !(1..=4).contains(&reason) || mode > 2 ||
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
        }
    } else if !ATTIC_DEBUG_SKIP {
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
