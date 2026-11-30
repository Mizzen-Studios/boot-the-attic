/* SPDX-License-Identifier: GPL-2.0-or-later */
/* Candidate sidecar only; normal Atari core is not modified or replaced. */
#include "atari.h"
#include "cpu.h"
#include "memory.h"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#include "antic.h"
#define ATTIC_ANTIC_TELEMETRY 1
EM_ASYNC_JS(int, attic_wait_for_debugger, (int pc,int a,int x,int y,int s,int p,int reason),{
  if(typeof Module.atticDebugStopped!=='function') throw new Error('Missing Atari debugger stop handler');
  return await Module.atticDebugStopped({pc,a,x,y,sp:s,flags:p,reason});
});
#else
extern int attic_wait_for_debugger(int pc,int a,int x,int y,int s,int p,int reason);
#endif

/* Host writes only these dedicated debugger inputs while Wasm is suspended.
 * Never expose a function that re-enters any live emulator code mid-frame.
 * Nothing in this file calls a native state export while suspended. */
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
/* Optional native Step Over / Step Out (resume actions 2 and 3).
 * Presence of export a8_debug_step_status with version==1 is the capability
 * probe; an older build treats actions 2/3 as plain continue, so the host must
 * not send them without the probe. All words are little-endian u32; the host
 * reads them while stopped and writes only `request`. The block is 44 bytes;
 * offsets +0..+36 are unchanged from the 40-byte layout.
 *   +0 version (1)   +4 sequence (++ each time an action 2/3 is armed or
 *   refused)
 *   +8 state   0 never armed, 2 completed (frame returned), 3 untracked,
 *              4 budget exhausted, 5 interrupted by pause/breakpoint/watch,
 *              6 Over of a non-JSR (validated plain single step)
 *   +12 kind (2 over, 3 out)   +16 cause (state 3 only, see CAUSE_*)
 *   +20 depth of proven open JSR frames   +24 instructions observed
 *   +28 budget in force   +32 request (host-writable: instruction budget for
 *   the next armed action; 0 = 100,000, clamped to 120,000)
 *   +36 last retired opcode
 *   +40 canStepOut: 1 only while stopped exactly at the entry of a JSR whose
 *   frame is proven (see below); otherwise 0.
 * Every Over/Out stop, including untracked and budget, reports reason 2,
 * unless a pause (1), breakpoint (3) or watch (4) owns the same boundary: those
 * win over completion, untracked and budget results, and the state is then 5.
 * At most `budget` instructions run; the stop happens before the next one.
 *
 * Proof uses only the prefetch PC/SP, the opcode ATTIC_DebugRetired reported
 * since the previous prefetch (exactly one must have retired), and stack page
 * $0100-$01FF bytes read from MEMORY_mem when MEMORY_attrib says RAM (no
 * hardware read, no export).
 *
 * Step Out anchor. An anchor exists only after an ordinary Step Into (action 1)
 * that stopped with reason 2 and a single retired JSR (0x20) where:
 *  - the three JSR bytes were plain RAM before the step and gave target T;
 *  - the next prefetch PC equals T;
 *  - SP decreased by exactly two;
 *  - the two pushed stack bytes (RAM) equal pc+2 of the JSR;
 *  - no watch hit shared the boundary.
 * The anchor keeps T, SP before/after, the pushed value and the expected
 * caller (pc+3). Any other resume (continue, step, Over, Out), any stop for
 * another reason, a JSR whose operands are not proven RAM, or an IRQ/NMI entry
 * (SP and PC then disagree) clears it. Out is accepted only when the stop PC
 * and SP still equal the anchor and the pushed stack bytes are unchanged;
 * otherwise it is refused (state 3, cause CAUSE_FRAME) without running.
 * The anchor is consumed by the Out that uses it.
 *
 * Tracked Out starts with that verified frame at depth 1 and completes only
 * when a retired RTS leaves that frame: SP+2, pre-execution stack bytes +1 ==
 * new PC, new PC == anchor caller, pre-RTS SP == anchor SP. An RTS with no
 * tracked frame is never success. Tail JMPs are followed; PLA/PLP above the
 * frame, BRK, RTI, TXS, TAS/LAS, jam/ESC opcodes, IRQ/NMI entry and any
 * unexplained SP change are untracked. Recursion is counted per frame. */
