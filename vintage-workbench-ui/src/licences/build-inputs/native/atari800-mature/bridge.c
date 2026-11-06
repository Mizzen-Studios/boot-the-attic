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

#if defined(HAVE_DOWNLOAD) || defined(NETSIO) || defined(R_IO_DEVICE)
#error "Browser build must not include ROM downloading or host networking"
#endif
#ifndef EMUOS_ALTIRRA
#error "Browser build requires redistributable replacement firmware"
#endif

#define WIDTH 384
#define HEIGHT 240
#define XEX_MAX_BYTES (2 * 1024 * 1024)
#define BRIDGE_NOT_READY 100
#define BRIDGE_BAD_ARGUMENT 101
#define BRIDGE_INIT_FAILED 102
#define BRIDGE_IO_FAILED 103
#define BRIDGE_INVALID_XEX 104

static int lifecycle = 0; /* 0 new, 1 running, 2 terminated. */
static int last_error = 0;
static input_template_t input;
static uint8_t rgba[WIDTH * HEIGHT * 4];
static uint8_t palette[256 * 4];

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
    return last_error = result ? 0 : BRIDGE_IO_FAILED;
}

int a8_loading(void) { return BINLOAD_bin_file != NULL || BINLOAD_start_binloading; }

int a8_load_atr(const uint8_t *bytes, int length)
{
    const char *path = "a8-disk.atr";
    FILE *file;
    int result, sector_size;
    uint32_t paragraphs;
    if (lifecycle != 1) return last_error = BRIDGE_NOT_READY;
    if (!bytes || length < 400 || length > 16 * 1024 * 1024 || bytes[0] != 0x96 || bytes[1] != 0x02)
        return last_error = BRIDGE_BAD_ARGUMENT;
    sector_size = bytes[4] | bytes[5] << 8;
    paragraphs = (uint32_t)bytes[2] | (uint32_t)bytes[3] << 8 | (uint32_t)bytes[6] << 16 | (uint32_t)bytes[7] << 24;
    if ((sector_size != 128 && sector_size != 256) || paragraphs != ((uint32_t)length - 16u) / 16u || ((length - 16) % 16) != 0)
        return last_error = BRIDGE_BAD_ARGUMENT;
    SIO_Dismount(1);
    file = fopen(path, "wb");
    if (!file) return last_error = BRIDGE_IO_FAILED;
    result = fwrite(bytes, 1, (size_t)length, file) == (size_t)length;
    if (fclose(file) != 0) result = FALSE;
    if (!result) { remove(path); return last_error = BRIDGE_IO_FAILED; }
    if (BINLOAD_bin_file) { fclose(BINLOAD_bin_file); BINLOAD_bin_file = NULL; }
    BINLOAD_start_binloading = FALSE;
    BINLOAD_loading_basic = 0;
    Atari800_disable_basic = TRUE;
    CARTRIDGE_Remove();
    if (!libatari800_mount_disk_image(1, path, TRUE)) return last_error = BRIDGE_IO_FAILED;
    return a8_reset(TRUE);
}

void a8_shutdown(void)
{
    if (lifecycle == 1) {
        a8_release();
        if (BINLOAD_bin_file) { fclose(BINLOAD_bin_file); BINLOAD_bin_file = NULL; }
        libatari800_exit();
        remove("a8-disk.atr");
        lifecycle = 2;
    }
}
