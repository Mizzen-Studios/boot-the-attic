/* SPDX-License-Identifier: GPL-2.0-or-later */
#include "bridge.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
/* Test-only host clock: equal POKEY power-on phase across native and WASM. */
time_t time(time_t *result) { time_t fixed = 1700000000; if (result) *result = fixed; return fixed; }
static void frames(int n) { int i; for(i=0;i<n;i++) {int rc=a8_frame();if(rc){fprintf(stderr,"Frame failed: %d\n",rc);exit(2);}} }
static void dump(const char *folder,const char *name,const void *data,size_t size) {
    char path[4096]; FILE *f;
    if (snprintf(path,sizeof(path),"%s/%s",folder,name)>=(int)sizeof(path)) exit(3);
    f=fopen(path,"wb");if(!f)exit(3);if(fwrite(data,1,size,f)!=size)exit(3);if(fclose(f))exit(3);
}
int main(int argc,char **argv) {
    FILE *f; unsigned char *data; long size; int rc,n=0; char metadata[256];
    if(argc!=4) {fprintf(stderr,"Usage: native-probe xex|atr file output-directory\n");return 1;}
    f=fopen(argv[2],"rb");if(!f)return 1;fseek(f,0,SEEK_END);size=ftell(f);rewind(f);
    if(size<1||size>16*1024*1024)return 1;data=malloc((size_t)size);if(!data)return 1;
    if(fread(data,1,(size_t)size,f)!=(size_t)size)return 1;fclose(f);
    if(a8_init(44100))return 2;frames(180);
    rc=strcmp(argv[1],"atr")==0?a8_load_atr(data,(int)size):a8_load_xex(data,(int)size);free(data);if(rc)return 2;
    if(strcmp(argv[1],"atr")==0) frames(1240);
    else {
        while(a8_loading()&&n<600){frames(1);n++;}if(a8_loading())return 2;
        frames(3);frames(60);a8_joystick(0,8);frames(8);a8_release();frames(1);a8_joystick(0,16);frames(2);
    }
    dump(argv[3],"frame.rgba",a8_rgba(),384*240*4);
    dump(argv[3],"ram.bin",a8_ram(),65536);
    dump(argv[3],"audio.s16le",a8_audio(),(size_t)a8_audio_samples()*2);
    snprintf(metadata,sizeof(metadata),"{\"frames\":%d,\"pc\":%d,\"samples\":%d,\"loadFrames\":%d}\n",a8_frame_number(),a8_pc(),a8_audio_samples(),n);
    dump(argv[3],"metadata.json",metadata,strlen(metadata));a8_shutdown();return 0;
}
