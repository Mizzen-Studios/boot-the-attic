// Focused 48K Spectrum hardware: real Z80 execution, RAM, ULA bitmap/attributes,
// keyboard matrix, Kempston joystick and 50 Hz interrupts. ROM-free homebrew only.
import Z80 from '../vendor/minzx/z80.mjs';
import {SPECTRUM_WIDTH as W,SPECTRUM_HEIGHT as H,validateSpectrumSNA} from './spectrum-format.mjs';
const ROWS=[['ShiftLeft','KeyZ','KeyX','KeyC','KeyV'],['KeyA','KeyS','KeyD','KeyF','KeyG'],['KeyQ','KeyW','KeyE','KeyR','KeyT'],['Digit1','Digit2','Digit3','Digit4','Digit5'],['Digit0','Digit9','Digit8','Digit7','Digit6'],['KeyP','KeyO','KeyI','KeyU','KeyY'],['Enter','KeyL','KeyK','KeyJ','KeyH'],['Space','ShiftRight','KeyM','KeyN','KeyB']];
const JOY={ArrowRight:1,ArrowLeft:2,ArrowDown:4,ArrowUp:8,Space:16};
const flags = byte => Object.fromEntries(['C','N','P','X','H','Y','Z','S'].map((name,i)=>[name,(byte>>i)&1]));
export function createSpectrumCore(input) {
  const sna=validateSpectrumSNA(input);const memory=new Uint8Array(65536);memory.set(sna.subarray(27),0x4000);
  const held=new Set();let border=sna[26],frames=0,disposed=false,cycles=0;
  const ioRead = port => {
    if((port&0xff)===0x1f)return Object.entries(JOY).reduce((value,[key,bit])=>value|(held.has(key)?bit:0),0);
    if(!(port&1)){let value=0xff;for(let row=0;row<8;row++)if(!(port&(1<<(row+8))))for(let bit=0;bit<5;bit++)if(held.has(ROWS[row][bit]))value&=~(1<<bit);return value;}
    return 0xff;
  };
  const cpu=new Z80({mem_read(address){address&=0xffff;if(address<0x4000)throw new Error('This program accessed the missing Spectrum ROM. Only ROM-free homebrew is supported.');return memory[address];},mem_write(address,value){address&=0xffff;if(address>=0x4000)memory[address]=value&255;},io_read:ioRead,io_write(port,value){if(!(port&1))border=value&7;}});
  const state=cpu.getState(),word=i=>sna[i]|sna[i+1]<<8;
  Object.assign(state,{i:sna[0],l_prime:sna[1],h_prime:sna[2],e_prime:sna[3],d_prime:sna[4],c_prime:sna[5],b_prime:sna[6],flags_prime:flags(sna[7]),a_prime:sna[8],l:sna[9],h:sna[10],e:sna[11],d:sna[12],c:sna[13],b:sna[14],iy:word(15),ix:word(17),iff1:(sna[19]>>2)&1,iff2:(sna[19]>>2)&1,r:sna[20],flags:flags(sna[21]),a:sna[22],sp:(word(23)+2)&0xffff,pc:memory[word(23)]|memory[word(23)+1]<<8,imode:sna[25]});
  cpu.setState(state);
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
      for(let i=0;i<count;i++){cpu.interrupt(false,0xff);while(cycles<69888){const n=cpu.run_instruction();if(!Number.isFinite(n)||n<=0||n>1000)throw new Error('Invalid Z80 instruction cycle count.');cycles+=n;}cycles-=69888;frames++;}
      return {frames,rgba:render()};
    },
    key(code,down){if(down)held.add(code);else held.delete(code);},releaseKeys(){held.clear();},
    dispose(){disposed=true;held.clear();},
    // Read-only test/debug snapshots, never references to mutable machine memory.
    inspect(){return {state:cpu.getState(),memory:memory.slice(),border,frames};},
    readPort(port){return ioRead(port);},
  };
}
