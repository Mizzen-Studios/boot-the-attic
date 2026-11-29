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
#include <stdlib.h>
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

#ifdef ATTIC_MOUNTED_SIO_PROBE
/* Opt-in hooks supplied by the patched sio.c. Mounted-disk checkpoints are
   only offered when this macro is defined. */
int attic_a8_sio_quiet(void);
int attic_a8_sio_d1_io_result(void);
void attic_a8_sio_set_d1_io_result(int result);
extern int SIO_last_op;
extern int SIO_last_op_time;
extern int SIO_last_drive;
extern int SIO_last_sector;
#endif

/* D1 last I/O result (SIO $53) and disk LED fields, preserved together. */
struct sio_io {
    int result;
    int op;
    int time;
    int drive;
    int sector;
};

static void capture_io(struct sio_io *io)
{
    memset(io, 0, sizeof(*io));
#ifdef ATTIC_MOUNTED_SIO_PROBE
    io->result = attic_a8_sio_d1_io_result();
    io->op = SIO_last_op;
    io->time = SIO_last_op_time;
    io->drive = SIO_last_drive;
    io->sector = SIO_last_sector;
#endif
}

static void apply_io(const struct sio_io *io)
{
#ifdef ATTIC_MOUNTED_SIO_PROBE
    attic_a8_sio_set_d1_io_result(io->result);
    SIO_last_op = io->op;
    SIO_last_op_time = io->time;
    SIO_last_drive = io->drive;
    SIO_last_sector = io->sector;
#else
    (void)io;
#endif
}

/* TRUE only while a mounted D1 exists and raw serial traffic is not idle.
   This is a temporary condition: callers must not modify any state. */
static int sio_busy(int has_disk)
{
#ifdef ATTIC_MOUNTED_SIO_PROBE
    return has_disk && !attic_a8_sio_quiet();
#else
    (void)has_disk;
    return FALSE;
#endif
}

static int lifecycle = 0; /* 0 new, 1 running, 2 terminated. */
static int last_error = 0;
static input_template_t input;
static uint8_t rgba[WIDTH * HEIGHT * 4];
static uint8_t palette[256 * 4];
/* Only these private MEMFS names are reachable. Uploaded input is copied and
   never modified. The host retains the original File bytes separately. */
static const char *disk_paths[2] = { "a8-disk-0.atr", "a8-disk-1.atr" };
static int disk_slot = -1;

/* Uncertain disk restore (105): every operation except export and shutdown is
   refused until the host stops the emulator. The verified pre-restore bytes
   are retained in memory (when known) and served by a8_disk_size/copy. The
   original writable mode is kept apart from the unreliable live drive status. */
static int recovery_pending = 0;
static int recovery_writable = 0;
static int recovery_length = 0;
static uint8_t *recovery_bytes = NULL;

/* Mount a candidate on D8 only when D8 is idle, then put D8 back into exactly
   its original idle status. Returns TRUE only if mount succeeded and the
   original status was restored. *status receives the status seen after mount. */
static int preflight_mount(const char *path, int readonly, int *status)
{
    int original = SIO_drive_status[7], ok;
    if (status) *status = -1;
    if (original != SIO_OFF && original != SIO_NO_DISK) return FALSE;
    ok = SIO_Mount(8, path, readonly);
    if (status) *status = SIO_drive_status[7];
    if (original == SIO_NO_DISK) SIO_Dismount(8);
    else SIO_DisableDrive(8);
    return ok && SIO_drive_status[7] == original;
}

#ifndef ATTIC_DEBUG_HOOKS
/* Native-owned checkpoint slot. Never exposed to or filled from JS. */
static emulator_state_t state_slot;
static uint8_t state_rgba[WIDTH * HEIGHT * 4];
static uint8_t state_palette[256 * 4];
static int state_valid = 0;
static int xex_loaded = 0;    /* a8_load_xex succeeded since the last invalidation */
static int xex_completed = 0; /* a later CPU frame succeeded with BINLOAD finished */

