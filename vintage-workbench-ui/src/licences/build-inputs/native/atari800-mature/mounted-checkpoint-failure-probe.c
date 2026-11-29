/* SPDX-License-Identifier: GPL-2.0-or-later
 * Native-only detached QA probe: mounted-checkpoint restore failure paths.
 * Real Atari800 core, real fopen/rename underneath; only a link-time fault seam
 * (--wrap=fopen --wrap=rename) injects failures. Not part of the product build.
 * Usage: probe <known-valid.xex> */
#ifndef ATTIC_MOUNTED_SIO_PROBE
#error "build with -DATTIC_MOUNTED_SIO_PROBE"
#endif
#include "config.h"
#include "sio.h"
#include "pokey.h"
#include "bridge.h"
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <errno.h>

#define STAGED "a8-disk-restore.atr"
#define TARGET "a8-disk-0.atr"
#define DISK_BYTES (16 + 720 * 128)

FILE *__real_fopen(const char *, const char *);
int __real_rename(const char *, const char *);

enum { NONE, STAGE_WRITE, RENAME_FAIL, REMOUNT_TRANSIENT, REMOUNT_PERMANENT };
static int mode = NONE, remount_fault = 0, rename_calls = 0, rollback_writes = 0;

FILE *__wrap_fopen(const char *path, const char *m)
{
    if (mode == STAGE_WRITE && strcmp(path, STAGED) == 0 && strcmp(m, "wb") == 0) {
        errno = EACCES;
        return NULL;
    }
    if (strcmp(path, TARGET) == 0) {
        if (remount_fault && mode == REMOUNT_TRANSIENT && strcmp(m, "wb") == 0) {
            /* rollback reset on the target path: lift the fault, then write */
            remount_fault = 0;
            ++rollback_writes;
        } else if (remount_fault && m[0] == 'r') {
            errno = EIO;
            return NULL;
        }
    }
    return __real_fopen(path, m);
}

int __wrap_rename(const char *src, const char *dst)
{
    if (strcmp(src, STAGED) == 0) {
        ++rename_calls;
        if (mode == RENAME_FAIL) {
            errno = EACCES;
            return -1;
        }
        {
            int r = __real_rename(src, dst);
            if (r == 0 && (mode == REMOUNT_TRANSIENT || mode == REMOUNT_PERMANENT))
                remount_fault = 1;
            return r;
        }
    }
    return __real_rename(src, dst);
}

static int failures = 0;
#define CHECK(cond, name) do { \
    if (cond) printf("PASS %s\n", name); \
    else { printf("FAIL %s (line %d)\n", name, __LINE__); ++failures; } } while (0)

static uint8_t xex[1 << 20], atr[DISK_BYTES];
static uint8_t before_disk[DISK_BYTES], now_disk[DISK_BYTES], before_ram[65536];
static uint8_t post_ram[65536];
static int before_frame, before_pc, post_frame, post_pc;

static void snapshot(void)
{
    before_frame = a8_frame_number();
    before_pc = a8_pc();
    memcpy(before_ram, a8_ram(), sizeof(before_ram));
    if (a8_disk_copy(before_disk, sizeof(before_disk)) != DISK_BYTES) {
        puts("FAIL snapshot disk copy"); ++failures;
    }
}
static int same_as_snapshot(void)
{
    if (a8_frame_number() != before_frame || a8_pc() != before_pc) return 0;
    if (memcmp(a8_ram(), before_ram, sizeof(before_ram)) != 0) return 0;
    if (a8_disk_size() != DISK_BYTES) return 0;
    if (a8_disk_copy(now_disk, sizeof(now_disk)) != DISK_BYTES) return 0;
    return memcmp(now_disk, before_disk, DISK_BYTES) == 0;
}
static int run_frames(int n)
{
    while (n-- > 0) if (a8_frame() != 0) return -1;
    return 0;
}
/* Re-arm without remounting (a mount invalidates checkpoints and changes the
   D1 slot): restore the saved slot, then write a unique 128-byte pattern to
   sector 4 of the same D1 through upstream SIO_WriteSector (zero-based unit),
   so a later restore would change the disk. Returns 0 when ready. */
static int arm(void)
{
    UBYTE pattern[128];
    int k;

    if (a8_restore_state() != 0) return -1; /* back to saved slot */
    for (k = 0; k < 128; ++k) pattern[k] = (UBYTE)(0xc0 ^ (k * 5 + 1));
    if (SIO_WriteSector(0, 4, pattern) != 'C') return -2;
    if (run_frames(2) != 0) return -3;
    snapshot();
    return 0;
}