#define STEP_FRAMES 32
#define STEP_BUDGET_DEFAULT 100000u
#define STEP_BUDGET_MAX 120000u
enum{ST_DONE=2,ST_UNTRACKED=3,ST_BUDGET=4,ST_INTERRUPTED=5,ST_STEPPED=6};
enum{CAUSE_NONE=0,CAUSE_NO_RETIRE=1,CAUSE_OPCODE=2,CAUSE_SP=3,CAUSE_STACK_RAM=4,
 CAUSE_JSR=5,CAUSE_RTS=6,CAUSE_DEPTH=7,CAUSE_RANGE=8,CAUSE_FRAME=9};
static struct{unsigned version,sequence,state,kind,cause,depth,executed,budget,request,last_opcode,can_out;}
 step_status={1};
static struct{UWORD ret;UBYTE sp;}frames[STEP_FRAMES];
static struct{int valid;UWORD target,pushed,caller;UBYTE before,after;}anchor;
static struct{int armed;UWORD pc,target;UBYTE s;}pre; /* JSR about to be stepped */
static int track,last_op,retire_n,snap_ok;
static UWORD prev_pc;
static UBYTE prev_s,snap_lo,snap_hi;
void* a8_debug_step_status(void){return &step_status;}
static int stack_ram(unsigned s){return MEMORY_attrib[0x100+s]==MEMORY_RAM;}
static void track_snapshot(UWORD pc,UBYTE s){
 prev_pc=pc;prev_s=s;
 snap_ok=s<=0xFD&&stack_ram((unsigned)s+1)&&stack_ram((unsigned)s+2);
 if(snap_ok){snap_lo=MEMORY_mem[0x100+s+1];snap_hi=MEMORY_mem[0x100+s+2];}
}
static void track_arm(int kind,UWORD pc,UBYTE s){
 unsigned budget=step_status.request;
 if(!budget)budget=STEP_BUDGET_DEFAULT;
 if(budget>STEP_BUDGET_MAX)budget=STEP_BUDGET_MAX;
 step_status.sequence++;step_status.state=1;step_status.kind=(unsigned)kind;
 step_status.cause=0;step_status.depth=0;step_status.executed=0;
 step_status.budget=budget;step_status.last_opcode=0;
 track=1;retire_n=0;track_snapshot(pc,s);
}
/* The JSR's pushed bytes: high at $0100+before, low at $0100+before-1. */
static int pushed_matches(UBYTE before,UWORD expected){
 if(before<2||!stack_ram(before)||!stack_ram(before-1u))return 0;
 return (UWORD)((unsigned)MEMORY_mem[0x100+before]<<8|MEMORY_mem[0x100+before-1u])==expected;
}
/* Called after a Step Into retired; returns 1 when the JSR frame is proven. */
static int anchor_prove(UWORD pc,UBYTE s){
 if(!pre.armed||pre.s<2||s!=(UBYTE)(pre.s-2)||pc!=pre.target)return 0;
 if(!pushed_matches(pre.s,(UWORD)(pre.pc+2)))return 0;
 anchor.target=pre.target;anchor.before=pre.s;anchor.after=s;
 anchor.pushed=(UWORD)(pre.pc+2);anchor.caller=(UWORD)(pre.pc+3);
 return 1;
}
/* Step Out is allowed only at the anchored entry with the frame unaltered. */
static int anchor_usable(UWORD pc,UBYTE s){
 return anchor.valid&&pc==anchor.target&&s==anchor.after&&
  pushed_matches(anchor.before,anchor.pushed);
}
/* Capture the JSR operands before an ordinary step so the target is known. */
static void pre_capture(UWORD pc,UBYTE s){
 pre.armed=0;
 if(pc>0xFFFD||MEMORY_attrib[pc]!=MEMORY_RAM||MEMORY_attrib[pc+1u]!=MEMORY_RAM||
  MEMORY_attrib[pc+2u]!=MEMORY_RAM||MEMORY_mem[pc]!=0x20)return;
 pre.armed=1;pre.pc=pc;pre.s=s;
 pre.target=(UWORD)((unsigned)MEMORY_mem[pc+2u]<<8|MEMORY_mem[pc+1u]);
}
#define TRACK_FAIL(c) do{step_status.cause=(c);return ST_UNTRACKED;}while(0)
/* Runs at every prefetch while armed. Returns 0 to keep running or a final state.
 * n is the number of opcodes retired since the previous prefetch, op the last. */
