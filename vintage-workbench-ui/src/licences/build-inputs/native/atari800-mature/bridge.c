/* SPDX-License-Identifier: GPL-2.0-or-later
 * Second Life browser adapter for unmodified Atari800 7.2.1 libatari800.
 * All CPU, ANTIC, GTIA, POKEY, PIA, RAM/ROM mapping and XEX loader execution
 * are upstream code. This file only adapts the platform API and pixel format.
 */
#include "config.h"
#include "atari.h"
#include "libatari800/libatari800.h"
#include "binload.h"
#include "cartridge.h"
#include "cfg.h"
#include "colours.h"
#include "cpu.h"
#include "memory.h"
#include "screen.h"
#include "sio.h"
#include "bridge.h"
#include <stdio.h>
#include <string.h>
#ifdef __EMSCRIPTEN__
#include <emscripten/heap.h>
#endif

#if defined(HAVE_DOWNLOAD) || defined(NETSIO) || defined(R_IO_DEVICE)
#error "Browser build must not include ROM downloading or host networking"
#endif
#ifndef EMUOS_ALTIRRA
#error "Browser build requires redistributable replacement firmware"
#endif

#define WIDTH 384
#define HEIGHT 240
#define XEX_MAX_BYTES (2 * 1024 * 1024)
#define ATR_MAX_BYTES (16 * 1024 * 1024)
#define BRIDGE_NOT_READY 100
#define BRIDGE_BAD_ARGUMENT 101
#define BRIDGE_INIT_FAILED 102
#define BRIDGE_IO_FAILED 103
#define BRIDGE_INVALID_XEX 104
#define BRIDGE_DISK_RESTORE_FAILED 105
#ifndef ATTIC_DEBUG_HOOKS
#define BRIDGE_STATE_UNAVAILABLE 106
#endif

static int lifecycle = 0; /* 0 new, 1 running, 2 terminated. */
static int last_error = 0;
static input_template_t input;
static uint8_t rgba[WIDTH * HEIGHT * 4];
static uint8_t palette[256 * 4];
/* Only these private MEMFS names are reachable. Uploaded input is copied and
   never modified. The host retains the original File bytes separately. */
static const char *disk_paths[2] = { "a8-disk-0.atr", "a8-disk-1.atr" };
static int disk_slot = -1;

#ifndef ATTIC_DEBUG_HOOKS
/* Native-owned checkpoint slot. Never exposed to or filled from JS. */
static emulator_state_t state_slot;
static uint8_t state_rgba[WIDTH * HEIGHT * 4];
static uint8_t state_palette[256 * 4];
static int state_valid = 0;
static int xex_loaded = 0;    /* a8_load_xex succeeded since the last invalidation */
static int xex_completed = 0; /* a later CPU frame succeeded with BINLOAD finished */

static void state_invalidate(void)
{
    state_valid = 0;
    xex_loaded = 0;
    xex_completed = 0;
}

/* Live upstream SIO drives are checked directly, not just the host slot. */
static int state_media_clear(void)
{
    int i;
    if (disk_slot >= 0 || BINLOAD_bin_file != NULL ||
        BINLOAD_start_binloading || BINLOAD_loading_basic) return FALSE;
    for (i = 0; i < SIO_MAX_DRIVES; ++i)
        if (SIO_drive_status[i] != SIO_OFF && SIO_drive_status[i] != SIO_NO_DISK)
            return FALSE;
    return TRUE;
}

static int state_eligible(void)
{
    return lifecycle == 1 && xex_loaded && xex_completed && state_media_clear();
}
#endif

static int valid_transfer(const void *bytes, int length)
{
    if (!bytes || length < 0) return FALSE;
#ifdef __EMSCRIPTEN__
    /* A JS caller must not make a transfer run beyond linear memory. */
    if ((uintptr_t)bytes > emscripten_get_heap_size() ||
        (size_t)length > emscripten_get_heap_size() - (uintptr_t)bytes)
        return FALSE;
#endif
    return TRUE;
}