/* Optional D1 companion to the native serializer (prototype). Owns `bytes`. */
static struct {
    int present;     /* a private bridge D1 ATR was mounted at capture */
    int slot;        /* disk_slot at capture (must be stable) */
    int status;      /* SIO_READ_ONLY or SIO_READ_WRITE of D1 */
    int sectorsize;  /* SIO_format_sectorsize[0], pending PERCOM */
    int sectorcount; /* SIO_format_sectorcount[0], pending PERCOM */
    struct sio_io io; /* D1 last I/O result and disk LED fields */
    int length;
    uint8_t *bytes;
} disk_state;
/* Independent ATR bootstrap. Set only by a cold start while a private D1 ATR is
   mounted (the OS boots D1 then). The checkpoint becomes eligible after
   BOOT_SETTLE_FRAMES successful frames, the same 180-frame (3 s NTSC) budget
   the Altirra OS boot tests use. This is a conservative minimum, not proof that
   an arbitrary boot program finished. SIO patching makes each disk transfer
   atomic, and the raw-SIO quiet guard still applies at every save/restore.
   BASIC-enabled boots need the latched live Ready proof (see basic_ready_proof). */
#define BOOT_SETTLE_FRAMES 180
static int boot_pending = 0;
static int boot_frames = 0;
static const char *backup_path = "a8-disk-backup.atr";
static const char *staged_path = "a8-disk-restore.atr";

/* BASIC-enabled lineage. basic_pending is set only by a cold start (the
   initial a8_init start, or a cold reset/boot mount) with BASIC enabled and no
   XEX/cartridge. basic_ready latches at a frame boundary once the settle budget
   passed AND a live BASIC-Ready proof holds (see basic_ready_proof). Any
   invalidation, XEX load, eject, failed mount or reset clears it, so a warm
   start or an unproven boot is never eligible. */
#define BASIC_SETTLE_FRAMES 180
static int basic_pending = 0;
static int basic_frames = 0;
static int basic_ready = 0;

/* Fingerprint of the CPU-visible BASIC window ($A000-$BFFF) and mode. Native
   restore must reproduce it exactly or the restore is treated as failed. */
struct basic_fp {
    int enabled;
    uint32_t hash;
};
static struct basic_fp basic_saved;

static void basic_capture(struct basic_fp *fp)
{
    memset(fp, 0, sizeof(*fp));
    fp->enabled = !Atari800_disable_basic;
    if (fp->enabled) {
        uint32_t h = 2166136261u;
        int a;
        for (a = 0xa000; a < 0xc000; ++a)
            h = (h ^ MEMORY_dGetByte(a)) * 16777619u;
        fp->hash = h;
    }
}

static int basic_same(const struct basic_fp *want)
{
    struct basic_fp now;
    basic_capture(&now);
    return now.enabled == want->enabled && now.hash == want->hash;
}

/* Screen-editor text contains READY (case-insensitive, internal codes). */
static int screen_has_ready(const uint8_t *r)
{
    static const char word[] = "READY";
    int base = r[0x58] | r[0x59] << 8, i, j;
    if (base < 0x100 || base > 0xc000 - 960) return FALSE;
    for (i = 0; i + 5 <= 960; ++i) {
        for (j = 0; j < 5; ++j) {
            int v = r[base + i + j] & 127;
            int c = v < 64 ? v + 32 : v < 96 ? v - 64 : v;
            if (c >= 'a' && c <= 'z') c -= 32;
            if (c != word[j]) break;
        }
        if (j == 5) return TRUE;
    }
    return FALSE;
}

/* Live proof that BASIC is sitting at its Ready prompt: BASIC mapped and
   unmodified machine type, no loader/cartridge, serial idle, PC in OS ROM
   (editor/keyboard wait), sane BASIC memory pointers and Ready on screen. */
static int basic_ready_proof(int has_disk)
{
    const uint8_t *r = libatari800_get_main_memory_ptr();
    int lomem, memtop, i;
    if (!r || Atari800_disable_basic) return FALSE;
    if (BINLOAD_bin_file != NULL || BINLOAD_start_binloading || BINLOAD_loading_basic)
        return FALSE;
    if (CARTRIDGE_main.type != CARTRIDGE_NONE) return FALSE;
    if (sio_busy(has_disk)) return FALSE;
    if (CPU_regPC < 0xd800) return FALSE;
    lomem = r[0x80] | r[0x81] << 8;
    memtop = r[0x90] | r[0x91] << 8;
    if (lomem < 0x0700 || memtop <= lomem || memtop > 0xc000) return FALSE;
    for (i = 0x82; i <= 0x8e; i += 2) {
        int p = r[i] | r[i + 1] << 8;
        if (p < lomem - 1 || p > memtop) return FALSE;
    }
    return screen_has_ready(r);
}

