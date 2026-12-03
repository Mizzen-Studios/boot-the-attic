/* SPDX-License-Identifier: GPL-2.0-or-later
 * Browser-only libretro host. Files are in Emscripten MEMFS; no host/network API.
 * Every instance is owned by a disposable Worker. No ROM bytes are compiled in.
 */
#include <stdint.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <stdarg.h>
#include "libretro.h"
#include "diskimage.h"
#include "attach.h"
#include "streams/file_stream.h"
extern int64_t rfflush(RFILE *stream);
extern int rferror(RFILE *stream);

#define MAX_W 1024
#define MAX_H 768
static uint8_t pixels[MAX_W * MAX_H * 4];
static int16_t samples[8192];
static unsigned width, height, sample_count, pixel_format;
static bool shutdown_requested, initialized;
static int ntsc, has_drive;
static uint16_t joy[2];
static uint8_t keys[RETROK_LAST];
static struct retro_keyboard_callback keyboard;
static const struct retro_core_option_v2_definition *options;
static struct retro_system_av_info av;
static char last_error[1024];

/* Opt-in probe build only (VICE_NATIVE_PROBE, see PROBE.md).  In a normal
   build both macros expand to nothing. */
#ifdef VICE_NATIVE_PROBE
extern int retro_probe_set_break(int enable, unsigned pc);
extern int retro_probe_set_breaks(const unsigned *pcs, unsigned count);
extern int retro_probe_state(void);
extern int retro_probe_pause_reason(void);
extern int retro_probe_step(void);
extern int retro_probe_resume(void);
extern int retro_probe_capture(unsigned *regs, unsigned long long *clk, unsigned *frame_end);
/* Opt-in code byte query, c64memsc.c.  bytes/backing are the static arrays
 * below; the host never supplies an output pointer. */
extern int c64_probe_code_peek(unsigned address, unsigned count, uint8_t *bytes, uint8_t *backing, unsigned *config);
#define PROBE_REFUSE(name, ret) do { \
    if (retro_probe_state()) { \
        snprintf(last_error, sizeof(last_error), "%s refused: partial frame in progress", name); \
        return ret; \
    } \
} while (0)
#define PROBE_REFUSE_VOID(name) do { \
    if (retro_probe_state()) { \
        snprintf(last_error, sizeof(last_error), "%s refused: partial frame in progress", name); \
        return; \
    } \
} while (0)
/* Latest capture, read through sl_probe_reg(): 0 pc, 1 a, 2 x, 3 y, 4 sp,
 * 5 p, 6 clock low 32 bits, 7 clock high 32 bits, 8 frame end already
 * signalled, 9 kind (0 none, 1 pre-opcode boundary, 2 after an instruction),
 * 10 pause reason (0 no stop, 1 breakpoint, 2 step, 4 iteration bound), as
 * recorded by the code that stopped; never derived from the PC. */
static unsigned probe_cache[11];
/* Result of the last sl_probe_code call, read through sl_probe_code_get().
 * Zeroed by every failed query and by every call that runs the CPU, so it
 * never outlives the stop it was read at. */
static uint8_t code_bytes[3], code_class[3];
static unsigned code_count, code_config;
static void code_clear(void) {
    memset(code_bytes,0,sizeof(code_bytes)); memset(code_class,0,sizeof(code_class));
    code_count=0; code_config=0;
}
static void probe_refresh(void) {
    unsigned regs[6]={0}, frame_end=0; unsigned long long clk=0;
    unsigned kind=(unsigned)retro_probe_capture(regs,&clk,&frame_end);
    code_clear();
    memcpy(probe_cache,regs,sizeof(regs));
    probe_cache[6]=(unsigned)(clk&0xffffffffu); probe_cache[7]=(unsigned)(clk>>32);
    probe_cache[8]=frame_end; probe_cache[9]=kind;
    probe_cache[10]=(unsigned)retro_probe_pause_reason();
}
#define probe_after_run() probe_refresh()
#else
#define PROBE_REFUSE(name, ret) ((void)0)
#define PROBE_REFUSE_VOID(name) ((void)0)
#define probe_after_run() ((void)0)
#endif

