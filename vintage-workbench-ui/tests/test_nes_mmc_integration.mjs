// Production adapter/Worker and core paths, not standalone mapper-only tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {createBrowserNesAdapter} from '../src/emulators/browser-nes.js';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {validateNesROM, inspectNesROM, NES_MAX_ROM_BYTES} from '../src/emulators/nes-format.mjs';
import {cartridge} from './fixtures/nes-mapper-diagnostics.mjs';
import {mmc1Diagnostic} from './fixtures/nes-mmc1-diagnostics.mjs';
import {mmc3Diagnostic} from './fixtures/nes-mmc3-diagnostics.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const mmc1 = () => mmc1Diagnostic(({serial,sample})=>{serial(0xe000,14);sample(0x8000,0);});

test('MMC3 standard board size bounds and four-screen imports are explicit',()=>{
  for(const prg of [2,4,8,16,32])for(const chr of [0,1,2,4,8,16,32]){
    const rom=cartridge(4,prg,chr);assert.equal(validateNesROM(rom),rom);rom[6]|=8;assert.equal(validateNesROM(rom),rom);
  }
  assert.equal(cartridge(4,32,32).length,NES_MAX_ROM_BYTES);
  for(const [prg,chr] of [[0,0],[1,0],[3,0],[2,3]])assert.throws(()=>validateNesROM(cartridge(4,prg,chr)),/MMC3/);
  for(const mapper of [1,2,3,7]){const rom=cartridge(mapper,2,mapper===3?1:0);rom[6]|=8;assert.throws(()=>validateNesROM(rom),/Four-screen/);}
  const battery=cartridge(4,2,1);battery[6]|=2;assert.throws(()=>validateNesROM(battery),/Battery/);
  const ram=cartridge(4,2,1);ram[8]=2;assert.throws(()=>validateNesROM(ram),/PRG RAM/);
});
for(const options of [{},{chrRam:true},{fourScreen:true}])test(`production core installs MMC3, CIRAM and CHR hooks: ${JSON.stringify(options)}`,()=>{
  const rom=mmc3Diagnostic(options),before=hash(rom),core=createNesCore(rom);
  try {
    core.frame(3);const ram=core.inspect(0,128).ram;
    assert.equal(ram[127],0xa5);assert.equal(core.inspect().mapper,4);
    assert.deepEqual([...ram.slice(0,8)],[0x23,0x24,0x26,0x27,0x26,0x24,0x23,0x27]);
    if(options.chrRam)assert.deepEqual([...ram.slice(16,21)],[0x19,0x35,0x2a,0x35,0x2a]);
    else assert.deepEqual([...ram.slice(16,24)],[0x44,0x45,0x48,0x49,0x4c,0x4d,0x4e,0x4f]);
    if(options.fourScreen)assert.deepEqual([...ram.slice(52,56)],[0x33,0x22,0x44,0x55]);
    assert.equal(hash(rom),before);
  } finally {core.dispose();}
});
for(const [mapper,build] of [[1,mmc1],[4,()=>mmc3Diagnostic()]])test(`mapper ${mapper}: native bytes boot in exact production Worker and warn truthfully`,{timeout:10000},async()=>{
  let tick,resolveFrame,rejectFrame,pixels;const outputs=[],exits=[];
  const adapter=createBrowserNesAdapter({
    workerFactory(){const w=new Worker(new URL('./fixtures/nes-node-worker.mjs',import.meta.url));const bridge={postMessage:(data,transfer)=>w.postMessage(data,transfer),terminate:()=>w.terminate()};w.on('message',data=>bridge.onmessage?.({data}));w.on('error',error=>bridge.onerror?.({message:error.message}));exits.push(new Promise(resolve=>w.once('exit',resolve)));return bridge;},
    createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(256*240*4)}),putImageData:image=>{pixels=image.data.slice();}})}),
    requestFrame:fn=>{tick=fn;return 1;},cancelFrame:()=>{tick=null;},onFrame:()=>resolveFrame?.(),
    onStatus:s=>{if(s.state==='error')rejectFrame?.(new Error(s.error));},onOutput:s=>outputs.push(s),
  });
  try {
    const rom=build(),before=hash(rom);assert.equal(inspectNesROM(rom).mapper,mapper);await adapter.start({program:rom});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('No MMC Worker frame')),5000);resolveFrame=()=>{clearTimeout(timer);resolve();};rejectFrame=e=>{clearTimeout(timer);reject(e);};tick(0);});
    assert.equal(adapter.status.frames,1);assert.equal(pixels.length,256*240*4);assert.equal(hash(rom),before);
    assert.ok(outputs.some(s=>s.includes(`mapper ${mapper}`)));
    assert.equal(outputs.some(s=>s.includes('scanline-approximate')),mapper===4);
    adapter.pause(true);assert.equal(adapter.status.state,'paused');adapter.pause(false);
  } finally {await adapter.stop();await Promise.all(exits);assert.equal(tick,null);}
});