int main(int argc, char **argv)
{
    FILE *f;
    size_t xex_len, i;
    int saved_frame, rc, guard;
    char name[96];

    if (argc < 2) { fputs("usage: probe file.xex\n", stderr); return 2; }
    f = __real_fopen(argv[1], "rb");
    if (!f) { perror(argv[1]); return 2; }
    xex_len = fread(xex, 1, sizeof(xex), f);
    fclose(f);
    if (xex_len == 0) { fputs("empty xex\n", stderr); return 2; }

    memset(atr, 0, sizeof(atr));
    atr[0] = 0x96; atr[1] = 2; atr[2] = 0x80; atr[3] = 0x16; atr[4] = 128;

    CHECK(a8_init(44100) == 0, "init");
    CHECK(a8_mount_atr(atr, sizeof(atr), 1, 0, 0) == 0, "mount D1 ATR before XEX");
    CHECK(a8_load_xex(xex, (int)xex_len) == 0, "load XEX");
    for (guard = 0; a8_loading() && guard < 6000; ++guard)
        if (a8_frame() != 0) break;
    CHECK(!a8_loading(), "BINLOAD finished");
    CHECK(run_frames(5) == 0, "run a few frames");
    CHECK(a8_state_available() == 1, "checkpoint available");
    CHECK(a8_disk_size() == DISK_BYTES, "D1 mounted size");

    CHECK(a8_save_state() == 0, "save slot");
    saved_frame = a8_frame_number();
    CHECK(run_frames(7) == 0, "advance past slot");
    snapshot();

    /* Raw SIO command frame in progress: capture and restore both refuse. */
    SIO_SwitchCommandFrame(1);
    CHECK(a8_save_state() == 106, "save refused in raw SIO command frame (106)");
    CHECK(same_as_snapshot(), "save refusal leaves frame/PC/RAM/disk intact");
    CHECK(a8_restore_state() == 106, "restore refused in raw SIO command frame (106)");
    CHECK(same_as_snapshot(), "restore refusal leaves frame/PC/RAM/disk intact");
    for (i = 0; i < 5; ++i) SIO_PutByte(0); /* device id 0 invalid: ends command */
    CHECK(a8_restore_state() == 0, "previous slot restorable after invalid command ended");
    CHECK(a8_frame_number() == saved_frame, "restore returned to the originally saved frame");

    /* Staged write rejection. */
    rc = arm();
    CHECK(rc == 0, "arm: restore slot, write sector 4 via SIO_WriteSector, advance 2 frames");
    mode = STAGE_WRITE;
    rc = a8_restore_state();
    mode = NONE;
    CHECK(rc != 0 && rc != 106, "staged write rejection fails restore (not 'no slot')");
    printf("  staged write rc=%d\n", rc);
    CHECK(same_as_snapshot(), "staged write rejection preserves disk, frame, PC, RAM");

    /* Rename failure. */
    rename_calls = 0;
    mode = RENAME_FAIL;
    rc = a8_restore_state();
    mode = NONE;
    CHECK(rename_calls >= 1, "rename fault seam reached");
    CHECK(rc != 0 && rc != 106, "rename failure fails restore");
    printf("  rename rc=%d\n", rc);
    CHECK(same_as_snapshot(), "rename failure preserves disk, frame, PC, RAM");

    /* Post-rename D1 remount fault, rolled back by reset on target wb. */
    rename_calls = 0; rollback_writes = 0; remount_fault = 0;
    mode = REMOUNT_TRANSIENT;
    rc = a8_restore_state();
    mode = NONE; remount_fault = 0;
    CHECK(rename_calls >= 1, "remount fault armed at rename");
    CHECK(rc != 0 && rc != 106 && rc != 105, "transient remount fault fails restore, rollback succeeds");
    printf("  transient rc=%d rollback_writes=%d\n", rc, rollback_writes);
    CHECK(rollback_writes >= 1, "rollback wrote target path");
    CHECK(same_as_snapshot(), "transient remount fault rolled back to exact prior state");

    /* Permanent remount fault: rollback impossible. */
    rename_calls = 0;
    mode = REMOUNT_PERMANENT;
    rc = a8_restore_state();
    mode = NONE; remount_fault = 0;
    CHECK(rename_calls >= 1, "permanent fault armed at rename");
    CHECK(rc == 105, "permanent remount fault returns 105");
    /* 105 means CPU recovery is uncertain: CPU counters may differ from the
       pre-restore state. Capture the post-fault state and require that it is
       not advanced afterwards. */
    post_frame = a8_frame_number();
    post_pc = a8_pc();
    memcpy(post_ram, a8_ram(), sizeof(post_ram));
    CHECK(a8_disk_size() == DISK_BYTES, "backup size still available");
    CHECK(a8_disk_copy(now_disk, sizeof(now_disk)) == DISK_BYTES &&
          memcmp(now_disk, before_disk, DISK_BYTES) == 0,
          "backup bytes exactly equal pre-restore disk");
    CHECK(a8_frame() == 105, "a8_frame returns exactly 105 after 105");
    CHECK(a8_frame_number() == post_frame && a8_pc() == post_pc &&
          memcmp(a8_ram(), post_ram, sizeof(post_ram)) == 0,
          "post-105 frame/PC/RAM not advanced by blocked a8_frame");
    CHECK(a8_disk_size() == DISK_BYTES &&
          a8_disk_copy(now_disk, sizeof(now_disk)) == DISK_BYTES &&
          memcmp(now_disk, before_disk, DISK_BYTES) == 0,
          "backup bytes still exact after blocked a8_frame");

    snprintf(name, sizeof(name), "%s", failures ? "SUMMARY with failures" : "SUMMARY all checks");
    printf("%s\n", name);
    a8_shutdown();
    remove(STAGED);
    return failures ? 1 : 0;
}