static void logger(enum retro_log_level level, const char *fmt, ...) {
    if (level < RETRO_LOG_ERROR) return;
    va_list args; va_start(args, fmt);
    vsnprintf(last_error, sizeof(last_error), fmt, args); va_end(args);
}
static const char *variable(const char *key) {
    if (!strcmp(key, "vice_c64_model")) return ntsc ? "C64 NTSC" : "C64 PAL";
    if (!strcmp(key, "vice_drive_true_emulation")) return has_drive ? "enabled" : "disabled";
    if (!strcmp(key, "vice_virtual_device_traps")) return has_drive ? "disabled" : "enabled";
    if (!strcmp(key, "vice_floppy_write_protection")) return "enabled";
    if (!strcmp(key, "vice_easyflash_write_protection")) return "enabled";
    if (!strcmp(key, "vice_autostart")) return "enabled";
    if (!strcmp(key, "vice_autostart_warp")) return "disabled";
    if (!strcmp(key, "vice_sid_engine")) return "ReSID";
    if (!strcmp(key, "vice_read_vicerc")) return "disabled";
    if (!strcmp(key, "vice_sound_sample_rate")) return "44100";
    if (!strcmp(key, "vice_crop")) return "disabled";
    if (!strcmp(key, "vice_statusbar")) return "disabled";
    if (options) for (unsigned i = 0; options[i].key && i < 512; i++)
        if (!strcmp(key, options[i].key)) return options[i].default_value;
    return NULL;
}
static bool environment(unsigned cmd, void *data) {
    switch (cmd) {
    case RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY: *(const char **)data="/system"; return true;
    case RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY: *(const char **)data="/save"; return true;
    case RETRO_ENVIRONMENT_GET_CONTENT_DIRECTORY: *(const char **)data="/content"; return true;
    case RETRO_ENVIRONMENT_GET_LOG_INTERFACE: ((struct retro_log_callback *)data)->log=logger; return true;
    case RETRO_ENVIRONMENT_GET_CORE_OPTIONS_VERSION: *(unsigned *)data=2; return true;
    case RETRO_ENVIRONMENT_SET_CORE_OPTIONS_V2: options=((struct retro_core_options_v2 *)data)->definitions; return true;
    case RETRO_ENVIRONMENT_SET_CORE_OPTIONS_V2_INTL: options=((struct retro_core_options_v2_intl *)data)->us->definitions; return true;
    case RETRO_ENVIRONMENT_GET_VARIABLE: {
        struct retro_variable *v=data; v->value=variable(v->key); return v->value != NULL;
    }
    case RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE: *(bool *)data=false; return true;
    case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT: pixel_format=*(unsigned *)data; return pixel_format==RETRO_PIXEL_FORMAT_XRGB8888 || pixel_format==RETRO_PIXEL_FORMAT_RGB565;
    case RETRO_ENVIRONMENT_GET_CAN_DUPE: *(bool *)data=true; return true;
    case RETRO_ENVIRONMENT_SET_KEYBOARD_CALLBACK: keyboard=*(struct retro_keyboard_callback *)data; return true;
    case RETRO_ENVIRONMENT_SET_SYSTEM_AV_INFO: av=*(struct retro_system_av_info *)data; return true;
    case RETRO_ENVIRONMENT_SET_GEOMETRY: av.geometry=*(struct retro_game_geometry *)data; return true;
    case RETRO_ENVIRONMENT_GET_AUDIO_VIDEO_ENABLE: *(int *)data=3; return true;
    case RETRO_ENVIRONMENT_SET_SUPPORT_NO_GAME: return true;
    case RETRO_ENVIRONMENT_SHUTDOWN: shutdown_requested=true; return true;
    default: return false;
    }
}
static void video(const void *data, unsigned w, unsigned h, size_t pitch) {
    if (!data) return;
    if (w>MAX_W || h>MAX_H || !w || !h) { shutdown_requested=true; return; }
    width=w; height=h;
    for (unsigned y=0; y<h; y++) for (unsigned x=0; x<w; x++) {
        uint8_t *p=pixels+(y*w+x)*4;
        if (pixel_format==RETRO_PIXEL_FORMAT_XRGB8888) {
            uint32_t c; memcpy(&c,(const uint8_t *)data+y*pitch+x*4,4);
            p[0]=c>>16; p[1]=c>>8; p[2]=c; p[3]=255;
        } else {
            uint16_t c; memcpy(&c,(const uint8_t *)data+y*pitch+x*2,2);
            p[0]=((c>>11)&31)*255/31; p[1]=((c>>5)&63)*255/63; p[2]=(c&31)*255/31; p[3]=255;
        }
    }
}
static void sample(int16_t l, int16_t r) { if(sample_count<8192) samples[sample_count++]=((int)l+r)/2; }
static size_t audio(const int16_t *data, size_t frames) { for(size_t i=0;i<frames;i++) sample(data[i*2],data[i*2+1]); return frames; }
static void poll(void) {}
static int16_t input(unsigned port,unsigned device,unsigned index,unsigned id) {
    (void)index;
    if (device==RETRO_DEVICE_KEYBOARD) return id<RETROK_LAST ? keys[id] : 0;
    if (device==RETRO_DEVICE_JOYPAD && port<2 && id<16) return !!(joy[port]&(1u<<id));
    return 0;
}
int sl_init(int region, int drive) {
    PROBE_REFUSE("sl_init", 0);
    if(initialized || (region!=0 && region!=1) || (drive!=0 && drive!=1)) return 0;
    initialized=true; ntsc=region; has_drive=drive;
    retro_set_environment(environment); retro_set_video_refresh(video);
    retro_set_audio_sample(sample); retro_set_audio_sample_batch(audio);
    retro_set_input_poll(poll); retro_set_input_state(input); retro_init();
    retro_set_controller_port_device(0,RETRO_DEVICE_JOYPAD);
    retro_set_controller_port_device(1,RETRO_DEVICE_JOYPAD);
    return !shutdown_requested;
}
int sl_load(const char *path) {
    PROBE_REFUSE("sl_load", 0);
    struct retro_game_info info={0}; info.path=path;
    if(!retro_load_game(path && *path ? &info : NULL) || shutdown_requested) return 0;
    retro_get_system_av_info(&av); return 1;
}
int sl_frame(void) {
    PROBE_REFUSE("sl_frame", 0);
    sample_count=0; retro_run(); probe_after_run(); return !shutdown_requested;
}
unsigned sl_width(void) { return width; }
unsigned sl_height(void) { return height; }
double sl_fps(void) { return av.timing.fps; }
unsigned sl_sample_rate(void) { return av.timing.sample_rate; }
void *sl_pixels(void) { return pixels; }
void *sl_audio(void) { return samples; }
unsigned sl_audio_count(void) { return sample_count; }
const char *sl_error(void) { return last_error; }
void sl_key(unsigned code, int down) { PROBE_REFUSE_VOID("sl_key"); if(code<RETROK_LAST) { keys[code]=!!down; if(keyboard.callback) keyboard.callback(!!down,code,0,0); } }
/* Refused while partial. joy[] is host memory, but the core reads it through
 * input() and the allowed files do not show every caller of that callback, so
 * "cannot reach the in-flight frame" is not proven here. A joystick change
 * made while partial would also be silently order-dependent. Send it after
 * the frame completes; it is then sampled by the next frame's input poll. */