static void state_invalidate(void)
{
    state_valid = 0;
    xex_loaded = 0;
    xex_completed = 0;
    boot_pending = 0;
    boot_frames = 0;
    basic_pending = 0;
    basic_frames = 0;
    basic_ready = 0;
    memset(&basic_saved, 0, sizeof(basic_saved));
    free(disk_state.bytes);
    memset(&disk_state, 0, sizeof(disk_state));
}

static int other_drives_idle(void)
{
    int i;
    for (i = 1; i < SIO_MAX_DRIVES; ++i)
        if (SIO_drive_status[i] != SIO_OFF && SIO_drive_status[i] != SIO_NO_DISK)
            return FALSE;
    return TRUE;
}

/* D1 is the bridge's private mount: exact status, exact private basename. */
static int d1_identity_ok(int status)
{
    return disk_slot >= 0 && SIO_drive_status[0] == status &&
        strcmp(SIO_filename[0], disk_paths[disk_slot]) == 0;
}

/* Live upstream SIO drives are checked directly, not just the host slot.
   Either no disk anywhere, or one private D1 ATR. With BASIC disabled the ATR
   boot lineage applies. With BASIC enabled only the latched Ready proof does:
   boot timing alone is never accepted, and restore verifies the BASIC window. */
static int state_media_clear(void)
{
    int i;
    if (BINLOAD_bin_file != NULL || BINLOAD_start_binloading || BINLOAD_loading_basic)
        return FALSE;
    if (disk_slot >= 0) {
        int status = SIO_drive_status[0];
#ifndef ATTIC_MOUNTED_SIO_PROBE
        return FALSE; /* Mounted checkpoints need the opt-in SIO hooks. */
#endif
        /* BASIC-enabled D1 needs the proven Ready lineage, never boot timing. */
        return (Atari800_disable_basic || basic_ready) &&
            (status == SIO_READ_ONLY || status == SIO_READ_WRITE) &&
            d1_identity_ok(status) && other_drives_idle();
    }
    for (i = 0; i < SIO_MAX_DRIVES; ++i)
        if (SIO_drive_status[i] != SIO_OFF && SIO_drive_status[i] != SIO_NO_DISK)
            return FALSE;
    return TRUE;
}

static int state_eligible(void)
{
    int lineage;
    if (Atari800_disable_basic)
        lineage = (xex_loaded && xex_completed) ||
            (boot_pending && disk_slot >= 0 && boot_frames >= BOOT_SETTLE_FRAMES);
    else /* BASIC mapped: only the latched Ready lineage on a plain machine. */
        lineage = basic_ready && !xex_loaded && !BINLOAD_loading_basic &&
            CARTRIDGE_main.type == CARTRIDGE_NONE;
    return lifecycle == 1 && lineage && state_media_clear();
}

/* Exact comparison of a MEMFS file with a buffer. */
static int file_matches(const char *path, const uint8_t *bytes, int length)
{
    uint8_t chunk[4096];
    FILE *file = fopen(path, "rb");
    int offset = 0, ok = TRUE;
    if (!file) return FALSE;
    while (offset < length && ok) {
        size_t want = (size_t)(length - offset) < sizeof(chunk) ? (size_t)(length - offset) : sizeof(chunk);
        if (fread(chunk, 1, want, file) != want || memcmp(chunk, bytes + offset, want)) ok = FALSE;
        offset += (int)want;
    }
    if (ok && (fgetc(file) != EOF || ferror(file))) ok = FALSE;
    if (fclose(file) != 0) ok = FALSE;
    return ok;
}

