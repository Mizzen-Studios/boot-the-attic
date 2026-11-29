// Focused 48K Spectrum hardware: real Z80 execution, RAM, ULA bitmap/attributes,
// keyboard matrix, Kempston joystick and a 32-T-state 50.08 Hz interrupt line.
// No firmware is bundled. Optional caller-supplied 16 KiB ROM stays local.
import Z80 from '../vendor/minzx/z80.mjs';
import {SPECTRUM_WIDTH as W,SPECTRUM_HEIGHT as H,SPECTRUM_FRAME_TSTATES,parseSpectrumSnapshot,validateSpectrumROM,SPECTRUM_SCREEN_START,SPECTRUM_SCREEN_BYTES,SPECTRUM_PALETTE,drawSpectrumScreen} from './spectrum-format.mjs';
const ROWS=[['ShiftLeft','KeyZ','KeyX','KeyC','KeyV'],['KeyA','KeyS','KeyD','KeyF','KeyG'],['KeyQ','KeyW','KeyE','KeyR','KeyT'],['Digit1','Digit2','Digit3','Digit4','Digit5'],['Digit0','Digit9','Digit8','Digit7','Digit6'],['KeyP','KeyO','KeyI','KeyU','KeyY'],['Enter','KeyL','KeyK','KeyJ','KeyH'],['Space','ShiftRight','KeyM','KeyN','KeyB']];
const JOY={ArrowRight:1,ArrowLeft:2,ArrowDown:4,ArrowUp:8,Space:16};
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
  const cpu=new Z80({mem_read(address){address&=0xffff;if(address<0x4000 && !rom)throw new Error('This program accessed the missing Spectrum ROM. Select your own 16 KiB 48K firmware, or use ROM-free homebrew.');return memory[address];},mem_write(address,value){address&=0xffff;if(address>=0x4000)memory[address]=value&255;},io_read:ioRead,io_write(port,value){if(!(port&1)){border=value&7;beeper=(value&16?0.2:0)+(value&8?0.04:0);}}});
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
  let interruptPrepared=false,skipBreakpoint=null;
  function prepareInstruction(){
    if(interruptPrepared)return;
    if(cycles<32)cpu.interrupt(false,0xff);
    interruptPrepared=true;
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
  function debugSnapshot(reason,address){
    const state=cpu.getState();
    return {reason,atInstruction:!cpu.is_halted(),pc:state.pc,sp:state.sp,a:state.a,b:state.b,c:state.c,d:state.d,
      e:state.e,h:state.h,l:state.l,ix:state.ix,iy:state.iy,flags:state.flags,
      address,screenBytes:display.slice(),screenFlash:screenFlash(),ram:memory.slice(address,address+16),opcode:memory.slice(state.pc,state.pc+3),fetchBytes:state.pc>=0x4000||rom?memory.slice(state.pc,state.pc+24):null};
  }
  const live=()=>{if(disposed)throw new Error('Spectrum core was disposed.');};
  // Opaque same-core capture handles. Data lives only in this WeakMap; the
  // handle exposes no bytes. The ROM is not serialized (it is this core's own).
  const captured=new WeakMap();
  const finiteInt=(v,min=0)=>Number.isFinite(v)&&Number.isInteger(v)&&v>=min;
  return {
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
      return true;
    },
    frame(count=1,breakpoints=[],address=0x4000){
      live();
      if(!Number.isInteger(count)||count<1||count>3)throw new Error('Spectrum frame count must be 1–3.');
      if(!Array.isArray(breakpoints)||breakpoints.length>32||breakpoints.some(pc=>!Number.isInteger(pc)||pc<(rom?0:0x4000)||pc>0xffff))
        throw new Error('Invalid Spectrum breakpoints.');
      if(!Number.isInteger(address)||address<0x4000||address>0xfff0)throw new Error('Invalid Spectrum debug RAM address.');
      const points=new Set(breakpoints),audio=[],startingFrames=frames;
      let skip=skipBreakpoint;skipBreakpoint=null;
      while(frames<startingFrames+count){
        prepareInstruction();
        if(points.size&&!cpu.is_halted()){
          const pc=cpu.getState().pc;
          if(pc!==skip&&points.has(pc)){skipBreakpoint=pc;return result(audio,frames>startingFrames,debugSnapshot('breakpoint',address));}
          skip=null;
        }
        executeInstruction(audio);
      }
      return result(audio,true,null);
    },
    debug(mode,address=0x4000){
      live();
      if(!['inspect','step'].includes(mode)||!Number.isInteger(address)||address<0x4000||address>0xfff0)throw new Error('Invalid Spectrum debugger request.');
      if(mode==='inspect')return result([],false,debugSnapshot('paused',address));
      prepareInstruction();
      // While halted and without an accepted interrupt, one Z80 core tick
      // is a refresh cycle, not a retired opcode. Stay paused and say so.
      if(cpu.is_halted())return result([],false,debugSnapshot('halted',address));
      skipBreakpoint=null;
      const audio=[],rendered=executeInstruction(audio);
      return result(audio,rendered,debugSnapshot('step',address));
    },
    key(code,down){if(down)held.add(code);else held.delete(code);},releaseKeys(){held.clear();},
    dispose(){disposed=true;held.clear();},
    // Read-only test/debug snapshots, never references to mutable machine memory.
    inspect(){return {state:cpu.getState(),memory:memory.slice(),border,frames,tstates:cycles,totalTstates,hasROM:!!rom};},
    readPort(port){return ioRead(port);},
  };
}