void sl_joystick(unsigned port,unsigned mask) { PROBE_REFUSE_VOID("sl_joystick"); if(port<2) joy[port]=mask&65535; }
void sl_release(void) { PROBE_REFUSE_VOID("sl_release"); for(unsigned i=0;i<RETROK_LAST;i++) if(keys[i]) sl_key(i,0); joy[0]=joy[1]=0; }
void sl_reset(void) { PROBE_REFUSE_VOID("sl_reset"); sl_release(); retro_reset(); }
unsigned sl_peek(unsigned address) { uint8_t *ram=retro_get_memory_data(RETRO_MEMORY_SYSTEM_RAM); return ram && address<65536 ? ram[address] : 0; }
/* sl_peek is a raw read and stays allowed while partial. sl_poke writes guest
 * RAM under an in-flight frame, so it is refused. */
void sl_poke(unsigned address,unsigned value) { PROBE_REFUSE_VOID("sl_poke"); uint8_t *ram=retro_get_memory_data(RETRO_MEMORY_SYSTEM_RAM); if(ram && address<65536) ram[address]=value; }
size_t sl_state_size(void) { PROBE_REFUSE("sl_state_size", 0); return retro_serialize_size(); }
int sl_save(void *data,size_t size) { PROBE_REFUSE("sl_save", 0); return retro_serialize(data,size); }
int sl_restore(void *data,size_t size) { PROBE_REFUSE("sl_restore", 0); return retro_unserialize(data,size); }
/* The browser schedules frame calls; sleeping a synchronous Worker would stall it. */
void retro_sleep(unsigned msec) { (void)msec; }
extern int kbdbuf_feed(const char *string);
int sl_prg(const uint8_t *data, unsigned length, int mode, unsigned entry) {
    PROBE_REFUSE("sl_prg", 0);
    uint8_t *ram=retro_get_memory_data(RETRO_MEMORY_SYSTEM_RAM);
    if(!ram || length<3 || length>65538) return 0;
    unsigned address=data[0]+256u*data[1], end=address+length-2;
    if(end>65536 || (mode==1 && address!=0x0801) || mode<0 || mode>2) return 0;
    memcpy(ram+address,data+2,length-2);
    if(address==0x0801) {
        ram[0x2b]=1; ram[0x2c]=8;
        for(unsigned p=0x2d;p<=0x31;p+=2) {ram[p]=end&255; ram[p+1]=end>>8;}
    }
    if(mode==1) kbdbuf_feed("RUN\r");
    if(mode==2) {char command[32];snprintf(command,sizeof(command),"SYS %u\r",entry);kbdbuf_feed(command);}
    return 1;
}
extern unsigned int cur_port;
extern bool cur_port_locked;
void sl_port(unsigned port) { PROBE_REFUSE_VOID("sl_port"); if(port==1 || port==2) {sl_release();cur_port=port;cur_port_locked=true;} }
extern int resources_set_int(const char *name, int value);
extern int resources_get_int(const char *name, int *value);
/* Writable media is opt-in and restricted to validated, mounted D64 images. */
int sl_protect_disks(void) {
    PROBE_REFUSE("sl_protect_disks", 0);
    for(unsigned unit=8;unit<=11;unit++) for(unsigned drive=0;drive<2;drive++) {
        char key[40];snprintf(key,sizeof(key),"AttachDevice%ud%uReadonly",unit,drive);
        if(resources_set_int(key,1)<0)return 0;
        int value=0;if(resources_get_int(key,&value)<0||value!=1)return 0;
    }
    return 1;
}