static int track_step(UWORD pc,UBYTE s,int n,int op){
 unsigned depth=step_status.depth;
 const int simple=step_status.kind==2&&depth==0&&op!=0x20;
 step_status.executed++;
 if(n!=1)TRACK_FAIL(CAUSE_NO_RETIRE);
 step_status.last_opcode=(unsigned)op;
 switch(op){
  case 0x20: /* JSR */
   if(prev_s<2||s!=(UBYTE)(prev_s-2))TRACK_FAIL(CAUSE_SP);
   if(!pushed_matches(prev_s,(UWORD)(prev_pc+2)))TRACK_FAIL(CAUSE_JSR);
   if(depth>=STEP_FRAMES)TRACK_FAIL(CAUSE_DEPTH);
   frames[depth].ret=(UWORD)(prev_pc+3);frames[depth].sp=s;
   step_status.depth=++depth;
   break;
  case 0x60: /* RTS */
   if(!snap_ok)TRACK_FAIL(CAUSE_STACK_RAM);
   if(s!=(UBYTE)(prev_s+2)||pc!=(UWORD)(((unsigned)snap_hi<<8|snap_lo)+1))TRACK_FAIL(CAUSE_RTS);
   if(simple)return ST_STEPPED;
   if(depth==0)TRACK_FAIL(CAUSE_RTS); /* An unmatched RTS is never proof. */
   if(pc!=frames[depth-1].ret||prev_s!=frames[depth-1].sp)TRACK_FAIL(CAUSE_RTS);
   step_status.depth=--depth;
   if(depth==0)return ST_DONE;
   break;
  case 0x48: case 0x08: /* PHA PHP */
   if(s!=(UBYTE)(prev_s-1))TRACK_FAIL(CAUSE_SP);
   break;
  case 0x68: case 0x28: /* PLA PLP */
   if(s!=(UBYTE)(prev_s+1))TRACK_FAIL(CAUSE_SP);
   /* Never pop into or past the frame's return address. */
   if(!simple&&(!depth||(int)s>frames[depth-1].sp))TRACK_FAIL(CAUSE_RANGE);
   break;
  case 0x00: case 0x40: case 0x9A: case 0x9B: case 0xBB: /* BRK RTI TXS TAS LAS */
  case 0x02: case 0x12: case 0x22: case 0x32: case 0x42: case 0x52:
  case 0x62: case 0x72: case 0x92: case 0xb2: case 0xd2: case 0xf2:
   TRACK_FAIL(CAUSE_OPCODE);
  default:
   if(s!=prev_s)TRACK_FAIL(CAUSE_SP); /* includes IRQ/NMI entry (SP-3). */
 }
 if(simple)return ST_STEPPED;
 /* Checked last: the stop is before the (budget+1)th instruction. */
 if(step_status.executed>=step_status.budget)return ST_BUDGET;
 track_snapshot(pc,s);
 return 0;
}
/* No-snapshot cold replay marker (counting only; no state import, no clock).
 * a8_debug_cold_status() points at 16 bytes, little-endian u32:
 *   [version=1, ordinal, target, state]
 * ordinal counts every real ATTIC_DebugBefore since the first one in the
 * module (ROM code included), incremented before any stop decision.
 * state 0 off, 1 counting, 2 armed, 3 exact target reached, 4 cap exceeded.
 * State 4 is terminal: counting stops and ordinal stays frozen.
 * State 3 is observable (ordinal == target) for the whole time the
 * continuation is suspended at the exact prefetch. Once the host resumes
 * (Continue, any action), the NEXT actual prefetch releases it: state 1,
 * target 0, and that prefetch is counted as the next absolute ordinal
 * (target+1). The original target is never matched again, so the marker
 * cannot fire twice. The release is plain native bookkeeping: no JS export
 * is called inside the Asyncify suspension. The cap check follows the
 * release, so a target of COLD_CAP ends in state 4 at the next prefetch.
 * a8_debug_cold_enable() returns 1 once, and only before the first
 * ATTIC_DebugBefore ever ran; every other call returns 0 and changes nothing.
 * a8_debug_cold_arm(target) returns 1 only in state 1 with
 * ordinal < target <= COLD_CAP; otherwise 0 and nothing changes.
 * When the ordinal reaches the armed target the CPU stops before that
 * opcode with reason 5, unless pause, step, a breakpoint or a watch already
 * owns the boundary (that reason is reported; state is still 3). Reason 5 is
 * never produced when not armed. While disabled the hook costs one branch
 * plus one unconditional store (the "hook has run" marker). */
