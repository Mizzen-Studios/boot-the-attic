/* SPDX-License-Identifier: GPL-2.0-or-later
 * Native-only deterministic fopen/fflush failure injection. No test failure
 * hooks are compiled into the production WASM or exposed to the application. */
#include "bridge.h"
#include <assert.h>
#include <stdio.h>
#include <stdint.h>
#include <string.h>

FILE *__real_fopen(const char *, const char *);
int __real_fflush(FILE *);
static int failure = 0, candidate_reads = 0;
FILE *__wrap_fopen(const char *path, const char *mode)
{
    if (strcmp(path, "a8-disk-1.atr") == 0) {
        if (failure == 1 && strcmp(mode, "wb") == 0) return NULL;
        if (mode[0] == 'r') {
            ++candidate_reads;
            if (failure == 2 || ((failure == 3 || failure == 4) && candidate_reads >= 2)) return NULL;
        }
    }
    if (failure == 4 && strcmp(path, "a8-disk-0.atr") == 0 && mode[0] == 'r') return NULL;
    return __real_fopen(path, mode);
}
int __wrap_fflush(FILE *file)
{
    if (failure == 5 && file == NULL) return EOF;
    return __real_fflush(file);
}
static uint8_t original[16 + 720 * 128], candidate[16 + 720 * 128], copied[16 + 720 * 128], memory[65536];
static void unchanged(int frame, int pc)
{
    assert(a8_frame_number() == frame);
    assert(a8_pc() == pc);
    assert(memcmp(a8_ram(), memory, sizeof(memory)) == 0);
    assert(a8_disk_size() == sizeof(original));
    assert(a8_disk_copy(copied, sizeof(copied)) == sizeof(copied));
    assert(memcmp(original, copied, sizeof(original)) == 0);
}
int main(void)
{
    int i, frame, pc;
    original[0] = 0x96; original[1] = 2; original[2] = 0x80; original[3] = 0x16; original[4] = 128;
    memcpy(candidate, original, sizeof(original)); candidate[400] = 0x5a;
    assert(a8_init(44100) == 0);
    assert(a8_mount_atr(original, sizeof(original), 1, 0, 0) == 0);
    frame = a8_frame_number(); pc = a8_pc(); memcpy(memory, a8_ram(), sizeof(memory));
    for (i = 1; i <= 3; ++i) {
        candidate_reads = 0; failure = i;
        assert(a8_mount_atr(candidate, sizeof(candidate), 1, 1, 1) == 103);
        failure = 0; unchanged(frame, pc); assert(a8_disk_writable() == 1);
    }
    puts("PASS staged-write failure, candidate preflight failure, and final-mount failure preserve prior writable disk and CPU state");
    failure = 5;
    assert(a8_disk_size() == -103); assert(a8_disk_copy(copied, sizeof(copied)) == -103);
    assert(a8_eject_disk() == 103);
    assert(a8_mount_atr(candidate, sizeof(candidate), 1, 0, 0) == 103);
    failure = 0; unchanged(frame, pc); assert(a8_disk_writable() == 1);
    puts("PASS flush failures abort snapshot, eject, and replacement without discarding prior data");
    candidate_reads = 0; failure = 4;
    assert(a8_mount_atr(candidate, sizeof(candidate), 1, 1, 1) == 105);
    failure = 0; unchanged(frame, pc); assert(a8_disk_writable() == 0);
    puts("PASS exceptional rollback failure is distinct105; original bytes remain exportable and machine does not reset");
    assert(a8_eject_disk() == 0); assert(a8_disk_size() == 0);
    a8_shutdown();
    return 0;
}
