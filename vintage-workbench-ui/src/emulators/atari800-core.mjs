// ROM-free Atari 800 homebrew lane. Real pinned 6502 CPU, RAM and a deliberately
// focused ANTIC/GTIA/PIA implementation. No Atari OS, BASIC or game simulation.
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
  let list = 0, screen = 0, blankLines = 0, waiting = false;
  let activeMode = 0, row = 0, remainingRows = 0, rowWidth = 0;
  const lineBuffer = new Uint8Array(40), glyphBuffer = new Uint8Array(40);
  let dmaBytes = 0, currentMode = 0, cpu;
  const alive = () => { if (disposed) throw new Error('Atari 800 core was disposed.'); };
  const unsupported = detail => { throw new Error(`Unsupported Atari 800 feature: ${detail}. This ROM-free lane supports ANTIC 2-F with narrow/normal playfields; no OS, POKEY, sprites or interrupts.`); };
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
      if (reg === 0) {
        if ((value & ~0x23) || (value & 3) === 3) return unsupported('wide playfield or player-missile DMA');
        if ((value & 3) && !(value & 0x20)) return unsupported('playfield with suspended display-list DMA');
        if (currentMode && (value & 3) !== (antic[0] & 3)) return unsupported('playfield width changes during an active mode line');
      }
      if ([4,5,14].includes(reg) && value !== 0) return unsupported('scrolling or ANTIC interrupts');
      if (![0,1,2,3,4,5,9,10,14,15].includes(reg)) return unsupported('ANTIC register');
      antic[reg] = value;
      if (reg === 2 || reg === 3) list = antic[2] | antic[3]<<8;
      if (reg === 10) cpu.halt(); // WSYNC ends CPU work until the next scanline.
      return;
    }
    return unsupported(`missing OS/ROM or peripheral write at $${address.toString(16).toUpperCase()}`);
  };
  cpu = new Cpu6502({read,peek:read,readWord:a=>read(a)|(read((a+1)&65535)<<8),write,poke:write});
  // A native XEX loader enters RUNAD directly, not via an absent OS reset ROM.
  cpu.state.p = parsed.entry; cpu.executionState = 1;
  cpu.setInvalidInstructionCallback(() => { throw new Error(`Invalid Atari 800 6502 opcode at $${cpu.getLastInstructionPointer().toString(16)}.`); });
  // ANTIC mode geometry from the hardware specification, not a firmware font.
  // Each entry is [scanlines per mode line, bytes at normal width, bits per pixel].
  const modes = {
    2:[8,40,1],3:[10,40,1],4:[8,40,2],5:[16,40,2],6:[8,20,1],7:[16,20,1],
    8:[8,10,2],9:[4,10,1],10:[4,20,2],11:[2,20,1],12:[1,20,1],
    13:[2,40,2],14:[1,40,2],15:[1,40,1],
  };
  const setList = address => {
    list=address;antic[2]=list&255;antic[3]=list>>>8;
  };
  const fetchList = () => {
    const v=readRam(list);setList((list&0xfc00)|((list+1)&0x3ff));return v;
  };
  const fetchScreen = () => {
    const v=readRam(screen);screen=(screen&0xf000)|((screen+1)&0xfff);return v;
  };
  const prepareLine = () => {
    dmaBytes=0;currentMode=0;
    if (!(antic[0]&0x20) || waiting) return;
    if (blankLines>0) { blankLines--;return; }
    if (!remainingRows) {
      const instruction=fetchList(),mode=instruction&15;
      if (instruction&0x80) return unsupported('display-list interrupts');
      if (!mode) { blankLines=(instruction>>>4)&7;return; }
      if (mode===1) {
        // JMP itself occupies one blank scanline. JVB preserves its destination
        // for the next frame; ANTIC has no hidden display-list start register.
        const lo=fetchList(),hi=fetchList();setList(lo|hi<<8);
        if (instruction&0x40) waiting=true;
        return;
      }
      if (instruction&0x30) return unsupported('display-list scrolling');
      if (instruction&0x40) { const lo=fetchList();screen=lo|fetchList()<<8; }
      activeMode=mode;row=0;remainingRows=modes[mode][0];
      rowWidth=antic[0]&3;
      const bytes=rowWidth?modes[mode][1]*(rowWidth===1?0.8:1):0;
      // ANTIC caches screen/character-name bytes once per mode line. Repeated
      // bitmap rows must not advance memory or observe later CPU writes.
      for(let col=0;col<bytes;col++)lineBuffer[col]=fetchScreen();
      dmaBytes=bytes;
    }
    currentMode=activeMode;
    if (currentMode<8 && rowWidth) {
      const bytes=modes[currentMode][1]*(rowWidth===1?0.8:1);
      const isWideChar=currentMode>=6;
      const font=(antic[9]&(isWideChar?0xfe:0xfc))<<8;
      const fontRow=(currentMode===5||currentMode===7?row>>>1:row)&7;
      for(let col=0;col<bytes;col++) {
        const name=lineBuffer[col],index=name&(isWideChar?63:127);
        let glyph=readRam(font+index*8+(fontRow^((antic[1]&4)?7:0)));
        if(currentMode===3 && ((index<0x60 && row>=8)||(index>=0x60 && row<2)))glyph=0;
        if(currentMode<=3 && (name&128)) {
          if(antic[1]&1)glyph=0;
          if(antic[1]&2)glyph^=255;
        }
        glyphBuffer[col]=glyph;
      }
      dmaBytes+=bytes; // Character data is fetched again on every scanline.
    }
    row++;remainingRows--;
  };
  const renderLine = (rgba,y) => {
    const bg=atari800Color(gtia[0x1a]);
    for(let x=0;x<W;x++)rgba.set(bg,(y*W+x)*4);
    if(!currentMode || !(antic[0]&0x20) || !(antic[0]&3) || !rowWidth)return;
    const mode=currentMode,geometry=modes[mode];
    const width=rowWidth===1?256:320,start=(W-width)/2;
    const bytes=geometry[1]*(rowWidth===1?0.8:1),bitsPerPixel=geometry[2];
    const colors=[bg,...[0x16,0x17,0x18,0x19].map(reg=>atari800Color(gtia[reg]))];
    const mono=[colors[3],atari800Color((gtia[0x18]&0xf0)|(gtia[0x17]&14))];
    const pixelWidth=width/(bytes*(8/bitsPerPixel));
    for(let col=0;col<bytes;col++) {
      const name=lineBuffer[col],bits=mode<8?glyphBuffer[col]:name;
      for(let group=0;group<8/bitsPerPixel;group++) {
        const index=(bits>>>(8-bitsPerPixel*(group+1)))&((1<<bitsPerPixel)-1);
        let color;
        if(mode===2||mode===3||mode===15)color=mono[index];
        else if(mode===4||mode===5)color=colors[index===3 && (name&128)?4:index];
        else if(mode===6||mode===7)color=index?colors[1+(name>>>6)]:bg;
        else color=colors[index];
        for(let repeat=0;repeat<pixelWidth;repeat++) {
          const x=start+(col*(8/bitsPerPixel)+group)*pixelWidth+repeat;
          rgba.set(color,(y*W+x)*4);
        }
      }
    }
  };
  return {
    frame(count=1){
      alive();if(!Number.isInteger(count)||count<1||count>3)throw new Error('Atari 800 frame count must be 1–3.');
      const rgba=new Uint8ClampedArray(W*H*4);
      for(let frame=0;frame<count;frame++){
        waiting=false;blankLines=0;remainingRows=0;activeMode=0;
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