/* Write then read back and compare. The caller removes the file on failure. */
static int write_verified(const char *path, const uint8_t *bytes, int length)
{
    FILE *file = fopen(path, "wb");
    int ok;
    if (!file) return FALSE;
    ok = fwrite(bytes, 1, (size_t)length, file) == (size_t)length;
    if (fclose(file) != 0) ok = FALSE;
    return ok && file_matches(path, bytes, length);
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
#ifndef ATTIC_DEBUG_HOOKS
    /* The initial start is a cold start with BASIC enabled and no media. */
    basic_pending = !Atari800_disable_basic;
    basic_frames = 0;
#endif
    convert_frame();
    return last_error = 0;
}

int a8_frame(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (recovery_pending) return last_error = BRIDGE_DISK_RESTORE_FAILED;
    libatari800_error_code = 0;
    libatari800_next_frame(&input);
    convert_frame();
    /* An unset display list is a legitimate boot phase or software choice,
       not a CPU error. Do not skip the frame or synthesize graphics. */
    last_error = libatari800_error_code == LIBATARI800_DLIST_ERROR
        ? 0 : libatari800_error_code;
#ifndef ATTIC_DEBUG_HOOKS
    if (last_error) state_invalidate();
    else {
        if (xex_loaded && !BINLOAD_bin_file && !BINLOAD_start_binloading &&
            !BINLOAD_loading_basic) xex_completed = 1;
        if (boot_pending && boot_frames < BOOT_SETTLE_FRAMES) ++boot_frames;
        if (basic_pending && !basic_ready) {
            if (Atari800_disable_basic) basic_pending = 0;
            else {
                if (basic_frames < BASIC_SETTLE_FRAMES) ++basic_frames;
                if (basic_frames >= BASIC_SETTLE_FRAMES && basic_ready_proof(disk_slot >= 0)) {
                    basic_ready = 1;
                    basic_pending = 0;
                }
            }
        }
    }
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
    if (recovery_pending) return last_error = BRIDGE_DISK_RESTORE_FAILED;
#ifndef ATTIC_DEBUG_HOOKS
    state_invalidate();
#endif
    a8_release();
    libatari800_error_code = 0;
    CPU_cim_encountered = 0;
    if (cold) Atari800_Coldstart();
    else Atari800_Warmstart();
#ifndef ATTIC_DEBUG_HOOKS
    /* A cold start with a mounted D1 boots that disk. Warm starts do not. */
    boot_pending = cold && disk_slot >= 0;
    boot_frames = 0;
    basic_pending = cold && !Atari800_disable_basic && !BINLOAD_bin_file &&
        !BINLOAD_start_binloading && !BINLOAD_loading_basic &&
        CARTRIDGE_main.type == CARTRIDGE_NONE;
    basic_frames = 0;
#endif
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
    if (recovery_pending) return last_error = BRIDGE_DISK_RESTORE_FAILED;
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
    int result, slot, old_writable, old_status, old_size, old_count;
    struct sio_io old_io;
#ifndef ATTIC_DEBUG_HOOKS
    int keep_xex = 0, keep_basic = 0;
#endif
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (recovery_pending) return last_error = BRIDGE_DISK_RESTORE_FAILED;
    if ((writable != 0 && writable != 1) || (boot != 0 && boot != 1) ||
        (basic_enabled != 0 && basic_enabled != 1) || !valid_atr(bytes, length))
        return last_error = BRIDGE_BAD_ARGUMENT;
#ifndef ATTIC_DEBUG_HOOKS
    /* A non-boot mount leaves the CPU untouched, so a completed XEX stays the
       machine's lineage if raw serial traffic is idle. A failed mount, or any
       boot mount, still invalidates everything below. */
    keep_xex = !boot && xex_loaded && xex_completed && !sio_busy(TRUE);
    keep_basic = !boot && basic_ready && !Atari800_disable_basic && !sio_busy(TRUE);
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
    result = preflight_mount(disk_paths[slot], !writable, NULL);
    if (!result) { remove(disk_paths[slot]); return last_error = BRIDGE_IO_FAILED; }
    old_status = SIO_drive_status[0];
    old_writable = old_status == SIO_READ_WRITE;
    old_size = SIO_format_sectorsize[0];
    old_count = SIO_format_sectorcount[0];
    capture_io(&old_io);
    if (!SIO_Mount(1, disk_paths[slot], !writable)) {
        result = disk_slot < 0;
        if (!result) {
            /* Rollback counts only if status, path and PERCOM are verified. */
            result = SIO_Mount(1, disk_paths[disk_slot], !old_writable) &&
                SIO_drive_status[0] == old_status &&
                strcmp(SIO_filename[0], disk_paths[disk_slot]) == 0;
            if (result) {
                SIO_format_sectorsize[0] = old_size;
                SIO_format_sectorcount[0] = old_count;
                apply_io(&old_io);
            }
        }
        remove(disk_paths[slot]);
        /* Legacy behavior: on an exceptional rollback failure keep the old
           path (still readable via a8_disk_copy) and report 105. Do not set
           the checkpoint recovery lock: D1 may be unmounted, a8_disk_writable
           reports the live status, and the caller may still eject. */
        return last_error = result ? BRIDGE_IO_FAILED : BRIDGE_DISK_RESTORE_FAILED;
    }
    if (disk_slot >= 0) remove(disk_paths[disk_slot]);
    disk_slot = slot;
    if (!boot) {
#ifndef ATTIC_DEBUG_HOOKS
        if (keep_xex) { xex_loaded = 1; xex_completed = 1; }
        if (keep_basic) basic_ready = 1;
#endif
        return last_error = 0;
    }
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
    FILE *file;
    if (lifecycle == 1 && recovery_bytes) { last_error = 0; return recovery_length; }
    file = disk_snapshot_file(&length);
    if (!file) return length;
    if (fclose(file) != 0) return -(last_error = BRIDGE_IO_FAILED);
    last_error = 0;
    return length;
}