static void convert_frame(void)
{
    const uint8_t *pixels = libatari800_get_screen_ptr();
    int i;
    for (i = 0; i < 256; ++i) {
        palette[i * 4] = Colours_GetR(i);
        palette[i * 4 + 1] = Colours_GetG(i);
        palette[i * 4 + 2] = Colours_GetB(i);
        palette[i * 4 + 3] = 255;
    }
    for (i = 0; i < WIDTH * HEIGHT; ++i)
        memcpy(rgba + i * 4, palette + pixels[i] * 4, 4);
}

int a8_init(int sample_rate)
{
    char rate[12];
    char *argv[] = {"atari800", "-config", "/dev/null", "-atari", "-ntsc",
        "-800-rev", "altirra", "-basic-rev", "altirra", "-basic",
        "-sound", "-audio16", "-nostereo", "-dsprate", rate, NULL};
    if (lifecycle != 0) return last_error = BRIDGE_NOT_READY;
    if (sample_rate < 8192 || sample_rate > 65535)
        return last_error = BRIDGE_BAD_ARGUMENT;
    snprintf(rate, sizeof(rate), "%d", sample_rate);
    /* The library mutates argv while processing its options. */
    if (!libatari800_init(15, argv)) {
        lifecycle = 2;
        return last_error = BRIDGE_INIT_FAILED;
    }
    CFG_save_on_exit = FALSE;
    libatari800_continue_emulation_on_brk(TRUE);
    libatari800_clear_input_array(&input);
    lifecycle = 1;
    convert_frame();
    return last_error = 0;
}

int a8_frame(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    libatari800_error_code = 0;
    libatari800_next_frame(&input);
    convert_frame();
    /* An unset display list is a legitimate boot phase or software choice,
       not a CPU error. Do not skip the frame or synthesize graphics. */
    last_error = libatari800_error_code == LIBATARI800_DLIST_ERROR
        ? 0 : libatari800_error_code;
#ifndef ATTIC_DEBUG_HOOKS
    if (last_error) state_invalidate();
    else if (xex_loaded && !BINLOAD_bin_file && !BINLOAD_start_binloading &&
             !BINLOAD_loading_basic) xex_completed = 1;
#endif
    return last_error;
}

const uint8_t *a8_rgba(void) { return rgba; }
const uint8_t *a8_screen(void) { return lifecycle == 1 ? libatari800_get_screen_ptr() : NULL; }
const uint8_t *a8_palette(void) { return palette; }
const int16_t *a8_audio(void) { return lifecycle == 1 ? (const int16_t *)libatari800_get_sound_buffer() : NULL; }
int a8_audio_samples(void) { return lifecycle == 1 ? libatari800_get_sound_buffer_len() / 2 : 0; }
int a8_sample_rate(void) { return lifecycle == 1 ? libatari800_get_sound_frequency() : 0; }
double a8_fps(void) { return lifecycle == 1 ? libatari800_get_fps() : 0; }
uint8_t *a8_ram(void) { return lifecycle == 1 ? libatari800_get_main_memory_ptr() : NULL; }
int a8_frame_number(void) { return lifecycle == 1 ? libatari800_get_frame_number() : 0; }
int a8_pc(void) { return lifecycle == 1 ? CPU_regPC : 0; }
int a8_last_error(void) { return last_error; }

void a8_key(int ascii, int shift, int control)
{
    input.keychar = ascii > 0 && ascii < 128 ? (uint8_t)ascii : 0;
    input.keycode = 0;
    input.special = 0;
    input.shift = !!shift;
    input.control = !!control;
}

void a8_special(int keycode)
{
    input.keychar = 0;
    input.keycode = 0;
    input.special = 0;
    input.shift = 0;
    input.control = 0;
    /* Raw Atari matrix codes already contain shift/control bits. Raw code 0
       is L, which libatari800 represents through its ASCII path instead. */
    if (keycode == 0) input.keychar = 'l';
    else if (keycode > 0 && keycode <= 255) {
        input.keycode = (uint8_t)keycode;
        input.shift = !!(keycode & 0x40);
        input.control = !!(keycode & 0x80);
    }
    else if (keycode == -5) input.special = 5; /* BREAK only, no host UI commands. */
}

