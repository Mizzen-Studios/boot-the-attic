/* SPDX-License-Identifier: GPL-2.0-or-later */
/* Candidate sidecar only; normal Atari core is not modified or replaced. */
#include "atari.h"
#include "cpu.h"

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
void ATTIC_DebugBefore(UWORD pc,UBYTE a,UBYTE x,UBYTE y,UBYTE s,UBYTE p){
 int reason=requested?1:(step&&retired)?2:0;
 if(!reason)for(unsigned i=0;i<count;i++)if(points[i]==pc){reason=3;break;}
 if(!reason)return;
 /* Action is returned when the suspended async call is resumed. */
 requested=0;retired=0;
 const int action=attic_wait_for_debugger(pc,a,x,y,s,p,reason);
 step=action==1;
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
