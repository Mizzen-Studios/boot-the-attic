/* Assistant-authored SDL 1.2 interposition. No fake frames or DOS stdout parsing.
 * Deliberately uses opaque surfaces and SDL's own BMP encoder, not guessed pixels.
 * Keyboard layout below is the stable SDL 1.2 public ABI (not SDL 2).
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <fcntl.h>

typedef struct { uint8_t scancode; int sym; int mod; uint16_t unicode; } KeySym;
typedef struct { uint8_t type, which, state; KeySym keysym; } Keyboard;
static long last_frame;
static int queue = -1;
static long millis(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec*1000L+t.tv_nsec/1000000; }
static void capture(void) {
    long now=millis(); if(now-last_frame<100) return; last_frame=now;
    void *(*surface)(void)=dlsym(RTLD_NEXT,"SDL_GetVideoSurface");
    void *(*rw)(const char*,const char*)=dlsym(RTLD_NEXT,"SDL_RWFromFile");
    int (*save)(void*,void*,int)=dlsym(RTLD_NEXT,"SDL_SaveBMP_RW");
    const char *dir=getenv("SECOND_LIFE_IPC");
    if(!surface || !rw || !save || !dir) return;
    void *s=surface(); if(!s) return;
    char tmp[4096], dest[4096];
    if(snprintf(tmp,sizeof(tmp),"%s/frame.tmp",dir)>=(int)sizeof(tmp)) return;
    if(snprintf(dest,sizeof(dest),"%s/frame.bmp",dir)>=(int)sizeof(dest)) return;
    void *f=rw(tmp,"wb"); if(f && save(s,f,1)==0) rename(tmp,dest);
}
void SDL_UpdateRects(void *s,int n,void *r) {
    void (*real)(void*,int,void*)=dlsym(RTLD_NEXT,"SDL_UpdateRects"); real(s,n,r); capture();
}
void SDL_UpdateRect(void *s,int x,int y,unsigned w,unsigned h) {
    void (*real)(void*,int,int,unsigned,unsigned)=dlsym(RTLD_NEXT,"SDL_UpdateRect"); real(s,x,y,w,h); capture();
}
int SDL_Flip(void *s) { int (*real)(void*)=dlsym(RTLD_NEXT,"SDL_Flip"); int ret=real(s); capture(); return ret; }
int SDL_PollEvent(void *event) {
    int (*real)(void*)=dlsym(RTLD_NEXT,"SDL_PollEvent");
    capture();
    int ret=real(event); if(ret || !event) return ret;
    if(queue<0) {
        const char *dir=getenv("SECOND_LIFE_IPC"); char path[4096];
        if(!dir || snprintf(path,sizeof(path),"%s/keys",dir)>=(int)sizeof(path)) return 0;
        queue=open(path,O_RDONLY|O_CLOEXEC); if(queue<0) return 0;
    }
    int32_t command[2]; ssize_t count=read(queue,command,sizeof(command));
    if(count==0) return 0;
    if(count!=sizeof(command)) { if(count>0) lseek(queue,-count,SEEK_CUR); return 0; }
    Keyboard *e=event; memset(event,0,24); e->type=command[1]?2:3; e->state=command[1]?1:0;
    e->keysym.sym=command[0]; e->keysym.unicode=command[0]<128?command[0]:0;
    return 1;
}