extern void drive_gcr_data_writeback_all(void);
extern void vdrive_flush(unsigned int unit);

/* Caller must stop scheduling frames throughout flush/save/read. This commits
 * already-written sectors, not unfinished guest DOS commands or open files.
 * VICE's GCR/BAM writeback APIs are void: fflush/ferror detect stream errors,
 * but cannot prove every guest sector write succeeded. */
int sl_disk_flush(unsigned unit) {
    PROBE_REFUSE("sl_disk_flush", 0);
    if (!initialized || unit < 8 || unit > 11) return 0;
    disk_image_t *image = file_system_get_image(unit, 0);
    if (!image || image->device != DISK_IMAGE_DEVICE_FS || image->type != DISK_IMAGE_TYPE_D64) return 0;
    if (!image->read_only) {
        drive_gcr_data_writeback_all();
        vdrive_flush(unit);
    }
    RFILE *fd = disk_image_fsimage_fd_get(image);
    return fd && rfflush(fd) == 0 && !rferror(fd);
}

int sl_disk_writable(unsigned unit, int enabled) {
    PROBE_REFUSE("sl_disk_writable", 0);
    if (!initialized || unit < 8 || unit > 11 || (enabled != 0 && enabled != 1)) return 0;
    disk_image_t *image = file_system_get_image(unit, 0);
    if (enabled && (!image || image->device != DISK_IMAGE_DEVICE_FS || image->type != DISK_IMAGE_TYPE_D64)) return 0;
    if (image && !image->read_only && !sl_disk_flush(unit)) return 0;
    char key[40];
    snprintf(key, sizeof(key), "AttachDevice%ud0Readonly", unit);
    if (resources_set_int(key, !enabled) < 0) return 0;
    int value = -1;
    if (resources_get_int(key, &value) < 0 || value != !enabled) return 0;
    image = file_system_get_image(unit, 0);
    if (enabled && (!image || image->read_only || image->type != DISK_IMAGE_TYPE_D64)) {
        resources_set_int(key, 1);
        return 0;
    }
    return 1;
}