#define COLD_CAP 100000000u
static struct{unsigned version,ordinal,target,state;}cold_status={1};
static unsigned cold_seen,cold_enabled_once,cold_release;
void* a8_debug_cold_status(void){return &cold_status;}
int a8_debug_cold_enable(void){
 if(cold_seen||cold_enabled_once)return 0;
 cold_enabled_once=1;cold_status.ordinal=0;cold_status.target=0;cold_status.state=1;
 return 1;
}
int a8_debug_cold_arm(unsigned target){
 if(cold_status.state!=1||target==0||target>COLD_CAP||target<=cold_status.ordinal)return 0;
 cold_status.target=target;cold_status.state=2;return 1;
}
/* Slow path, only while state is nonzero. Returns 1 at the exact target. */
static int cold_tick(void){
 unsigned state=cold_status.state;
 if(state==3){
  /* Only reachable at a prefetch after a resume: release, then count it. */
  if(!cold_release)return 0;
  cold_release=0;cold_status.target=0;cold_status.state=state=1;
 }
 if(state>2)return 0;
 if(cold_status.ordinal>=COLD_CAP){cold_status.state=4;return 0;}
 cold_status.ordinal++;
 if(state==2&&cold_status.ordinal==cold_status.target){cold_status.state=3;return 1;}
 return 0;
}
#ifdef ATTIC_ANTIC_TELEMETRY
/* ANTIC display-list telemetry prototype (Emscripten build only).
 * a8_debug_antic_snapshot() returns a static 104-byte packet. The host calls
 * it only during worker initialization to learn the pointer, and reads the
 * packet only while Wasm is suspended; it never re-enters the emulator.
 *   +0 ABI (1)  +1 status (0 unavailable, 1 present)  +2 raw ANTIC_DMACTL
 *   +3 raw ANTIC_CHBASE  +4..5 u16 LE live display-list fetch cursor
 *   (ANTIC_dlist: the current hardware cursor, not the frame start)
 *   +6..7 u16 LE payload length (96 or 0)  +8..103 payload.
 * The payload is a read-only view of the upcoming display-list bytes, not a
 * rendered screen. Byte i is MEMORY_mem[(cursor&0xfc00)|((cursor+i)&0x3ff)],
 * matching ANTIC's 1 KiB display-list wrap. It is captured once per real
 * debugger stop and only for an Atari 800 with 48 KiB, display-list DMA on
 * (DMACTL bit 0x20) and every byte read in plain RAM $2000..$BFFF. Otherwise
 * the whole packet is zeroed except the ABI byte (no stale bytes). Reads use
 * MEMORY_mem directly: no ANTIC_GetDLWord, no MEMORY_GetByte, no hardware
 * read. Only this static packet is written. */