int a8_disk_copy(uint8_t *bytes, int capacity)
{
    int length, result;
    FILE *file;
    if (lifecycle == 1 && recovery_bytes) {
        /* Verified pre-restore bytes; independent of the live file/flush. */
        if (capacity < recovery_length || !valid_transfer(bytes, capacity))
            return -(last_error = BRIDGE_BAD_ARGUMENT);
        memcpy(bytes, recovery_bytes, (size_t)recovery_length);
        last_error = 0;
        return recovery_length;
    }
    file = disk_snapshot_file(&length);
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
    if (recovery_pending) return recovery_writable; /* original mode, not live status */
    return disk_slot >= 0 && SIO_drive_status[0] == SIO_READ_WRITE;
}

int a8_eject_disk(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (recovery_pending) return last_error = BRIDGE_DISK_RESTORE_FAILED;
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
    /* Structural eligibility only. Slot occupancy is checked by restore and
       temporary raw SIO traffic is not considered: save/restore refuse that
       with 106 before touching any state, so a stable UI can tell a temporary
       106 from an invalidated or unsupported checkpoint. */
    return !recovery_pending && state_eligible() ? 1 : 0;
}

int a8_save_state(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (recovery_pending) return last_error = BRIDGE_DISK_RESTORE_FAILED;
    /* Raw serial traffic in flight is temporary: touch nothing, keep any
       existing eligible snapshot. */
    if (sio_busy(disk_slot >= 0)) return last_error = BRIDGE_STATE_UNAVAILABLE;
    if (!state_eligible()) {
        state_invalidate();
        return last_error = BRIDGE_STATE_UNAVAILABLE;
    }
    state_valid = 0; /* A partial write must never be restorable. */
    free(disk_state.bytes);
    memset(&disk_state, 0, sizeof(disk_state));
    if (disk_slot >= 0) {
        /* Capture D1 first: nothing here touches CPU/SIO state. */
        int status = SIO_drive_status[0], length = a8_disk_size();
        uint8_t *bytes;
        if (length <= 0) return last_error = length < 0 ? -length : BRIDGE_IO_FAILED;
        bytes = (uint8_t *)malloc((size_t)length);
        if (!bytes) return last_error = BRIDGE_IO_FAILED;
        if (a8_disk_copy(bytes, length) != length || !d1_identity_ok(status) ||
            a8_disk_size() != length) {
            free(bytes);
            return last_error = BRIDGE_IO_FAILED;
        }
        disk_state.present = 1;
        disk_state.slot = disk_slot;
        disk_state.status = status;
        disk_state.sectorsize = SIO_format_sectorsize[0];
        disk_state.sectorcount = SIO_format_sectorcount[0];
        capture_io(&disk_state.io);
        disk_state.length = length;
        disk_state.bytes = bytes;
    }
    memset(&state_slot, 0, sizeof(state_slot));
    libatari800_get_current_state(&state_slot);
    basic_capture(&basic_saved);
    memcpy(state_rgba, rgba, sizeof(rgba));
    memcpy(state_palette, palette, sizeof(palette));
    state_valid = 1;
    return last_error = 0;
}

