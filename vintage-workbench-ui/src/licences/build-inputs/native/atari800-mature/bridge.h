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
/* Opaque current-run checkpoint, normal XEX only. The slot is native-owned and
   no bytes or addresses cross the JS boundary. Available returns 0/1 for
   feature eligibility only (not whether a slot is saved), even before the
   first save. Save/restore return 0 or a bridge error (100 not ready, 106
   ineligible; restore also returns 106 when no slot is saved, without
   losing eligibility). Clear is void: it only discards the saved slot, keeps
   eligibility and does not change a8_last_error.
   Restore runs no frame, neutralises host input and re-displays the saved RGBA.
   Compiled out when ATTIC_DEBUG_HOOKS is defined (unsupported debug build). */
#ifndef ATTIC_DEBUG_HOOKS
int a8_state_available(void);
int a8_save_state(void);
int a8_restore_state(void);
void a8_clear_state(void);
#endif
uint8_t *a8_ram(void);
int a8_frame_number(void);
int a8_pc(void);
int a8_last_error(void);
void a8_shutdown(void);
#endif