#define ANTIC_PACKET_SIZE 104u
#define ANTIC_PAYLOAD 96u
static UBYTE antic_packet[ANTIC_PACKET_SIZE];
void* a8_debug_antic_snapshot(void){return antic_packet;}
static UWORD antic_address(UWORD cursor,unsigned i){
 return (UWORD)((cursor&0xfc00u)|((unsigned)(cursor+i)&0x3ffu));
}
static int antic_provable(UWORD cursor){
 if(Atari800_machine_type!=Atari800_MACHINE_800||MEMORY_ram_size!=48)return 0;
 for(unsigned i=0;i<ANTIC_PAYLOAD;i++){
  const UWORD address=antic_address(cursor,i);
  if(address<WATCH_LOW||address>WATCH_HIGH||MEMORY_attrib[address]!=MEMORY_RAM)return 0;
 }
 return 1;
}
static void antic_capture(void){
 const UBYTE dmactl=ANTIC_DMACTL,chbase=ANTIC_CHBASE;
 const UWORD cursor=ANTIC_dlist;
 for(unsigned i=0;i<ANTIC_PACKET_SIZE;i++)antic_packet[i]=0;
 antic_packet[0]=1;
 if(!(dmactl&0x20)||!antic_provable(cursor))return;
 antic_packet[1]=1;antic_packet[2]=dmactl;antic_packet[3]=chbase;
 antic_packet[4]=(UBYTE)(cursor&0xff);antic_packet[5]=(UBYTE)(cursor>>8);
 antic_packet[6]=(UBYTE)ANTIC_PAYLOAD;antic_packet[7]=0;
 for(unsigned i=0;i<ANTIC_PAYLOAD;i++)antic_packet[8+i]=MEMORY_mem[antic_address(cursor,i)];
}
#endif
void ATTIC_DebugBefore(UWORD pc,UBYTE a,UBYTE x,UBYTE y,UBYTE s,UBYTE p){
 const int n=retire_n,op=last_op;
 retire_n=0;
 cold_seen=1;
 const int cold_hit=cold_status.state?cold_tick():0;
 const int watched=(watch_count||watch_config.generation!=watch_state.applied)?watch_check():0;
 const int tracked=track?track_step(pc,s,n,op):0;
 /* Pause, then an ordinary step, then breakpoint and watch evidence take the
  * boundary before a tracked Over/Out result does. */
 int reason=requested?1:(step&&retired)?2:0;
 if(!reason)for(unsigned i=0;i<count;i++)if(points[i]==pc){reason=3;break;}
 if(!reason&&watched)reason=4;
 if(!reason&&tracked)reason=2;
 if(!reason&&cold_hit)reason=5;
 if(!reason){pre.armed=0;return;}
 /* Anchor only from a clean ordinary-step stop on a proven JSR. */
 anchor.valid=reason==2&&step&&retired&&!watched&&!track&&n==1&&op==0x20&&anchor_prove(pc,s);
 step_status.can_out=anchor.valid?1u:0u;
 pre.armed=0;
 if(track){step_status.state=(reason==2&&tracked)?(unsigned)tracked:ST_INTERRUPTED;track=0;}
 requested=0;retired=0;
 int action;
#ifdef ATTIC_ANTIC_TELEMETRY
 antic_capture(); /* once per stop; refused Step Out repeats keep this packet */
#endif
 for(;;){
  /* Action is returned when the suspended async call is resumed. */
  action=attic_wait_for_debugger(pc,a,x,y,s,p,reason);
  step=action==1;
  if(action!=3)break;
  if(anchor_usable(pc,s))break;
  /* Fail closed: refuse without executing and stop again at this boundary. */
  step_status.sequence++;step_status.state=ST_UNTRACKED;step_status.kind=3;
  step_status.cause=CAUSE_FRAME;step_status.depth=0;step_status.executed=0;
  step_status.budget=0;step_status.last_opcode=0;
  anchor.valid=0;step_status.can_out=0;reason=2;
 }
 /* State 3 stayed visible during the suspension; the next prefetch releases it. */
 if(cold_status.state==3)cold_release=1;
 /* Armed after resume so the proof starts from the memory the host left. */
 pre.armed=0;
 if(action==1)pre_capture(pc,s);
 if(action==2)track_arm(2,pc,s);
 if(action==3){
  track_arm(3,pc,s);
  frames[0].ret=anchor.caller;frames[0].sp=anchor.after;step_status.depth=1;
 }
 /* Every resume consumes or invalidates the anchor. */
 anchor.valid=0;step_status.can_out=0;
 /* Resumed before the suspended opcode executes: apply any config the host
  * changed while stopped, so its baseline precedes the very next write. A new
  * configuration never reports a hit, so no second stop is needed. */
 if(watch_config.generation!=watch_state.applied)(void)watch_check();
}
void ATTIC_DebugRetired(int opcode){
 if(!(step|track))return;
 retire_n++;last_op=opcode;
 if(!step)return;
 switch(opcode){
  /* NMOS 6502 jam opcodes must never masquerade as successful steps. */
  case 0x02: case 0x12: case 0x22: case 0x32: case 0x42: case 0x52:
  case 0x62: case 0x72: case 0x92: case 0xb2: case 0xd2: case 0xf2:
   break;
  default: retired=1;
 }
}