void a8_console(int mask)
{
    input.start = !!(mask & 1);
    input.select = !!(mask & 2);
    input.option = !!(mask & 4);
}

void a8_joystick(int port, int bits)
{
    uint8_t directions = (uint8_t)(bits & 15);
    uint8_t trigger = !!(bits & 16);
    switch (port) {
    case 0: input.joy0 = directions; input.trig0 = trigger; break;
    case 1: input.joy1 = directions; input.trig1 = trigger; break;
    case 2: input.joy2 = directions; input.trig2 = trigger; break;
    case 3: input.joy3 = directions; input.trig3 = trigger; break;
    default: break;
    }
}

void a8_release(void) { libatari800_clear_input_array(&input); }

int a8_reset(int cold)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
#ifndef ATTIC_DEBUG_HOOKS
    state_invalidate();
#endif
    a8_release();
    libatari800_error_code = 0;
    CPU_cim_encountered = 0;
    if (cold) Atari800_Coldstart();
    else Atari800_Warmstart();
    return last_error = 0;
}

static int valid_xex(const uint8_t *bytes, int length)
{
    int offset = 2, segments = 0;
    if (!bytes || length < 7 || length > XEX_MAX_BYTES || bytes[0] != 255 || bytes[1] != 255)
        return FALSE;
    while (offset < length) {
        int start, end, count;
        if (length - offset < 2) return FALSE;
        start = bytes[offset] | bytes[offset + 1] << 8;
        offset += 2;
        if (start == 65535) continue;
        if (length - offset < 2) return FALSE;
        end = bytes[offset] | bytes[offset + 1] << 8;
        offset += 2;
        if (end < start) return FALSE;
        count = end - start + 1;
        if (count > length - offset) return FALSE;
        offset += count;
        ++segments;
    }
    return segments > 0;
}

int a8_load_xex(const uint8_t *bytes, int length)
{
    const char *path = "a8-program.xex";
    FILE *file;
    int result;
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (!valid_xex(bytes, length)) return last_error = BRIDGE_INVALID_XEX;
#ifndef ATTIC_DEBUG_HOOKS
    state_invalidate();
#endif
    file = fopen(path, "wb");
    if (!file) return last_error = BRIDGE_IO_FAILED;
    result = fwrite(bytes, 1, (size_t)length, file) == (size_t)length;
    if (fclose(file) != 0) result = FALSE;
    if (!result) { remove(path); return last_error = BRIDGE_IO_FAILED; }
    a8_release();
    CPU_cim_encountered = 0;
    libatari800_error_code = 0;
    Atari800_disable_basic = TRUE;
    CARTRIDGE_Remove();
    /* This is the upstream OS/SIO boot loader with genuine INIT/RUN vectors.
       Do not write program bytes into RAM or jump directly to a RUN address. */
    result = BINLOAD_Loader(path);
    remove(path); /* The loader retains its open FILE until loading completes. */
#ifndef ATTIC_DEBUG_HOOKS
    xex_loaded = result ? 1 : 0;
#endif
    return last_error = result ? 0 : BRIDGE_IO_FAILED;
}

int a8_loading(void) { return BINLOAD_bin_file != NULL || BINLOAD_start_binloading; }

/* Accept only complete ATR geometry the upstream SIO implementation supports.
   Double density supports logical 128-byte boot sectors and upstream's
   physical/SIO2PC 256-byte boot conventions. Sector numbers are 16-bit. */
static int valid_atr(const uint8_t *bytes, int length)
{
    uint32_t paragraphs, payload, sectors;
    int sector_size;
    if (length < 400 || length > ATR_MAX_BYTES || !valid_transfer(bytes, length) ||
        bytes[0] != 0x96 || bytes[1] != 0x02) return FALSE;
    payload = (uint32_t)length - 16u;
    paragraphs = (uint32_t)bytes[2] | (uint32_t)bytes[3] << 8 |
        (uint32_t)bytes[6] << 16 | (uint32_t)bytes[7] << 24;
    if (payload % 16u || paragraphs != payload / 16u) return FALSE;
    sector_size = bytes[4] | bytes[5] << 8;
    if (sector_size == 128) {
        if (payload % 128u) return FALSE;
        sectors = payload / 128u;
    }
    else if (sector_size == 256) {
        if (payload % 256u == 128u)
            sectors = 3u + (payload - 384u) / 256u;
        else if (payload % 256u == 0 && payload >= 768u)
            sectors = payload / 256u;
        else return FALSE;
    }
    else return FALSE;
    return sectors >= 3u && sectors <= 65535u;
}