/* Transactional restore with a D1 companion. Primary algorithm:
   1 verify identity/eligibility; 2 copy current D1 bytes, current native
   state, PERCOM; 3 stage backup and replacement files, read both back,
   preflight-mount the replacement on an unexposed drive; (no CPU changes up
   to here) 4 dismount D1, rename the replacement over the private path;
   5 native restore (SIO_StateRead remounts); 6 validate status/path/bytes and
   only then reapply saved PERCOM; 7 on failure put the old bytes back and
   restore the pre-restore native state, re-verify, reapply old PERCOM. */
static int restore_with_disk(void)
{
    uint8_t *cur = NULL;
    emulator_state_t *roll = NULL;
    const char *path;
    int cur_len, cur_status, cur_size, cur_count, result = BRIDGE_IO_FAILED, ok, pf_status;
    struct sio_io cur_io;
    struct basic_fp cur_fp;
    if (recovery_pending) return BRIDGE_DISK_RESTORE_FAILED;
    if (sio_busy(TRUE)) return BRIDGE_STATE_UNAVAILABLE; /* temporary: touch nothing */
    if (!disk_state.present || disk_state.slot != disk_slot ||
        basic_saved.enabled != !Atari800_disable_basic ||
        !d1_identity_ok(disk_state.status)) {
        state_invalidate();
        return BRIDGE_STATE_UNAVAILABLE;
    }
    path = disk_paths[disk_slot];
    cur_status = SIO_drive_status[0];
    cur_size = SIO_format_sectorsize[0];
    cur_count = SIO_format_sectorcount[0];
    capture_io(&cur_io);
    basic_capture(&cur_fp);
    if (fflush(NULL) != 0) return BRIDGE_IO_FAILED;
    cur_len = a8_disk_size();
    if (cur_len <= 0) return cur_len < 0 ? -cur_len : BRIDGE_IO_FAILED;
    cur = (uint8_t *)malloc((size_t)cur_len);
    roll = (emulator_state_t *)malloc(sizeof(*roll));
    if (!cur || !roll || a8_disk_copy(cur, cur_len) != cur_len) goto unchanged;
    memset(roll, 0, sizeof(*roll));
    libatari800_get_current_state(roll);
    /* Staging. Failure here leaves CPU, SIO and the disk file untouched. */
    if (!write_verified(backup_path, cur, cur_len) ||
        !write_verified(staged_path, disk_state.bytes, disk_state.length)) goto unchanged;
    ok = preflight_mount(staged_path, disk_state.status == SIO_READ_ONLY, &pf_status);
    if (ok && pf_status != disk_state.status) ok = FALSE;
    if (!ok || !other_drives_idle() || !d1_identity_ok(cur_status)) goto unchanged;
    /* Commit. */
    a8_release();
    libatari800_error_code = 0;
    CPU_cim_encountered = 0;
    SIO_Dismount(1);
    if (rename(staged_path, path) != 0) {
        /* The old file was not touched; remount it and verify. */
        if (SIO_Mount(1, path, cur_status == SIO_READ_ONLY) &&
            d1_identity_ok(cur_status) && fflush(NULL) == 0 && file_matches(path, cur, cur_len)) {
            SIO_format_sectorsize[0] = cur_size;
            SIO_format_sectorcount[0] = cur_count;
            apply_io(&cur_io);
            goto unchanged;
        }
        goto uncertain;
    }
    libatari800_restore_state(&state_slot);
    if (d1_identity_ok(disk_state.status) && other_drives_idle() && basic_same(&basic_saved) &&
        fflush(NULL) == 0 && file_matches(path, disk_state.bytes, disk_state.length)) {
        SIO_format_sectorsize[0] = disk_state.sectorsize;
        SIO_format_sectorcount[0] = disk_state.sectorcount;
        apply_io(&disk_state.io); /* only after remount/PERCOM are verified */
        memcpy(rgba, state_rgba, sizeof(rgba));
        memcpy(palette, state_palette, sizeof(palette));
        remove(backup_path);
        result = 0;
        goto done;
    }
    /* Roll back: old bytes first, then the old native state (remounts D1). */
    SIO_Dismount(1);
    if (write_verified(path, cur, cur_len)) {
        libatari800_error_code = 0;
        CPU_cim_encountered = 0;
        libatari800_restore_state(roll);
        if (d1_identity_ok(cur_status) && other_drives_idle() && basic_same(&cur_fp) &&
            fflush(NULL) == 0 && file_matches(path, cur, cur_len)) {
            SIO_format_sectorsize[0] = cur_size;
            SIO_format_sectorcount[0] = cur_count;
            apply_io(&cur_io); /* rollback keeps the current result */
            goto unchanged;
        }
    }
uncertain:
    /* Execution and/or disk could not be proven intact. Keep the backup file
       and retain the verified pre-restore bytes for export without relying on
       another flush. Operations stay blocked until shutdown. */
    recovery_pending = 1;
    recovery_writable = cur_status == SIO_READ_WRITE;
    free(recovery_bytes);
    recovery_bytes = cur;
    recovery_length = cur_len;
    cur = NULL;
    state_invalidate();
    result = BRIDGE_DISK_RESTORE_FAILED;
    goto done;
unchanged:
    remove(staged_path);
    remove(backup_path);
    result = BRIDGE_IO_FAILED;
done:
    free(cur);
    free(roll);
    return result;
}

