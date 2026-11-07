// Focused 48K Spectrum hardware: real Z80 execution, RAM, ULA bitmap/attributes,
// keyboard matrix, Kempston joystick and a 32-T-state 50.08 Hz interrupt line.
// No firmware is bundled. Optional caller-supplied 16 KiB ROM stays local.
import Z80 from '../vendor/minzx/z80.mjs';
import {SPECTRUM_WIDTH as W,SPECTRUM_HEIGHT as H,SPECTRUM_FRAME_TSTATES,parseSpectrumSnapshot,validateSpectrumROM} from './spectrum-format.mjs';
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
  const palette=[];
  for(let bright=0;bright<2;bright++)for(let color=0;color<8;color++){const v=bright?255:205;palette.push([color&2?v:0,color&4?v:0,color&1?v:0,255]);}
  const render=()=>{
    const rgba=new Uint8ClampedArray(W*H*4),bg=palette[border];for(let i=0;i<rgba.length;i+=4)rgba.set(bg,i);
    const flash=(frames&31)>=16;
    for(let y=0;y<192;y++)for(let col=0;col<32;col++){
      const bits=memory[0x4000|((y&0xc0)<<5)|((y&7)<<8)|((y&0x38)<<2)|col];
      const attr=memory[0x5800+(y>>3)*32+col],bright=(attr&64)?8:0;
      let ink=palette[bright+(attr&7)],paper=palette[bright+((attr>>3)&7)];
      if((attr&128)&&flash)[ink,paper]=[paper,ink];
      for(let bit=0;bit<8;bit++)rgba.set(bits&(128>>bit)?ink:paper,((y+24)*W+32+col*8+bit)*4);
    }
    return rgba;
  };
  return {
    frame(count=1){if(disposed)throw new Error('Spectrum core was disposed.');if(!Number.isSafeInteger(count)||count<1||count>3)throw new Error('Spectrum frame count must be 1–3.');
      const audio=[];
      for(let i=0;i<count;i++) {
        while(cycles<SPECTRUM_FRAME_TSTATES) {
          // INT is a level held for the first 32 T-states, not a one-off pulse:
          // EI inside that window can accept it after its following instruction.
          if(cycles<32)cpu.interrupt(false,0xff);
          const n=cpu.run_instruction();
          if(!Number.isFinite(n)||n<=0||n>1000)throw new Error('Invalid Z80 instruction cycle count.');
          cycles+=n; totalTstates+=n;
          // Instruction-boundary beeper sampling, not analog/cycle-accurate ULA.
          // Absolute sample indices avoid cumulative rounding drift across frames.
          while((sampleIndex+1)*3500000<=totalTstates*44100){audio.push(beeper);sampleIndex++;}
        }
        cycles-=SPECTRUM_FRAME_TSTATES;frames++;
      }
      return {frames,rgba:render(),audio:Float32Array.from(audio),sampleRate:44100};
    },
    key(code,down){if(down)held.add(code);else held.delete(code);},releaseKeys(){held.clear();},
    dispose(){disposed=true;held.clear();},
    // Read-only test/debug snapshots, never references to mutable machine memory.
    inspect(){return {state:cpu.getState(),memory:memory.slice(),border,frames,tstates:cycles,totalTstates,hasROM:!!rom};},
    readPort(port){return ioRead(port);},
  };
}
