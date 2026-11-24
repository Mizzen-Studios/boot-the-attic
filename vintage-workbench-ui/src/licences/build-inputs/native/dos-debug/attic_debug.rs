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
