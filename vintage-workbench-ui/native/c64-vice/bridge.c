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
    struct retro_game_info info={0}; info.path=path;
    if(!retro_load_game(path && *path ? &info : NULL) || shutdown_requested) return 0;
    retro_get_system_av_info(&av); return 1;
}
int sl_frame(void) { sample_count=0; retro_run(); return !shutdown_requested; }
unsigned sl_width(void) { return width; }
unsigned sl_height(void) { return height; }
double sl_fps(void) { return av.timing.fps; }
unsigned sl_sample_rate(void) { return av.timing.sample_rate; }
void *sl_pixels(void) { return pixels; }
void *sl_audio(void) { return samples; }
unsigned sl_audio_count(void) { return sample_count; }
const char *sl_error(void) { return last_error; }
void sl_key(unsigned code, int down) { if(code<RETROK_LAST) { keys[code]=!!down; if(keyboard.callback) keyboard.callback(!!down,code,0,0); } }
void sl_joystick(unsigned port,unsigned mask) { if(port<2) joy[port]=mask&65535; }
void sl_release(void) { for(unsigned i=0;i<RETROK_LAST;i++) if(keys[i]) sl_key(i,0); joy[0]=joy[1]=0; }
void sl_reset(void) { sl_release(); retro_reset(); }
unsigned sl_peek(unsigned address) { uint8_t *ram=retro_get_memory_data(RETRO_MEMORY_SYSTEM_RAM); return ram && address<65536 ? ram[address] : 0; }
void sl_poke(unsigned address,unsigned value) { uint8_t *ram=retro_get_memory_data(RETRO_MEMORY_SYSTEM_RAM); if(ram && address<65536) ram[address]=value; }
size_t sl_state_size(void) { return retro_serialize_size(); }
int sl_save(void *data,size_t size) { return retro_serialize(data,size); }
int sl_restore(void *data,size_t size) { return retro_unserialize(data,size); }
/* The browser schedules frame calls; sleeping a synchronous Worker would stall it. */
void retro_sleep(unsigned msec) { (void)msec; }
extern int kbdbuf_feed(const char *string);
int sl_prg(const uint8_t *data, unsigned length, int mode, unsigned entry) {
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
void sl_port(unsigned port) { if(port==1 || port==2) {sl_release();cur_port=port;cur_port_locked=true;} }
extern int resources_set_int(const char *name, int value);
extern int resources_get_int(const char *name, int *value);
/* Writable media is opt-in and restricted to validated, mounted D64 images. */
int sl_protect_disks(void) {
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
    if (!initialized || unit < 8 || unit > 11) return 0;
    disk_image_t *image = file_system_get_image(unit, 0);
    if (image && !image->read_only && !sl_disk_flush(unit)) return 0;
    file_system_detach_disk(unit, 0);
    return sl_disk_writable(unit, 0) && !file_system_get_image(unit, 0);
}