#ifdef ATTIC_STEP_FIXTURE
/* Host-only fixture, not part of the Wasm build and not run by this change:
 *   cc -DATTIC_STEP_FIXTURE -I<atari800/src> -I<build/src> debug-bridge.c
 * It supplies its own memory model and drives the hooks with scripted stops. */
#include <stdio.h>
#include <string.h>
UBYTE MEMORY_mem[65536+2];
UBYTE MEMORY_attrib[65536];
int MEMORY_ram_size=48;
int Atari800_machine_type=Atari800_MACHINE_800;
static int fx_actions[4],fx_reasons[4],fx_i;
/* Cold marker as seen while suspended (what the host reads while stopped). */
static unsigned fx_cold_state[4],fx_cold_ordinal[4],fx_cold_target[4];
int attic_wait_for_debugger(int pc,int a,int x,int y,int s,int p,int reason){
 (void)pc;(void)a;(void)x;(void)y;(void)s;(void)p;
 fx_cold_state[fx_i]=cold_status.state;fx_cold_ordinal[fx_i]=cold_status.ordinal;
 fx_cold_target[fx_i]=cold_status.target;
 fx_reasons[fx_i]=reason;return fx_actions[fx_i++];
}
static void fx_cold_reset(void){
 memset(&cold_status,0,sizeof cold_status);cold_status.version=1;
 cold_seen=0;cold_enabled_once=0;cold_release=0;
}
static void fx_reset(void){
 memset(MEMORY_mem,0,sizeof MEMORY_mem);memset(MEMORY_attrib,MEMORY_RAM,sizeof MEMORY_attrib);
 memset(&step_status,0,sizeof step_status);step_status.version=1;
 memset(&anchor,0,sizeof anchor);memset(&pre,0,sizeof pre);
 track=0;step=0;retired=0;requested=1;count=0;retire_n=0;fx_i=0;
 fx_actions[0]=1;fx_actions[1]=3;fx_actions[2]=0;
}
/* Pause stop at $1000 (JSR $2000), step into it, then Out. */
static void fx_enter(void){
 fx_reset();
 MEMORY_mem[0x1000]=0x20;MEMORY_mem[0x1001]=0x00;MEMORY_mem[0x1002]=0x20;
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0);
 ATTIC_DebugRetired(0x20);
 MEMORY_mem[0x1F0]=0x10;MEMORY_mem[0x1EF]=0x02; /* pushed $1002 */
 ATTIC_DebugBefore(0x2000,0,0,0,0xEE,0);
}
static int fx_fail(const char*what){printf("FAIL %s\n",what);return 1;}
int main(void){
 int bad=0;
 /* Tail JMP then RTS returns to the proven caller $1003. */
 fx_enter();
 if(!(fx_reasons[1]==2&&step_status.kind==3&&step_status.depth==1))bad|=fx_fail("out arm");
 ATTIC_DebugRetired(0x4C);ATTIC_DebugBefore(0x3000,0,0,0,0xEE,0);
 ATTIC_DebugRetired(0x60);ATTIC_DebugBefore(0x1003,0,0,0,0xF0,0);
 if(!(step_status.state==ST_DONE&&fx_reasons[2]==2))bad|=fx_fail("tail jmp rts");
 /* PLA PLA JMP reaching the same final PC/SP is never success. */
 fx_enter();
 ATTIC_DebugRetired(0x68);ATTIC_DebugBefore(0x2001,0,0,0,0xEF,0);
 if(!(step_status.state==ST_UNTRACKED&&step_status.cause==CAUSE_RANGE))bad|=fx_fail("pla");
 /* Cold markers: all other stop sources off. */
 fx_cold_reset();
 fx_reset();requested=0;
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0); /* disabled: no count, no stop */
 if(!(cold_status.ordinal==0&&fx_i==0&&a8_debug_cold_enable()==0))bad|=fx_fail("cold late enable");
 fx_cold_reset();
 fx_reset();requested=0;fx_actions[0]=0;
 if(!(a8_debug_cold_arm(1)==0&&a8_debug_cold_enable()==1&&a8_debug_cold_enable()==0))bad|=fx_fail("cold enable");
 if(!(a8_debug_cold_arm(0)==0&&a8_debug_cold_arm(COLD_CAP+1)==0&&a8_debug_cold_arm(3)==1&&a8_debug_cold_arm(4)==0))bad|=fx_fail("cold arm");
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0);ATTIC_DebugBefore(0x1001,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==2&&cold_status.state==2&&fx_i==0))bad|=fx_fail("cold count");
 ATTIC_DebugBefore(0x1002,0,0,0,0xF0,0);
 /* State 3 is visible while suspended at the exact prefetch. */
 if(!(cold_status.ordinal==3&&cold_status.state==3&&fx_i==1&&fx_reasons[0]==5&&
  fx_cold_state[0]==3&&fx_cold_ordinal[0]==3&&fx_cold_target[0]==3))bad|=fx_fail("cold stop");
 /* Still observable after Continue returned, until the next actual prefetch. */
 if(!(cold_status.state==3&&cold_status.target==3&&cold_release==1))bad|=fx_fail("cold held");
 ATTIC_DebugBefore(0x1003,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==4&&cold_status.state==1&&cold_status.target==0&&fx_i==1&&cold_release==0))bad|=fx_fail("cold next ordinal 4");
 /* The original target never fires again; counting continues without stops. */
 ATTIC_DebugBefore(0x1004,0,0,0,0xF0,0);ATTIC_DebugBefore(0x1005,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==6&&cold_status.state==1&&fx_i==1))bad|=fx_fail("cold no duplicate");
 /* Re-arming for an ordinal already passed is refused; a later one works. */
 if(!(a8_debug_cold_arm(3)==0&&a8_debug_cold_arm(6)==0&&a8_debug_cold_arm(7)==1))bad|=fx_fail("cold rearm");
 fx_actions[1]=0;
 ATTIC_DebugBefore(0x1006,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==7&&cold_status.state==3&&fx_i==2&&fx_reasons[1]==5&&fx_cold_ordinal[1]==7))bad|=fx_fail("cold second stop");
 /* A breakpoint at the target keeps priority; state 3 is still observable. */
 fx_cold_reset();
 fx_reset();requested=0;fx_actions[0]=0;count=1;points[0]=0x1000;
 a8_debug_cold_enable();a8_debug_cold_arm(1);
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0);
 if(!(cold_status.state==3&&fx_reasons[0]==3&&fx_cold_state[0]==3&&fx_cold_ordinal[0]==1))bad|=fx_fail("cold priority");
 count=0;
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==2&&cold_status.state==1&&cold_status.target==0&&fx_i==1))bad|=fx_fail("cold priority release");
 /* Pause at the target keeps priority as well. */
 fx_cold_reset();
 fx_reset();requested=1;fx_actions[0]=0;count=0;
 a8_debug_cold_enable();a8_debug_cold_arm(1);
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0);
 if(!(cold_status.state==3&&fx_reasons[0]==1&&fx_cold_state[0]==3))bad|=fx_fail("cold pause priority");
 /* Cap: counting past the cap is terminal. */
 fx_cold_reset();
 fx_reset();requested=0;count=0;a8_debug_cold_enable();cold_status.ordinal=COLD_CAP;
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==COLD_CAP&&cold_status.state==4&&fx_i==0&&a8_debug_cold_arm(COLD_CAP)==0))bad|=fx_fail("cold cap");
 ATTIC_DebugBefore(0x1001,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==COLD_CAP&&cold_status.state==4&&fx_i==0))bad|=fx_fail("cold cap terminal");
 /* Target exactly at the cap stops once, then the next prefetch ends in state 4. */
 fx_cold_reset();
 fx_reset();requested=0;count=0;fx_actions[0]=0;a8_debug_cold_enable();cold_status.ordinal=COLD_CAP-1u;
 if(!(a8_debug_cold_arm(COLD_CAP)==1))bad|=fx_fail("cold cap arm");
 ATTIC_DebugBefore(0x1000,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==COLD_CAP&&cold_status.state==3&&fx_i==1&&fx_reasons[0]==5))bad|=fx_fail("cold cap target");
 ATTIC_DebugBefore(0x1001,0,0,0,0xF0,0);
 if(!(cold_status.ordinal==COLD_CAP&&cold_status.state==4&&fx_i==1&&a8_debug_cold_arm(COLD_CAP)==0))bad|=fx_fail("cold cap after target");
 puts(bad?"FIXTURE FAILED":"FIXTURE OK");
 return bad;
}
#endif
