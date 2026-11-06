import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileAtari800InWorker} from '../src/compilers/atari800-compiler-core.mjs';
import {createAtari800Core,atari800Color} from '../src/emulators/atari800-core.mjs';

// Original machine-code fixtures; no firmware or borrowed fonts. Expectations
// are independent, explicit hardware vectors, not imported renderer geometry.
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await readFile(new URL(`../src/vendor/cc65/${name}.wasm`,import.meta.url))])));
const store=(address,value)=>`lda #$${value.toString(16)}\nsta $${address.toString(16)}\n`;
const stores=(address,bytes)=>bytes.map((value,index)=>store(address+index,value)).join('');
const loop='forever: jmp forever\n';
const colors=[0x82,0x26,0x4e,0x86,0xce];
const palette=colors.map((color,i)=>store(i?0xd015+i:0xd01a,color)).join('');
const pixel=(f,x,y)=>[...f.rgba.slice((y*384+x)*4,(y*384+x+1)*4)];
const expectPixel=(f,x,y,value)=>assert.deepEqual(pixel(f,x,y),atari800Color(value),`pixel ${x},${y}`);
const build=async source=>(await compileAtari800InWorker(source,{wasmBinary})).program;
const setup=(mode,{width=2,list=[0x40|mode,0,0x50,0x41,0,0x40],data=[0x1b],font=[],chactl=0,chbase=0x60,extra=''}={})=>`.segment "CODE"\nsei\ncld\n`+
  palette+stores(0x4000,list)+stores(0x5000,data)+stores(0x6000,font)+extra+
  store(0xd401,chactl)+store(0xd409,chbase)+store(0xd402,0)+store(0xd403,0x40)+store(0xd400,0x20|width)+loop;
const boot=async source=>{const core=createAtari800Core(await build(source));core.frame(2);return core;};

for(const [mode,height,bytes,pixelWidth,bpp] of [[8,8,10,8,2],[9,4,10,4,1],[10,4,20,4,2],[11,2,20,2,1],[12,1,20,2,1],[13,2,40,2,2],[14,1,40,2,2],[15,1,40,1,1]]) {
  test(`ANTIC ${mode.toString(16).toUpperCase()} maps bits, repeats ${height} scanlines and advances ${bytes} bytes once`,async()=>{
    const data=new Array(bytes*2).fill(0);data[0]=0x1b;data[bytes]=0xe4;
    const core=await boot(setup(mode,{data,list:[0x40|mode,0,0x50,mode,0x41,0,0x40]}));
    try {
      const f=core.frame(),first=bpp===2?[0,1,2,3]:[0,0,0,1,1,0,1,1],second=bpp===2?[3,2,1,0]:[1,1,1,0,0,1,0,0];
      const color=i=>mode===15?(i?0x8e:0x86):colors[i];
      for(let row=0;row<height;row++)for(let group=0;group<first.length;group++)for(let r=0;r<pixelWidth;r++) {
        expectPixel(f,32+group*pixelWidth+r,row,color(first[group]));
        expectPixel(f,32+group*pixelWidth+r,row+height,color(second[group]));
      }
      expectPixel(f,32,height*2,colors[0]);
    } finally {core.dispose();}
  });
}

for(const [mode,height,doubleRows] of [[2,8,false],[3,10,false],[4,8,false],[5,16,true],[6,8,false],[7,16,true]]) {
  test(`ANTIC ${mode} renders RAM font rows, character geometry and next-line memory stride`,async()=>{
    const bytes=mode>=6?20:40,data=new Array(bytes*2).fill(0);data[bytes]=1;
    const font=[0x80,0x40,0x20,0x10,8,4,2,1, ...new Array(8).fill(255)];
    const core=await boot(setup(mode,{font,data,list:[0x40|mode,0,0x50,mode,0x41,0,0x40]}));
    try {
      const f=core.frame();
      for(let row=0;row<height;row++) {
        const glyphRow=doubleRows?row>>>1:row;
        const width=mode>=6?2:1;
        if(mode===3&&row>=8){expectPixel(f,32,row,0x86);continue;}
        if(mode===4||mode===5)expectPixel(f,32+2*(glyphRow>>>1),row,glyphRow%2?0x26:0x4e);
        else expectPixel(f,32+glyphRow*width,row,mode<=3?0x8e:0x26);
      }
      expectPixel(f,32,height,mode<=3?0x8e:mode<=5?0x86:0x26);
      expectPixel(f,32,height*2,0x82);
    } finally {core.dispose();}
  });
}