/* Restore mounts are never writable until the separate opt-in call succeeds.
 * Only the canonical in-memory D64 path is accepted, not external paths. */
int sl_disk_attach(unsigned unit, const char *path) {
    PROBE_REFUSE("sl_disk_attach", 0);
    if (!initialized || unit < 8 || unit > 11 || !path || strcmp(path, "/content/WORKBENCH.d64")) return 0;
    if (!sl_disk_writable(unit, 0)) return 0;
    if (file_system_attach_disk(unit, 0, path) < 0) return 0;
    disk_image_t *image = file_system_get_image(unit, 0);
    if (!image || image->type != DISK_IMAGE_TYPE_D64 || !image->read_only) {
        file_system_detach_disk(unit, 0);
        return 0;
    }
    return 1;
}

int sl_disk_detach(unsigned unit) {
    PROBE_REFUSE("sl_disk_detach", 0);
    if (!initialized || unit < 8 || unit > 11) return 0;
    disk_image_t *image = file_system_get_image(unit, 0);
    if (image && !image->read_only && !sl_disk_flush(unit)) return 0;
    file_system_detach_disk(unit, 0);
    return sl_disk_writable(unit, 0) && !file_system_get_image(unit, 0);
}

#ifdef VICE_NATIVE_PROBE
/* Probe exports, present only in a probe link (see PROBE.md).
 * Status codes: 0 frame completed, 1 stopped at breakpoint, 2 stepped and
 * stopped before the next opcode, 3 step finished the frame, 4 loop bound hit
 * and stopped before an opcode, -1 bad argument, -2 no partial frame,
 * -3 internal error (discard the instance), -4 duplicate address in a batch.
 * -4 is returned only by sl_probe_break_set and is not an internal error. */
int sl_probe_break(int enable, unsigned pc) {
    if (!initialized || (enable != 0 && enable != 1)) return -1;
    return retro_probe_set_break(enable, pc);
}
/* Opt-in batch: replace the armed list with `count` (0..32) distinct
 * addresses read from `addresses`, an array of `count` 32-bit unsigned
 * values in the module heap (4-byte aligned). All or nothing: any rejected
 * list leaves the previous list armed.
 *   0   armed (count 0 clears the list)
 *   -1  before sl_init, count > 32, NULL with count > 0, or any element
 *       above 65535 (checked before duplicates)
 *   -4  the same address appears twice
 * Allowed while a frame is partial; takes effect at the next boundary check,
 * the current stop is not re-evaluated. sl_probe_break replaces this list. */
