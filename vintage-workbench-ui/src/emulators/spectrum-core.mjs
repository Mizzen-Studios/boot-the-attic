// Focused 48K Spectrum hardware: real Z80 execution, RAM, ULA bitmap/attributes,
// keyboard matrix, Kempston joystick and a 32-T-state 50.08 Hz interrupt line.
// No firmware is bundled. Optional caller-supplied 16 KiB ROM stays local.
import Z80 from '../vendor/minzx/z80.mjs';
import {SPECTRUM_WIDTH as W,SPECTRUM_HEIGHT as H,SPECTRUM_FRAME_TSTATES,parseSpectrumSnapshot,validateSpectrumROM,SPECTRUM_SCREEN_START,SPECTRUM_SCREEN_BYTES,SPECTRUM_PALETTE,drawSpectrumScreen} from './spectrum-format.mjs';
const ROWS=[['ShiftLeft','KeyZ','KeyX','KeyC','KeyV'],['KeyA','KeyS','KeyD','KeyF','KeyG'],['KeyQ','KeyW','KeyE','KeyR','KeyT'],['Digit1','Digit2','Digit3','Digit4','Digit5'],['Digit0','Digit9','Digit8','Digit7','Digit6'],['KeyP','KeyO','KeyI','KeyU','KeyY'],['Enter','KeyL','KeyK','KeyJ','KeyH'],['Space','ShiftRight','KeyM','KeyN','KeyB']];
const JOY={ArrowRight:1,ArrowLeft:2,ArrowDown:4,ArrowUp:8,Space:16};
// Opt-in startup sampler: one fixed ULA attribute cell (row 12, column 15) and the number
// of early completed frames in which the worker may report it.
export const SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS=0x598f,SPECTRUM_STARTUP_ATTRIBUTE_FRAMES=60;
// Opt-in startup cell scan: the whole 32 x 24 attribute map (768 bytes from 0x5800), no fixed cell.
export const SPECTRUM_STARTUP_CELL_BASE=0x5800,SPECTRUM_STARTUP_CELL_COUNT=768;
export function createSpectrumCore(input, {rom, format} = {}) {
  if (rom !== undefined) validateSpectrumROM(rom);
  const snapshot = input === undefined ? null : parseSpectrumSnapshot(input, {format, allowROM:!!rom});
  if (!snapshot && !rom) throw new Error('Select a 48K snapshot or your own 16 KiB Spectrum firmware.');
  const memory = new Uint8Array(65536);
  if (rom) memory.set(rom, 0);
  if (snapshot) memory.set(snapshot.memory, 0x4000);
  const held = new Set(); let border=snapshot?.border || 0, frames=0, disposed=false, cycles=snapshot?.tstates || 0, totalTstates=0, beeper=0, sampleIndex=0;
  const ioRead = port => {
    if((port&0xff)===0x1f)return Object.entries(JOY).reduce((value,[key,bit])=>value|(held.has(key)?bit:0),0);
    if(!(port&1)){let value=0xff;for(let row=0;row<8;row++)if(!(port&(1<<(row+8))))for(let bit=0;bit<5;bit++)if(held.has(ROWS[row][bit]))value&=~(1<<bit);return value;}
    return 0xff;
  };
  // Value-change watchpoints. watchOn is only true during a command that asked
  // for them; ordinary calls pay one boolean test per RAM write and allocate nothing.
  const NO_WATCHES=Object.freeze([]);
  let watchList=NO_WATCHES,watchOn=false,watchHit=null,writerInterrupt=false,writerPc=0;
  const cpu=new Z80({mem_read(address){address&=0xffff;if(address<0x4000 && !rom)throw new Error('This program accessed the missing Spectrum ROM. Select your own 16 KiB 48K firmware, or use ROM-free homebrew.');return memory[address];},mem_write(address,value){address&=0xffff;if(address>=0x4000){value&=255;
    if(watchOn&&watchHit===null&&memory[address]!==value){for(let i=0;i<watchList.length;i++)if(watchList[i]===address){watchHit={address,before:memory[address],value,writer:writerInterrupt?'interrupt':'instruction',pc:writerPc};break;}}
    memory[address]=value;}},io_read:ioRead,io_write(port,value){if(!(port&1)){border=value&7;beeper=(value&16?0.2:0)+(value&8?0.04:0);}}});
  if (snapshot) cpu.setState({...cpu.getState(), ...snapshot.state});
  else { const state=cpu.getState(); state.sp=0xffff; cpu.setState(state); }
  const display=memory.subarray(SPECTRUM_SCREEN_START,SPECTRUM_SCREEN_START+SPECTRUM_SCREEN_BYTES);
  const screenFlash=()=> (frames&31)>=16;
  const render=()=>{
    const rgba=new Uint8ClampedArray(W*H*4),bg=SPECTRUM_PALETTE[border];
    for(let i=0;i<rgba.length;i+=4)rgba.set(bg,i);
    drawSpectrumScreen(display,screenFlash(),rgba,W,32,24);
    return rgba;
  };
  let interruptPrepared=false,skipBreakpoint=null,interruptTaken=false,lastRendered=false;
  // Cheap PC/SP mirror (refreshed once per retired instruction) and the bounded
  // call-frame tracker. Frames are only created/popped from observed CALL/RST/RET
  // outcomes (SP delta, pushed return bytes, resumed PC). Anything else drops them.
  const MAX_FRAMES=64,DEBUG_MAX_TSTATES=2*SPECTRUM_FRAME_TSTATES,DEBUG_MAX_INSTRUCTIONS=DEBUG_MAX_TSTATES>>2;
  const calls=[],NO_AUDIO={push(){}};
  let curPc=0,curSp=0;
  const sync=()=>{const s=cpu.getState();curPc=s.pc;curSp=s.sp;};
  sync();
  function prepareInstruction(){
    if(interruptPrepared)return;
    if(cycles<32){
      const p=curPc,s=curSp;
      writerInterrupt=true;writerPc=p;
      try{cpu.interrupt(false,0xff);}finally{writerInterrupt=false;}
      sync();
      // An accepted interrupt pushes PC (and moves PC); frames are not trusted past it.
      if(curPc!==p||curSp!==s){calls.length=0;interruptTaken=true;}
    }
    interruptPrepared=true;
  }
  // Executes one instruction and classifies call/return evidence.
  // Returns {call:frame}, {ret:frame}, {invalid:true} or null.
  function runTracked(audio){
    const pc=curPc,sp=curSp,halted=cpu.is_halted();
    let kind=0,len=0,target=0,addr=0;
    if(!halted){
      const op=memory[pc];
      if(op===0xcd||(op&0xc7)===0xc4){kind=1;len=3;target=memory[(pc+1)&0xffff]|(memory[(pc+2)&0xffff]<<8);}
      else if((op&0xc7)===0xc7){kind=1;len=1;target=op&0x38;}
      else if(op===0xc9||(op&0xc7)===0xc0){kind=2;len=1;}
      else if(op===0xed&&(memory[(pc+1)&0xffff]&0xc7)===0x45){kind=2;len=2;}
      if(kind===2)addr=memory[sp]|(memory[(sp+1)&0xffff]<<8);
    }
    writerInterrupt=false;writerPc=pc;
    lastRendered=executeInstruction(audio);
    sync();
    let ev=null;
    if(kind===1){
      const ret=(pc+len)&0xffff;
      if(curSp===((sp-2)&0xffff)&&curPc===target&&memory[curSp]===(ret&255)&&memory[(curSp+1)&0xffff]===(ret>>8)){
        const f={ret,spAfter:curSp,spReturn:sp,from:pc};
        calls.push(f);if(calls.length>MAX_FRAMES)calls.shift();
        ev={call:f};
      }else if(!(curPc===ret&&curSp===sp)){calls.length=0;ev={invalid:true};}
    }else if(kind===2){
      if(curSp===((sp+2)&0xffff)&&curPc===addr){
        const top=calls[calls.length-1];
        if(top&&top.spAfter===sp&&top.spReturn===curSp&&top.ret===addr){calls.pop();ev={ret:top};}
        else if(top){calls.length=0;ev={invalid:true};}
      }else if(!(curPc===((pc+len)&0xffff)&&curSp===sp)){calls.length=0;ev={invalid:true};}
    }
    // Wrap-safe depth relative to the top frame's SP after its push. Inside the
    // callee SP is at or below spAfter (modular distance 0 or >=0x8000). Any
    // distance 1..0x7fff means SP rose to or past the saved return slot without
    // an observed RET, and the saved return bytes must also be unchanged.
    if(calls.length&&!topIntact()){calls.length=0;if(!ev)ev={invalid:true};}
    return ev;
  }
  function topIntact(){
    const top=calls[calls.length-1];
    if(!top)return false;
    const d=(curSp-top.spAfter)&0xffff;
    return d===0||d>=0x8000?
      memory[top.spAfter]===(top.ret&255)&&memory[(top.spAfter+1)&0xffff]===(top.ret>>8):false;
  }
  function executeInstruction(audio){
    interruptPrepared=false;
    const n=cpu.run_instruction();
    if(!Number.isFinite(n)||n<=0||n>1000)throw new Error('Invalid Z80 instruction cycle count.');
    cycles+=n;totalTstates+=n;
    while((sampleIndex+1)*3500000<=totalTstates*44100){audio.push(beeper);sampleIndex++;}
    if(cycles<SPECTRUM_FRAME_TSTATES)return false;
    cycles-=SPECTRUM_FRAME_TSTATES;frames++;
    return true;
  }
  function result(audio,rendered,debug){
    return {frames,rgba:rendered?render():null,audio:Float32Array.from(audio),sampleRate:44100,debug};
  }
  function debugSnapshot(reason,address,hit){
    const state=cpu.getState();
    const watches=watchList.length?watchList.map(a=>({address:a,value:memory[a]})):[];
    return {reason,...(reason==='watchpoint'&&hit?{watchHit:hit}:null),watches,atInstruction:!cpu.is_halted(),canStepOut:calls.length>0&&!cpu.is_halted()&&topIntact(),callDepth:calls.length,pc:state.pc,sp:state.sp,a:state.a,b:state.b,c:state.c,d:state.d,
      e:state.e,h:state.h,l:state.l,ix:state.ix,iy:state.iy,flags:state.flags,
      address,screenBytes:display.slice(),screenFlash:screenFlash(),ram:memory.slice(address,address+16),opcode:memory.slice(state.pc,state.pc+3),fetchBytes:state.pc>=0x4000||rom?memory.slice(state.pc,state.pc+24):null};
  }
  const live=()=>{if(disposed)throw new Error('Spectrum core was disposed.');};
  // Opaque same-core capture handles. Data lives only in this WeakMap; the
  // handle exposes no bytes. The ROM is not serialized (it is this core's own).
  const captured=new WeakMap();
  const finiteInt=(v,min=0)=>Number.isFinite(v)&&Number.isInteger(v)&&v>=min;
  // Validates and arms watches for one command; returns false-y state on throw.
  function armWatches(watches,watchChanges){
    if(!Array.isArray(watches)||watches.length>8||typeof watchChanges!=='boolean'||
      watches.some((a,i)=>!Number.isInteger(a)||a<0x4000||a>0xffff||watches.indexOf(a)!==i))
      throw new Error('Invalid Spectrum watchpoints.');
    watchList=watches.length?watches.slice():NO_WATCHES;
    watchOn=watchChanges&&watches.length>0;watchHit=null;
  }
  function disarmWatches(){watchOn=false;watchHit=null;watchList=NO_WATCHES;writerInterrupt=false;}
  function takeHit(){const h=watchHit;watchHit=null;return h;}
  function runFrame(count,breakpoints,address){
      if(!Number.isInteger(count)||count<1||count>3)throw new Error('Spectrum frame count must be 1–3.');
      if(!Array.isArray(breakpoints)||breakpoints.length>32||breakpoints.some(pc=>!Number.isInteger(pc)||pc<(rom?0:0x4000)||pc>0xffff))
        throw new Error('Invalid Spectrum breakpoints.');
      if(!Number.isInteger(address)||address<0x4000||address>0xfff0)throw new Error('Invalid Spectrum debug RAM address.');
      const points=new Set(breakpoints),audio=[],startingFrames=frames;
      let skip=skipBreakpoint;skipBreakpoint=null;
      while(frames<startingFrames+count){
        prepareInstruction();
        if(watchHit){skipBreakpoint=null;return result(audio,frames>startingFrames,debugSnapshot('watchpoint',address,takeHit()));}
        interruptTaken=false;
        if(points.size&&!cpu.is_halted()){
          const pc=curPc;
          if(pc!==skip&&points.has(pc)){skipBreakpoint=pc;return result(audio,frames>startingFrames,debugSnapshot('breakpoint',address));}
          skip=null;
        }
        runTracked(audio);
        if(watchHit){skipBreakpoint=null;return result(audio,frames>startingFrames,debugSnapshot('watchpoint',address,takeHit()));}
      }
      return result(audio,true,null);
  }
  function runDebug(mode,address,breakpoints){
      if(!['inspect','step','over','out'].includes(mode)||!Number.isInteger(address)||address<0x4000||address>0xfff0)throw new Error('Invalid Spectrum debugger request.');
      if(!Array.isArray(breakpoints)||breakpoints.length>32||breakpoints.some(pc=>!Number.isInteger(pc)||pc<(rom?0:0x4000)||pc>0xffff))
        throw new Error('Invalid Spectrum breakpoints.');
      if(mode==='inspect')return result([],false,debugSnapshot('paused',address));
      prepareInstruction();
      if(watchHit){skipBreakpoint=null;return result([],false,debugSnapshot('watchpoint',address,takeHit()));}
      if(mode==='step'){
        interruptTaken=false;
        // While halted and without an accepted interrupt, one Z80 core tick
        // is a refresh cycle, not a retired opcode. Stay paused and say so.
        if(cpu.is_halted())return result([],false,debugSnapshot('halted',address));
        skipBreakpoint=null;
        const audio=[];runTracked(audio);
        if(watchHit)return result(audio,lastRendered,debugSnapshot('watchpoint',address,takeHit()));
        return result(audio,lastRendered,debugSnapshot('step',address));
      }
      // Step Over / Step Out: bounded, honors user breakpoints in callees, never
      // plays audio (samples are discarded), and renders once for all frames crossed.
      skipBreakpoint=null;
      const startFrames=frames,startT=totalTstates,points=new Set(breakpoints);
      const finish=reason=>{
        const r=result([],frames>startFrames,debugSnapshot(reason,address,reason==='watchpoint'?takeHit():null));
        r.framesAdvanced=frames-startFrames;r.tstates=totalTstates-startT;
        return r;
      };
      if(interruptTaken){interruptTaken=false;return finish('untracked');}
      if(cpu.is_halted())return finish('halted');
      let target=null;
      if(mode==='out'){target=calls[calls.length-1];if(!target)return finish('untracked');}
      for(let n=0;;n++){
        if(n>0){
          prepareInstruction();
          if(watchHit)return finish('watchpoint');
          if(interruptTaken){interruptTaken=false;return finish('untracked');}
          if(cpu.is_halted())return finish('halted');
          if(points.has(curPc)){skipBreakpoint=curPc;return finish('breakpoint');}
          if(totalTstates-startT>=DEBUG_MAX_TSTATES||n>=DEBUG_MAX_INSTRUCTIONS)return finish('limit');
        }
        const ev=runTracked(NO_AUDIO);
        if(watchHit)return finish('watchpoint');
        if(ev&&ev.invalid)return finish('untracked');
        if(n===0&&mode==='over'){
          if(!ev||!ev.call)return finish(cpu.is_halted()?'halted':'step');
          target=ev.call;
        }
        if(ev&&ev.ret===target&&target)return finish(mode==='out'?'return':'step');
        // Target frame evicted by the 64-frame cap: it can no longer be observed.
        if(target&&!calls.includes(target))return finish('untracked');
      }
  }
  return {
    debugAdvancedSupported:true,
    captureState(){
      live();
      const data={
        cpu:structuredClone(cpu.getState()),
        ram:memory.slice(0x4000),
        border,frames,cycles,totalTstates,beeper,sampleIndex,interruptPrepared,skipBreakpoint,
      };
      const handle=Object.freeze(Object.create(null));
      captured.set(handle,Object.freeze(data));
      return handle;
    },
    restoreState(handle){
      live();
      const data=(handle!==null&&typeof handle==='object')?captured.get(handle):undefined;
      if(!data)throw new Error('Invalid Spectrum state handle.');
      if(data.ram.length!==0x10000-0x4000||!finiteInt(data.frames)||!finiteInt(data.cycles)||!finiteInt(data.totalTstates)||!finiteInt(data.sampleIndex)||
        !Number.isInteger(data.border)||data.border<0||data.border>7)throw new Error('Invalid Spectrum state handle.');
      // Everything validated; mutate now. Never executes an instruction.
      memory.set(data.ram,0x4000);
      cpu.setState(structuredClone(data.cpu));
      border=data.border;frames=data.frames;cycles=data.cycles;totalTstates=data.totalTstates;
      beeper=data.beeper;sampleIndex=data.sampleIndex;interruptPrepared=data.interruptPrepared;skipBreakpoint=data.skipBreakpoint;
      held.clear();
      // Policy: Restore invalidates every tracked frame; none are captured.
      calls.length=0;interruptTaken=false;watchHit=null;sync();
      return true;
    },
    debugWatchesSupported:true,
    frame(count=1,breakpoints=[],address=0x4000,watches=[],watchChanges=false){
      live();
      armWatches(watches,watchChanges);
      try{return runFrame(count,breakpoints,address);}finally{disarmWatches();}
    },
    debug(mode,address=0x4000,breakpoints=[],watches=[],watchChanges=false){
      live();
      armWatches(watches,watchChanges);
      try{return runDebug(mode,address,breakpoints);}finally{disarmWatches();}
    },
    // Read-only: one live ULA attribute byte at a completed-frame boundary. Never runs an instruction.
    readStartupAttribute(){live();return {frames,address:SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS,attribute:memory[SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS]};},
    // Read-only: scans all 768 live ULA attribute bytes at a completed-frame boundary and counts the non-zero ones. Only when exactly
    // one is non-zero are its address, byte, row and column reported (row/column derived from the address). Never runs an instruction.
    readStartupCell(){
      live();
      const end=SPECTRUM_STARTUP_CELL_BASE+SPECTRUM_STARTUP_CELL_COUNT;
      let cells=0,address=-1;
      for(let at=SPECTRUM_STARTUP_CELL_BASE;at<end;at++)if(memory[at]!==0){cells++;if(cells===1)address=at;}
      if(cells!==1)return {frames,cells,address:null,attribute:null,row:null,column:null};
      const offset=address-SPECTRUM_STARTUP_CELL_BASE;
      return {frames,cells,address,attribute:memory[address],row:offset>>5,column:offset&31};
    },
    key(code,down){if(down)held.add(code);else held.delete(code);},releaseKeys(){held.clear();},
    dispose(){disposed=true;held.clear();calls.length=0;},
    // Read-only test/debug snapshots, never references to mutable machine memory.
    inspect(){return {state:cpu.getState(),memory:memory.slice(),border,frames,tstates:cycles,totalTstates,hasROM:!!rom};},
    readPort(port){return ioRead(port);},
  };
}