int a8_restore_state(void)
{
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (recovery_pending) return last_error = BRIDGE_DISK_RESTORE_FAILED;
    if (sio_busy(disk_slot >= 0)) return last_error = BRIDGE_STATE_UNAVAILABLE;
    if (!state_eligible()) {
        state_invalidate();
        return last_error = BRIDGE_STATE_UNAVAILABLE;
    }
    /* Eligible but nothing saved yet: keep eligibility so a first save works. */
    if (!state_valid) return last_error = BRIDGE_STATE_UNAVAILABLE;
    if (disk_state.present != (disk_slot >= 0)) {
        state_invalidate();
        return last_error = BRIDGE_STATE_UNAVAILABLE;
    }
    if (disk_state.present) return last_error = restore_with_disk();
    if (basic_saved.enabled != !Atari800_disable_basic) {
        state_invalidate();
        return last_error = BRIDGE_STATE_UNAVAILABLE;
    }
    if (basic_saved.enabled) {
        /* BASIC-enabled standalone: verify the banked BASIC window after the
           native restore, otherwise roll back to the pre-restore state. */
        struct basic_fp cur_fp;
        emulator_state_t *roll = (emulator_state_t *)malloc(sizeof(*roll));
        if (!roll) return last_error = BRIDGE_STATE_UNAVAILABLE; /* nothing touched */
        basic_capture(&cur_fp);
        memset(roll, 0, sizeof(*roll));
        libatari800_get_current_state(roll);
        a8_release();
        libatari800_error_code = 0;
        CPU_cim_encountered = 0;
        libatari800_restore_state(&state_slot);
        if (basic_same(&basic_saved)) {
            free(roll);
            memcpy(rgba, state_rgba, sizeof(rgba));
            memcpy(palette, state_palette, sizeof(palette));
            return last_error = 0;
        }
        libatari800_restore_state(roll);
        free(roll);
        if (basic_same(&cur_fp)) {
            state_invalidate();
            return last_error = BRIDGE_STATE_UNAVAILABLE;
        }
        recovery_pending = 1; /* execution could not be proven intact */
        recovery_writable = 0;
        state_invalidate();
        return last_error = BRIDGE_DISK_RESTORE_FAILED;
    }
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
    free(disk_state.bytes);
    memset(&disk_state, 0, sizeof(disk_state));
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
        free(recovery_bytes);
        recovery_bytes = NULL;
        recovery_length = 0;
#ifndef ATTIC_DEBUG_HOOKS
        /* An uncertain restore leaves the only recovery copy in place. */
        if (!recovery_pending) { remove(backup_path); remove(staged_path); }
#endif
        lifecycle = 2;
    }
}