int a8_mount_atr(const uint8_t *bytes, int length, int writable, int boot, int basic_enabled)
{
    FILE *file;
    int result, slot, old_writable;
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if ((writable != 0 && writable != 1) || (boot != 0 && boot != 1) ||
        (basic_enabled != 0 && basic_enabled != 1) || !valid_atr(bytes, length))
        return last_error = BRIDGE_BAD_ARGUMENT;
#ifndef ATTIC_DEBUG_HOOKS
    state_invalidate(); /* Conservative: any mount attempt may disturb media. */
#endif
    /* fflush(NULL) includes the FILE private to upstream sio.c. This keeps
       upstream unmodified and flushes it without moving its file position. */
    if (fflush(NULL) != 0) return last_error = BRIDGE_IO_FAILED;
    slot = disk_slot == 0 ? 1 : 0;
    file = fopen(disk_paths[slot], "wb");
    if (!file) return last_error = BRIDGE_IO_FAILED;
    result = fwrite(bytes, 1, (size_t)length, file) == (size_t)length;
    if (fclose(file) != 0) result = FALSE;
    if (!result) { remove(disk_paths[slot]); return last_error = BRIDGE_IO_FAILED; }
    /* SIO_Mount dismounts first, even on failure. Preflight a candidate on an
       unexposed, otherwise unused drive before touching D1 or CPU state. */
    result = SIO_Mount(8, disk_paths[slot], !writable);
    SIO_DisableDrive(8);
    if (!result) { remove(disk_paths[slot]); return last_error = BRIDGE_IO_FAILED; }
    old_writable = SIO_drive_status[0] == SIO_READ_WRITE;
    if (!SIO_Mount(1, disk_paths[slot], !writable)) {
        result = disk_slot < 0 || SIO_Mount(1, disk_paths[disk_slot], !old_writable);
        remove(disk_paths[slot]);
        /* On an exceptional rollback failure keep the old path/bytes for
           a8_disk_copy, and report it distinctly. Never discard those bytes. */
        return last_error = result ? BRIDGE_IO_FAILED : BRIDGE_DISK_RESTORE_FAILED;
    }
    if (disk_slot >= 0) remove(disk_paths[disk_slot]);
    disk_slot = slot;
    if (!boot) return last_error = 0;
    if (BINLOAD_bin_file) { fclose(BINLOAD_bin_file); BINLOAD_bin_file = NULL; }
    BINLOAD_start_binloading = FALSE;
    BINLOAD_loading_basic = 0;
    Atari800_disable_basic = !basic_enabled;
    CARTRIDGE_Remove();
    return a8_reset(TRUE);
}

int a8_load_atr(const uint8_t *bytes, int length)
{
    return a8_mount_atr(bytes, length, FALSE, TRUE, FALSE);
}

/* Open a separate read stream after flushing upstream's current mounted FILE.
   Do not seek/read that mounted stream, remount, reset, or advance a frame.
   Formatting may replace the file and change its size: always measure anew. */
static FILE *disk_snapshot_file(int *length)
{
    FILE *file;
    long size;
    *length = 0;
    if (lifecycle != 1) { *length = -(last_error = BRIDGE_NOT_READY); return NULL; }
    if (disk_slot < 0) { last_error = 0; return NULL; }
    if (fflush(NULL) != 0) { *length = -(last_error = BRIDGE_IO_FAILED); return NULL; }
    file = fopen(disk_paths[disk_slot], "rb");
    if (!file) { *length = -(last_error = BRIDGE_IO_FAILED); return NULL; }
    if (fseek(file, 0, SEEK_END) != 0 || (size = ftell(file)) < 16 ||
        size > ATR_MAX_BYTES || fseek(file, 0, SEEK_SET) != 0) {
        fclose(file);
        *length = -(last_error = BRIDGE_IO_FAILED);
        return NULL;
    }
    *length = (int)size;
    return file;
}