int sl_probe_break_set(const unsigned *addresses, unsigned count) {
    if (!initialized) {
        snprintf(last_error, sizeof(last_error), "sl_probe_break_set rejected: not initialised");
        return -1;
    }
    int status = retro_probe_set_breaks(addresses, count);
    if (status == -1)
        snprintf(last_error, sizeof(last_error), "sl_probe_break_set rejected: need count <= 32, a list when count > 0 and addresses <= 65535; breakpoints unchanged");
    else if (status == -4)
        snprintf(last_error, sizeof(last_error), "sl_probe_break_set rejected: duplicate address; breakpoints unchanged");
    return status;
}
/* 1 while a frame is stopped at a pre-opcode boundary, else 0. */
int sl_probe_state(void) { return retro_probe_state(); }
int sl_probe_step(void) {
    if (!initialized) return -1;
    int status = retro_probe_step();
    if (status < 0) { snprintf(last_error, sizeof(last_error), "sl_probe_step failed: %d", status); return status; }
    probe_refresh();
    return status;
}
int sl_probe_resume(void) {
    if (!initialized) return -1;
    int status = retro_probe_resume();
    if (status < 0) { snprintf(last_error, sizeof(last_error), "sl_probe_resume failed: %d", status); return status; }
    probe_refresh();
    return status;
}
unsigned sl_probe_reg(unsigned index) { return index < 11 ? probe_cache[index] : 0; }
/* Opt-in bounded read of the upcoming instruction bytes, side-effect free.
 * Allowed only at a live pre-opcode stop, only at the stopped PC, 1 to 3
 * bytes, without crossing $FFFF. Results are kept in static storage and read
 * with sl_probe_code_get(); there is no output pointer. Returns:
 *    0  success: every byte proven, count and classes available
 *   -1  before sl_init, count not 1..3, or address above 65535
 *   -2  no live pre-opcode stop (not partial, or the capture is not kind 1)
 *   -3  address is not the stopped PC
 *   -4  address + count - 1 would pass $FFFF (no rollover)
 *   -5  a byte is not proven: I/O, character ROM, $00/$01, cartridge,
 *       expansion RAM or any mapping the native code cannot prove
 * Any non-zero return clears the results. Does not run the CPU, change the
 * registers, clock, pause reason or breakpoints. The checks run in this
 * order, so the first failing one is the code returned. */
int sl_probe_code(unsigned address, unsigned count) {
    code_clear();
    if (!initialized || count < 1 || count > 3 || address > 65535) {
        snprintf(last_error, sizeof(last_error), "sl_probe_code rejected: need an initialised instance, count 1..3 and address <= 65535");
        return -1;
    }
    unsigned regs[6]={0}, frame_end=0; unsigned long long clk=0;
    if (!retro_probe_state() || retro_probe_pause_reason()==0
        || retro_probe_capture(regs,&clk,&frame_end)!=1) {
        snprintf(last_error, sizeof(last_error), "sl_probe_code rejected: not at a live pre-opcode stop");
        return -2;
    }
    if (regs[0] != address) {
        snprintf(last_error, sizeof(last_error), "sl_probe_code rejected: address is not the stopped PC");
        return -3;
    }
    if (address + count - 1 > 65535) {
        snprintf(last_error, sizeof(last_error), "sl_probe_code rejected: range passes $FFFF");
        return -4;
    }
    unsigned config=0;
    int status = c64_probe_code_peek(address, count, code_bytes, code_class, &config);
    if (status != 0) {
        code_clear();
        snprintf(last_error, sizeof(last_error), "sl_probe_code rejected: a byte is not proven RAM, BASIC ROM or KERNAL ROM");
        return status == -4 ? -4 : (status == -1 ? -1 : -5);
    }
    code_count = count; code_config = config;
    return 0;
}
/* 0 count, 1 CPU port memory configuration (mem_config), 2..4 bytes 0..2,
 * 5..7 backing of bytes 0..2 (0 none, 1 RAM, 2 BASIC ROM, 3 KERNAL ROM).
 * Other indexes, and every index after a failed query, return 0. A ROM byte
 * and a RAM byte with the same value stay distinguishable by the backing. */
unsigned sl_probe_code_get(unsigned index) {
    if (index == 0) return code_count;
    if (index == 1) return code_config;
    if (index >= 2 && index <= 4) return code_bytes[index - 2];
    if (index >= 5 && index <= 7) return code_class[index - 5];
    return 0;
}
#endif