for(const nametable of [0,2])test(`production MMC3 rendered CIRAM and attribute cache retain page ${nametable>>>1}`,()=>{
  const rom=mmc1Diagnostic(({ppuAddress,ppuStore,store,load})=>{
    store(0xa000,1);
    ppuAddress(16);for(let i=0;i<16;i++)store(0x2007,i<8?255:0);
    ppuAddress(32);for(let i=0;i<16;i++)store(0x2007,i<8?0:255);
    ppuAddress(0x3f00);for(const color of [0x0f,0x16,0x12,0x30,0x0f,0x27,0x2a,0x30])store(0x2007,color);
    ppuStore(0x2000,1);ppuStore(0x2800,2);ppuStore(0x23c0,0);ppuStore(0x2bc0,0x55);
    store(0xa000,0);store(0xa000,1); // H->V->H must retain physical RAM and attributes.
    load(0x2002);store(0x2000,nametable);store(0x2005,0);store(0x2005,0);store(0x2001,0x0e);
  });rom[6]=0x40;
  const core=createNesCore(rom);try{
    core.frame(3);const frame=core.frame(3).rgba;assert.equal(core.inspect(127,1).ram[0],0xa5);
    const expected=nametable===0?[188,25,0,255]:[43,244,3,255];
    for(let y=1;y<8;y++)for(let x=0;x<8;x++)assert.deepEqual([...frame.slice((y*256+x)*4,(y*256+x)*4+4)],expected);
  }finally{core.dispose();}
});
for(const bank of [0,4])test(`production MMC3 bank ${bank} produces actual distinct rendered CHR-ROM pixels`,()=>{
  const rom=mmc1Diagnostic(({ppuAddress,ppuStore,store,load})=>{
    store(0x8000,2);store(0x8001,bank);
    ppuAddress(0x3f00);for(const color of [0x0f,0x16,0x12,0x30])store(0x2007,color);
    ppuStore(0x2000,1);load(0x2002);store(0x2000,0x10);store(0x2005,0);store(0x2005,0);store(0x2001,0x0e);
  },{chr:2});rom[6]=0x40;
  const offset=16+rom[4]*16384;rom.fill(0,offset);
  rom.fill(255,offset+16,offset+24); // bank 0, tile 1: color 1.
  rom.fill(255,offset+4096+24,offset+4096+32); // bank 4, tile 1: color 2.
  const core=createNesCore(rom);try{
    core.frame(3);const frame=core.frame(3).rgba;assert.equal(core.inspect(127,1).ram[0],0xa5);
    const expected=bank===0?[188,25,0,255]:[34,14,220,255];
    for(let y=1;y<8;y++)for(let x=0;x<8;x++)assert.deepEqual([...frame.slice((y*256+x)*4,(y*256+x)*4+4)],expected);
  }finally{core.dispose();}
});