test('mode 3 descenders wrap rows 0/1 to rows 8/9, blank the opposite pair, and reflect the font row only',async()=>{
  const font=[0x80,0x40,0x20,0x10,8,4,2,1];
  for(const reflect of [false,true]) {
    const core=await boot(setup(3,{data:[0,0x60],font,chactl:reflect?4:0,extra:stores(0x6300,font)}));
    try {
      const f=core.frame();
      for(let row=0;row<10;row++)for(let col=0;col<2;col++)for(let bit=0;bit<8;bit++) {
        const blank=col===0?row>=8:row<2;
        const index=(row&7)^(reflect?7:0);
        expectPixel(f,32+8*col+bit,row,!blank&&bit===index?0x8e:0x86);
      }
    } finally {core.dispose();}
  }
});

test('CHACTL blank/inverse combinations apply to marked hires characters, including blank+inverse solid cells',async()=>{
  for(let control=0;control<4;control++) {
    const core=await boot(setup(2,{data:[0,0x80],font:[0x80],chactl:control}));
    try {
      const f=core.frame();expectPixel(f,32,0,0x8e);expectPixel(f,33,0,0x86);
      let glyph=control&1?0:0x80;if(control&2)glyph^=255;
      for(let bit=0;bit<8;bit++)expectPixel(f,40+bit,0,glyph&(128>>>bit)?0x8e:0x86);
    } finally {core.dispose();}
  }
});

test('mode 4/5 high character bit selects PF3 only for pair 11; CHACTL blink/inverse are ignored',async()=>{
  for(const mode of [4,5]) {
    const core=await boot(setup(mode,{data:[0,0x80],font:[0x1b],chactl:3}));
    try {
      const f=core.frame();
      for(let i=0;i<4;i++){expectPixel(f,32+2*i,0,colors[i]);expectPixel(f,40+2*i,0,colors[i===3?4:i]);}
    } finally {core.dispose();}
  }
});

test('mode 6/7 uses six-bit glyph indexes and two-bit foreground palette, and masks CHBASE on 512 bytes',async()=>{
  for(const mode of [6,7]) {
    const core=await boot(setup(mode,{data:[0,0x40,0x80,0xc0],chbase:0x63,chactl:3,extra:store(0x6200,0x80)}));
    try {const f=core.frame();for(let i=0;i<4;i++){expectPixel(f,32+16*i,0,colors[i+1]);expectPixel(f,34+16*i,0,0x82);}}
    finally {core.dispose();}
  }
});

test('all character modes reflect RAM glyphs; modes 2-5 align CHBASE on 1 KiB',async()=>{
  for(const mode of [2,3,4,5,6,7]) {
    const core=await boot(setup(mode,{data:[0],chbase:mode<6?0x63:0x61,chactl:4,font:[0,0,0,0,0,0,0,0x80]}));
    try {expectPixel(core.frame(),32,0,mode<=3?0x8e:mode<=5?0x4e:0x26);}
    finally {core.dispose();}
  }
});

test('narrow playfield centers 256 pixels and consumes the corresponding shorter row for all modes',async()=>{
  for(const [mode,bytes,height] of [[2,32,8],[3,32,10],[4,32,8],[5,32,16],[6,16,8],[7,16,16],[8,8,8],[9,8,4],[10,16,4],[11,16,2],[12,16,1],[13,32,2],[14,32,1],[15,32,1]]) {
    const data=new Array(bytes*2).fill(0);data[bytes]=mode<8?1:255;
    const core=await boot(setup(mode,{width:1,data,font:[...new Array(8).fill(0),...new Array(8).fill(255)],list:[0x40|mode,0,0x50,mode,0x41,0,0x40]}));
    try {
      const f=core.frame();expectPixel(f,63,height,0x82);expectPixel(f,320,height,0x82);
      expectPixel(f,64,height,mode===2||mode===3||mode===15?0x8e:mode===4||mode===5||[8,10,13,14].includes(mode)?0x86:0x26);
    } finally {core.dispose();}
  }
});

test('text screen bytes stay latched during a mode line but RAM font bytes are fetched each scanline',async()=>{
  const s=setup(2,{data:[0],font:new Array(8).fill(0x80),extra:stores(0x6008,new Array(8).fill(0x40)),list:[0x42,0,0x50,0x42,0,0x50,0x41,0,0x40]})
    .replace(loop,`wait: lda $d40b\ncmp #5\nbne wait\n${store(0x5000,1)}${store(0x6007,0x20)}${loop}`);
  const c=createAtari800Core(await build(s));
  try {
    const f=c.frame();
    expectPixel(f,32,6,0x8e);expectPixel(f,33,6,0x86); // still character 0
    expectPixel(f,32,7,0x86);expectPixel(f,34,7,0x8e); // changed glyph, same name
    expectPixel(f,32,8,0x86);expectPixel(f,33,8,0x8e); // newly fetched character 1
    assert.equal(c.read(0x5000),1);
  } finally {c.dispose();}
});