int a8_disk_size(void)
{
    int length;
    FILE *file = disk_snapshot_file(&length);
    if (!file) return length;
    if (fclose(file) != 0) return -(last_error = BRIDGE_IO_FAILED);
    last_error = 0;
    return length;
}

int a8_disk_copy(uint8_t *bytes, int capacity)
{
    int length, result;
    FILE *file = disk_snapshot_file(&length);
    if (!file) return length;
    if (capacity < length || !valid_transfer(bytes, capacity)) {
        fclose(file);
        return -(last_error = BRIDGE_BAD_ARGUMENT);
    }
    result = fread(bytes, 1, (size_t)length, file) == (size_t)length;
    /* No frames run in this synchronous operation: a changing/longer file
       means I/O failure, never a successful partial or stale export. */
    if (fgetc(file) != EOF || ferror(file)) result = FALSE;
    if (fclose(file) != 0) result = FALSE;
    if (!result) return -(last_error = BRIDGE_IO_FAILED);
    last_error = 0;
    return length;
}

int a8_disk_writable(void)
{
    if (lifecycle != 1) return -(last_error = BRIDGE_NOT_READY);
    last_error = 0;
    return disk_slot >= 0 && SIO_drive_status[0] == SIO_READ_WRITE;
}

int a8_eject_disk(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
#ifndef ATTIC_DEBUG_HOOKS
    state_invalidate();
#endif
    if (fflush(NULL) != 0) return last_error = BRIDGE_IO_FAILED;
    SIO_Dismount(1);
    if (disk_slot >= 0) remove(disk_paths[disk_slot]);
    disk_slot = -1;
    return last_error = 0;
}

#ifndef ATTIC_DEBUG_HOOKS
int a8_state_available(void)
{
    /* Feature eligibility only; slot occupancy is checked by restore. */
    return state_eligible() ? 1 : 0;
}

int a8_save_state(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (!state_eligible()) {
        state_invalidate();
        return last_error = BRIDGE_STATE_UNAVAILABLE;
    }
    state_valid = 0; /* A partial write must never be restorable. */
    memset(&state_slot, 0, sizeof(state_slot));
    libatari800_get_current_state(&state_slot);
    memcpy(state_rgba, rgba, sizeof(rgba));
    memcpy(state_palette, palette, sizeof(palette));
    state_valid = 1;
    return last_error = 0;
}

int a8_restore_state(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (!state_eligible()) {
        state_invalidate();
        return last_error = BRIDGE_STATE_UNAVAILABLE;
    }
    /* Eligible but nothing saved yet: keep eligibility so a first save works. */
    if (!state_valid) return last_error = BRIDGE_STATE_UNAVAILABLE;
    a8_release();
    libatari800_error_code = 0;
    CPU_cim_encountered = 0;
    libatari800_restore_state(&state_slot);
    /* No frame runs. Show the exact saved pixels without writing to the
       upstream screen buffer, whose pointer is exposed read-only. */
    memcpy(rgba, state_rgba, sizeof(rgba));
    memcpy(palette, state_palette, sizeof(palette));
    return last_error = 0;
}

void a8_clear_state(void)
{
    state_valid = 0; /* Keeps XEX eligibility so a later save is possible. */
}
#endif

void a8_shutdown(void)
{
#ifndef ATTIC_DEBUG_HOOKS
    state_invalidate();
#endif
    if (lifecycle == 1) {
        a8_release();
        if (BINLOAD_bin_file) { fclose(BINLOAD_bin_file); BINLOAD_bin_file = NULL; }
        libatari800_exit();
        remove(disk_paths[0]);
        remove(disk_paths[1]);
        disk_slot = -1;
        lifecycle = 2;
    }
}
