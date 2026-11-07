/* SPDX-License-Identifier: GPL-2.0-or-later */
#ifndef SECOND_LIFE_ATARI800_BRIDGE_H
#define SECOND_LIFE_ATARI800_BRIDGE_H
#include <stdint.h>
int a8_init(int sample_rate);
int a8_frame(void);
const uint8_t *a8_rgba(void);
const uint8_t *a8_screen(void);
const uint8_t *a8_palette(void);
const int16_t *a8_audio(void);
int a8_audio_samples(void);
int a8_sample_rate(void);
double a8_fps(void);
void a8_key(int ascii, int shift, int control);
void a8_special(int keycode);
void a8_console(int mask);
void a8_joystick(int port, int bits);
void a8_release(void);
int a8_reset(int cold);
int a8_load_xex(const uint8_t *bytes, int length);
int a8_loading(void);
int a8_load_atr(const uint8_t *bytes, int length);
/* D1 only; flags must be 0/1; BASIC setting applies only when boot=1.
   The ATR header write protection is always respected. */
int a8_mount_atr(const uint8_t *bytes, int length, int writable, int boot, int basic_enabled);
/* Size/copy: positive exact byte count, 0 empty, negative bridge error.
   Caller owns a valid output allocation >= capacity, no frames between calls. */
int a8_disk_size(void);
int a8_disk_copy(uint8_t *bytes, int capacity);
/* Actual upstream mode: 0 read-only/empty, 1 writable, negative error. */
int a8_disk_writable(void);
int a8_eject_disk(void);
uint8_t *a8_ram(void);
int a8_frame_number(void);
int a8_pc(void);
int a8_last_error(void);
void a8_shutdown(void);
#endif