test('multi-line bitmap data stays latched when CPU writes screen RAM partway down the row',async()=>{
  const s=setup(8,{data:[0xff],list:[0x48,0,0x50,0x48,0,0x50,0x41,0,0x40]})
    .replace(loop,`wait: lda $d40b\ncmp #5\nbne wait\n${store(0x5000,0)}${loop}`);
  const c=createAtari800Core(await build(s));
  try {const f=c.frame();for(let row=0;row<8;row++)expectPixel(f,32,row,0x86);expectPixel(f,32,8,0x82);}
  finally {c.dispose();}
});

test('JMP takes a blank scanline, and JVB follows its own destination next frame instead of a hidden list origin',async()=>{
  const core=createAtari800Core(await build(setup(14,{data:[255],list:[1,0x10,0x40],extra:stores(0x4010,[0x4e,0,0x50,0x41,0x10,0x40])})));
  try {
    const first=core.frame();expectPixel(first,32,0,0x82);expectPixel(first,32,1,0x86);
    const second=core.frame();expectPixel(second,32,0,0x86);expectPixel(second,32,1,0x82);
    assert.equal(core.inspect().antic[2],0x10);assert.equal(core.inspect().antic[3],0x40);
  } finally {core.dispose();}
});

test('CPU writes to live display-list pointer redirect the next mode line immediately',async()=>{
  const source=setup(8,{data:[0xff],list:[0x48,0,0x50,0,0x41,0,0x40],extra:stores(0x4100,[0x4e,0,0x50,0x41,0,0x40])})
    .replace(loop,`wait: lda $d40b\ncmp #5\nbne wait\n${store(0xd402,0)}${store(0xd403,0x41)}${loop}`);
  const c=createAtari800Core(await build(source));
  try {const f=c.frame();expectPixel(f,32,8,0x86);expectPixel(f,32,9,0x82);}
  finally {c.dispose();}
});

test('cached mode lines retain 4 KiB screen wrap and 1 KiB display-list operand wrap',async()=>{
  const source=setup(2,{font:new Array(8).fill(255),extra:store(0x4fff,0)+store(0x4000,1)+stores(0x6008,new Array(8).fill(0x40))})
    .replace(stores(0x4000,[0x42,0,0x50,0x41,0,0x40]),'')
    .replace(store(0xd402,0)+store(0xd403,0x40),stores(0x33ff,[0x42])+stores(0x3000,[0xff,0x4f,0x41,0xff,0x33])+store(0xd402,0xff)+store(0xd403,0x33));
  const c=await boot(source);
  try {const f=c.frame();for(let y=0;y<8;y++){expectPixel(f,32,y,0x8e);expectPixel(f,40,y,0x86);expectPixel(f,41,y,0x8e);}}
  finally {c.dispose();}
});

test('width zero produces background without fetching absent character RAM; unsupported full-machine facilities still reject',async()=>{
  const c=await boot(setup(2,{width:0,chbase:0xe0}));
  try {expectPixel(c.frame(),32,0,0x82);}finally{c.dispose();}
  const absent=createAtari800Core(await build(setup(2,{chbase:0xe0})));
  try {assert.throws(()=>absent.frame(),/outside 48 KiB RAM/);}finally{absent.dispose();}
  for(const [address,value] of [[0xd400,0x23],[0xd400,0x2a],[0xd01b,0x40],[0xd404,1],[0xd40e,0x40],[0xd200,0]]) {
    const c=createAtari800Core(await build(`.segment "CODE"\n${store(address,value)}${loop}`));
    try {assert.throws(()=>c.frame(),/Unsupported Atari 800/);}finally{c.dispose();}
  }
});

// These changes need the real per-cycle DMA sequencer. Do not silently accept
// them as display blanking or defer width changes to a later mode line.
test('suspended display-list DMA and active-mode width changes explicitly reject',async()=>{
  for(const value of [1,2]) {
    const c=createAtari800Core(await build(`.segment "CODE"\n${store(0xd400,value)}${loop}`));
    try {assert.throws(()=>c.frame(),/suspended display-list DMA/);}finally{c.dispose();}
  }
  for(const value of [0,0x20,0x21]) {
    const source=setup(2,{data:[0],font:[0x80]})
      .replace(loop,`wait: lda $d40b\ncmp #5\nbne wait\n${store(0xd400,value)}${store(0xd409,0xe0)}${loop}`);
    const c=createAtari800Core(await build(source));
    try {assert.throws(()=>c.frame(),/width changes during an active mode line/);}finally{c.dispose();}
  }
});
