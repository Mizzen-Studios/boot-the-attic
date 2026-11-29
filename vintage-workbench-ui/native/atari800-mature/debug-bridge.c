/* SPDX-License-Identifier: GPL-2.0-or-later */
/* Candidate sidecar only; normal Atari core is not modified or replaced. */
#include "atari.h"
#include "cpu.h"
#include "memory.h"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
EM_ASYNC_JS(int, attic_wait_for_debugger, (int pc,int a,int x,int y,int s,int p,int reason),{
  if(typeof Module.atticDebugStopped!=='function') throw new Error('Missing Atari debugger stop handler');
  return await Module.atticDebugStopped({pc,a,x,y,sp:s,flags:p,reason});
});
#else
extern int attic_wait_for_debugger(int pc,int a,int x,int y,int s,int p,int reason);
#endif

/* Host writes only these dedicated debugger inputs while Wasm is suspended.
 * Never expose a function that re-enters any live emulator code mid-frame. */
static UWORD points[32];
static unsigned count;
static int requested,step,retired;
unsigned* a8_debug_count(void){return &count;}
int* a8_debug_request(void){return &requested;}
UWORD* a8_debug_points(void){return points;}
int a8_debug_configure(unsigned n,int pause){
 if(n>32||pause<0||pause>1)return 0;
 count=n;requested=pause;return 1;
}

/* Read-only change watches (Atari 800/400, 48 KiB, plain RAM $2000-$BFFF).
 * All fields are little-endian 32-bit words unless noted. The host writes
 * watch_config only (also while Wasm is suspended) and bumps generation last.
 *   config (24 bytes): +0 generation, +4 count (0..8), +8 u16 address[8]
 *   state  (20 bytes): +0 applied generation, +4 status (0 off, 1 armed,
 *          2 rejected), +8 hit sequence, +12 u16 address, +14 u8 before,
 *          +15 u8 after, +16 u8 index, +17 u8 changed-index mask, +18 u16 0
 * A hit increments the sequence and stops with reason 4 unless pause, step or
 * a breakpoint already owns this prefetch; the state words are still updated. */
#define WATCH_MAX 8
#define WATCH_LOW 0x2000u
#define WATCH_HIGH 0xBFFFu
static struct{unsigned generation,count;UWORD address[WATCH_MAX];}watch_config;
static struct{unsigned applied,status,sequence;UWORD address;UBYTE before,after,index,mask;UWORD reserved;}watch_state;
static UWORD watch_address[WATCH_MAX];
static UBYTE watch_value[WATCH_MAX];
static unsigned watch_count;
void* a8_debug_watch_config(void){return &watch_config;}
void* a8_debug_watch_state(void){return &watch_state;}
/* True only for the proven machine and a RAM-attributed, CPU-visible address. */
static int watch_provable(UWORD address){
 return Atari800_machine_type==Atari800_MACHINE_800&&MEMORY_ram_size==48&&
  address>=WATCH_LOW&&address<=WATCH_HIGH&&MEMORY_attrib[address]==MEMORY_RAM;
}
static void watch_reject(void){watch_count=0;watch_state.status=2;}
/* Slow path. Reads MEMORY_mem directly: no hardware read, no I/O, no export. */
static int watch_check(void){
 if(watch_config.generation!=watch_state.applied){
  const unsigned wanted=watch_config.count;
  const unsigned generation=watch_config.generation;
  watch_count=0;watch_state.applied=generation;watch_state.status=0;
  if(wanted>WATCH_MAX){watch_reject();return 0;}
  for(unsigned i=0;i<wanted;i++){
   const UWORD address=watch_config.address[i];
   if(!watch_provable(address)){watch_reject();return 0;}
   for(unsigned j=0;j<i;j++)if(watch_address[j]==address){watch_reject();return 0;}
   watch_address[i]=address;
  }
  /* Baseline only: a new configuration never reports a hit. */
  for(unsigned i=0;i<wanted;i++)watch_value[i]=MEMORY_mem[watch_address[i]];
  watch_count=wanted;watch_state.status=wanted?1:0;
  return 0;
 }
 int hit=0;
 /* Pass 1: prove every watch is still RAM before touching hit state, so a
  * mapping change never yields a partial hit. */
 for(unsigned i=0;i<watch_count;i++)
  if(!watch_provable(watch_address[i])){watch_reject();return 0;}
 /* Pass 2: compare. */
 for(unsigned i=0;i<watch_count;i++){
  const UBYTE now=MEMORY_mem[watch_address[i]];
  if(now==watch_value[i])continue;
  if(!hit){
   watch_state.address=watch_address[i];watch_state.before=watch_value[i];
   watch_state.after=now;watch_state.index=(UBYTE)i;watch_state.mask=0;hit=1;
  }
  watch_state.mask|=(UBYTE)(1u<<i);
  watch_value[i]=now; /* Continue never retriggers the same value. */
 }
 if(hit)watch_state.sequence++;
 return hit;
}
void ATTIC_DebugBefore(UWORD pc,UBYTE a,UBYTE x,UBYTE y,UBYTE s,UBYTE p){
 const int watched=(watch_count||watch_config.generation!=watch_state.applied)?watch_check():0;
 int reason=requested?1:(step&&retired)?2:0;
 if(!reason)for(unsigned i=0;i<count;i++)if(points[i]==pc){reason=3;break;}
 if(!reason&&watched)reason=4;
 if(!reason)return;
 /* Action is returned when the suspended async call is resumed. */
 requested=0;retired=0;
 const int action=attic_wait_for_debugger(pc,a,x,y,s,p,reason);
 step=action==1;
 /* Resumed before the suspended opcode executes: apply any config the host
  * changed while stopped, so its baseline precedes the very next write. A new
  * configuration never reports a hit, so no second stop is needed. */
 if(watch_config.generation!=watch_state.applied)(void)watch_check();
}
void ATTIC_DebugRetired(int opcode){
 if(!step)return;
 switch(opcode){
  /* NMOS 6502 jam opcodes must never masquerade as successful steps. */
  case 0x02: case 0x12: case 0x22: case 0x32: case 0x42: case 0x52:
  case 0x62: case 0x72: case 0x92: case 0xb2: case 0xd2: case 0xf2:
   break;
  default: retired=1;
 }
}
