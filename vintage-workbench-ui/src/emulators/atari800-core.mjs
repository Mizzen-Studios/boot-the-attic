// ROM-free Atari 800 homebrew lane. Real pinned 6502 CPU, RAM and a deliberately
// narrow ANTIC/GTIA/PIA implementation. No Atari OS, BASIC or game simulation.
import {Cpu6502} from '../vendor/6502ts/cpu.mjs';
import {ATARI800_WIDTH as W, ATARI800_HEIGHT as H, ATARI800_KEYS, parseAtari800XEX} from './atari800-format.mjs';

// Original analytical approximation, not a copied Atari palette/ROM table.
// NTSC colour varies with hardware/TV. This is not a calibrated composite model.
export function atari800Color(value) {
  const hue = value >>> 4, luma = (value & 14) / 14;
  if (!hue) { const v = Math.round(luma * 255); return [v,v,v,255]; }
  const angle = (hue - 1) * Math.PI / 7.5 - Math.PI / 4;
  const y = 0.08 + luma * .82, i = Math.cos(angle) * .26, q = Math.sin(angle) * .26;
  return [y+.956*i+.621*q, y-.272*i-.647*q, y-1.106*i+1.703*q].map(v => Math.round(Math.max(0,Math.min(1,v))*255)).concat(255);
}
export function createAtari800Core(program) {
  const parsed = parseAtari800XEX(program), ram = new Uint8Array(0xc000), held = new Set();
  for (const segment of parsed.segments) ram.set(segment.data,segment.start);
  const antic = new Uint8Array(16), gtia = new Uint8Array(32);
  let piaControl = 0x3c, piaDirection = 0, frames = 0, scanline = 0, disposed = false;
  let list = 0, screen = 0, blankLines = 0, waiting = false, initialized = false;
  let dmaBytes = 0, currentMode = 0, cpu;
  const alive = () => { if (disposed) throw new Error('Atari 800 core was disposed.'); };
  const unsupported = detail => { throw new Error(`Unsupported Atari 800 feature: ${detail}. This lane supports ROM-free ANTIC E/F homebrew only.`); };
  const readRam = address => {
    if (address < 0 || address >= ram.length) return unsupported('display data outside 48 KiB RAM');
    return ram[address];
  };
  const joystick = () => ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].reduce((v,key,i) => held.has(key) ? v & ~(1<<i) : v, 0xff);
  const read = address => {
    address &= 0xffff;
    if (address < 0xc000) return ram[address];
    if (address >= 0xd000 && address < 0xd100) {
      const reg = address & 31;
      if (reg === 0x10) return held.has('Space') ? 0 : 1;
      if (reg >= 0x11 && reg <= 0x13) return 1;
      if (reg === 0x14) return 0x0f; // NTSC PAL register.
      if (reg === 0x1f) return held.has('Enter') ? 6 : 7;
      return unsupported('GTIA collision/read register');
    }
    if (address >= 0xd300 && address < 0xd400) {
      if ((address & 3) === 0) return piaControl & 4 ? joystick() : piaDirection;
      if ((address & 3) === 2) return piaControl;
      return unsupported('PIA port B');
    }
    if (address >= 0xd400 && address < 0xd500) {
      if ((address & 15) === 11) return scanline >>> 1;
      return unsupported('ANTIC read register other than VCOUNT');
    }
    return unsupported(`missing OS/ROM or peripheral read at $${address.toString(16).toUpperCase()}`);
  };
  const write = (address, value) => {
    address &= 0xffff; value &= 255;
    if (address < 0xc000) { ram[address] = value; return; }
    if (address >= 0xd000 && address < 0xd100) {
      const reg = address & 31;
      if (reg >= 0x16 && reg <= 0x1a) { gtia[reg] = value; return; }
      if ((reg === 0x1b || reg === 0x1d) && value !== 0) return unsupported('GTIA special modes/player-missile graphics');
      if ([0x1b,0x1d,0x1e,0x1f].includes(reg)) { gtia[reg] = value; return; }
      return unsupported('player-missile/unused GTIA register');
    }
    if (address >= 0xd300 && address < 0xd400) {
      if ((address & 3) === 2) { piaControl = value; return; }
      if ((address & 3) === 0 && !(piaControl & 4) && value === 0) { piaDirection = value; return; }
      return unsupported('PIA output/port B');
    }
    if (address >= 0xd400 && address < 0xd500) {
      const reg = address & 15;
      if (reg === 0 && value !== 0 && value !== 0x22) return unsupported('DMA widths other than normal playfield');
      if ([4,5,14].includes(reg) && value !== 0) return unsupported('scrolling or ANTIC interrupts');
      if (![0,2,3,4,5,10,14,15].includes(reg)) return unsupported('ANTIC register');
      antic[reg] = value;
      if (reg === 10) cpu.halt(); // WSYNC ends CPU work until the next scanline.
      return;
    }
    return unsupported(`missing OS/ROM or peripheral write at $${address.toString(16).toUpperCase()}`);
  };
  cpu = new Cpu6502({read,peek:read,readWord:a=>read(a)|(read((a+1)&65535)<<8),write,poke:write});
  // A native XEX loader enters RUNAD directly, not via an absent OS reset ROM.
  cpu.state.p = parsed.entry; cpu.executionState = 1;
  cpu.setInvalidInstructionCallback(() => { throw new Error(`Invalid Atari 800 6502 opcode at $${cpu.getLastInstructionPointer().toString(16)}.`); });
  const fetchList = () => { const v = readRam(list); list = (list & 0xfc00) | ((list+1)&0x3ff); return v; };
  const prepareLine = () => {
    dmaBytes = 0; currentMode = 0;
    if (!(antic[0]&0x20) || waiting) return;
    if (!initialized) { list = antic[2] | antic[3]<<8; initialized = true; }
    if (blankLines > 0) { blankLines--; return; }
    for (let jumps=0; jumps<64; jumps++) {
      const instruction = fetchList(), mode = instruction & 15;
      if (instruction & 0x80) return unsupported('display-list interrupts');
      if (mode === 0) { blankLines = (instruction>>>4)&7; return; }
      if (mode === 1) {
        if (instruction !== 1 && instruction !== 0x41) return unsupported('display-list jump flags');
        const lo=fetchList(),hi=fetchList();list=lo|hi<<8;
        if (instruction & 0x40) { waiting=true; return; }
        continue;
      }
      if (mode !== 14 && mode !== 15) return unsupported(`ANTIC mode ${mode.toString(16).toUpperCase()}`);
      if (instruction & 0x30) return unsupported('display-list scrolling');
      if (instruction & 0x40) { const lo=fetchList();screen=lo|fetchList()<<8; }
      currentMode=mode;dmaBytes=40;return;
    }
    return unsupported('non-terminating display-list jump chain');
  };
  const renderLine = (rgba,y) => {
    const bg=atari800Color(gtia[0x1a]);
    for(let x=0;x<W;x++)rgba.set(bg,(y*W+x)*4);
    if(!currentMode || !(antic[0]&0x20))return;
    const colors=[bg,...[0x16,0x17,0x18].map(reg=>atari800Color(gtia[reg]))];
    // ANTIC F uses COLPF2 hue and COLPF1 luminance for foreground pixels.
    const mono=[atari800Color(gtia[0x18]),atari800Color((gtia[0x18]&0xf0)|(gtia[0x17]&14))];
    for(let col=0;col<40;col++){
      const bits=readRam(screen);
      screen=(screen&0xf000)|((screen+1)&0xfff); // ANTIC memory-scan 4 KiB wrap.
      for(let bit=0;bit<8;bit++){
        const color=currentMode===15?mono[(bits>>>(7-bit))&1]:colors[(bits>>>(6-2*(bit>>>1)))&3];
        rgba.set(color,(y*W+32+col*8+bit)*4);
      }
    }
  };
  return {
    frame(count=1){
      alive();if(!Number.isInteger(count)||count<1||count>3)throw new Error('Atari 800 frame count must be 1–3.');
      const rgba=new Uint8ClampedArray(W*H*4);
      for(let frame=0;frame<count;frame++){
        initialized=false;waiting=false;blankLines=0;
        for(scanline=0;scanline<262;scanline++){
          cpu.resume();currentMode=0;dmaBytes=0;
          if(scanline>=8 && scanline<248)prepareLine();
          // CPU executes authentic individual bus cycles. ANTIC refresh and DMA
          // steal a bounded approximation of cycles, not transistor-level timing.
          const cycles=114-9-dmaBytes;
          for(let n=0;n<cycles;n++)cpu.cycle();
          if(scanline>=8 && scanline<248)renderLine(rgba,scanline-8);
        }
        frames++;
      }
      return {frames,rgba};
    },
    key(code,down){alive();if(typeof down!=='boolean')throw new TypeError('Atari 800 key expects a boolean.');if(!Object.hasOwn(ATARI800_KEYS,code))return false;if(down)held.add(code);else held.delete(code);return true;},
    releaseKeys(){held.clear();},dispose(){disposed=true;held.clear();},
    inspect(){alive();return {memory:ram.slice(),state:{...cpu.state},antic:antic.slice(),gtia:gtia.slice(),frames};},
    read(address){alive();if(!Number.isInteger(address)||address<0||address>65535)throw new RangeError('Invalid Atari 800 address.');return read(address);},
  };
}
