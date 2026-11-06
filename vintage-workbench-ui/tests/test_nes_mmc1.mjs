import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {validateNesROM} from '../src/emulators/nes-format.mjs';
import {mmc1Diagnostic} from './fixtures/nes-mmc1-diagnostics.mjs';
import {cartridge} from './fixtures/nes-mapper-diagnostics.mjs';

function execute(rom, check) {
  const core=createNesCore(rom),before=createHash('sha256').update(rom).digest('hex');
  try {
    core.frame(3);const frame=core.frame(3).rgba,state=core.inspect(0,128);
    assert.equal(state.ram[0x7f],0xa5,'real CPU completed its RAM-resident hardware probe');
    assert.equal(state.mapper,1);check(state.ram,frame);
    assert.equal(createHash('sha256').update(rom).digest('hex'),before);
  } finally { core.dispose(); }
}

test('MMC1 real CPU: all PRG modes remap immediately and CHR bit 4 never invents an outer PRG bank',()=>{
  const rom=mmc1Diagnostic(({sample,serial})=>{
    sample(0x8000,0);sample(0xc000,1);
    serial(0xe000,3);sample(0x8000,2);sample(0xc000,3);
    serial(0x8000,8);sample(0x8000,4);sample(0xc000,5);
    serial(0x8000,0);sample(0x8000,6);sample(0xc000,7);
    serial(0x8000,4);sample(0x8000,8);sample(0xc000,9);
    serial(0x8000,12);serial(0xa000,16);sample(0x8000,10);sample(0xc000,11);
    serial(0xe000,15);sample(0x8000,12);sample(0xc000,13);
  },{chr:16});
  execute(rom,ram=>assert.deepEqual([...ram.slice(0,14)],[0x20,0x2f,0x23,0x2f,0x20,0x23,0x22,0x23,0x22,0x23,0x23,0x2f,0x2f,0x2f]));
});
test('MMC1 real CPU: fifth write chooses register, reset works at any address, RMW data is suppressed but reset is not',()=>{
  const rom=mmc1Diagnostic(({bytes,serial,store,sample})=>{
    // Only the address of the fifth serial write selects the target register.
    [1,1,0,0].forEach(bit=>store(0x8000,bit));store(0xe000,0);sample(0x8000,0);
    serial(0x8000,0); // 32 KiB mode before reset forces fixed-last 16 KiB mode.
    store(0x8000,1);store(0x8000,1);store(0xbfff,0x80);
    serial(0xe000,1);sample(0x8000,1);sample(0xc000,2);
    store(0x8000,0x80);bytes.push(0xee,0xff,0xef); // INC $EFFF: dummy 0 accepted, final 1 ignored.
    for(const bit of [1,0,0,0])store(0xe000,bit);sample(0x8000,3);
    store(0x8000,1);bytes.push(0xee,0xfe,0xef); // INC $EFFE: final $80 must reset despite consecutive cycle.
    serial(0xe000,3);sample(0x8000,4);
  });
  execute(rom,ram=>assert.deepEqual([...ram.slice(0,5)],[0x23,0x21,0x2f,0x22,0x23]));
});
test('MMC1 real CPU/PPU: full five-bit CHR selection, 8/4 KiB control changes and CHR-ROM write protection',()=>{
  const rom=mmc1Diagnostic(({serial,ppuSample,ppuStore})=>{
    ppuSample(0,0);ppuSample(0x1000,1);
    serial(0xa000,7);serial(0xc000,19);ppuSample(0,2);ppuSample(0x1000,3);
    serial(0x8000,0x1c);ppuSample(0,4);ppuSample(0x1000,5);
    serial(0xa000,31);serial(0xc000,0);ppuSample(0,6);ppuSample(0x1000,7);
    serial(0x8000,0x0c);ppuSample(0,8);ppuSample(0x1000,9);
    ppuStore(0,0x11);ppuSample(0,10);
  },{chr:16});
  execute(rom,ram=>assert.deepEqual([...ram.slice(0,11)],[0x40,0x41,0x46,0x47,0x47,0x53,0x5f,0x40,0x5e,0x5f,0x5e]));
});
test('MMC1 real CPU/PPU: CHR RAM survives remapping and two windows alias the same physical page',()=>{
  const rom=mmc1Diagnostic(({serial,ppuSample,ppuStore})=>{
    serial(0x8000,0x1c);serial(0xc000,1);ppuStore(0,0x45);ppuStore(0x1000,0x72);
    serial(0xa000,1);serial(0xc000,0);ppuSample(0,0);ppuSample(0x1000,1);
    serial(0xc000,1);ppuSample(0,2);ppuSample(0x1000,3);ppuStore(0x1000,0x31);ppuSample(0,4);
    serial(0xa000,0);ppuSample(0,5);ppuSample(0x1000,6);
    serial(0xa000,31);ppuSample(0,7); // 8 KiB physical RAM masks unwired high address bits.
  });
  execute(rom,ram=>assert.deepEqual([...ram.slice(0,8)],[0x72,0x45,0x72,0x72,0x31,0x45,0x31,0x31]));
});
test('MMC1 real CPU/PPU: all mirroring modes share physical CIRAM and $3000 mirrors preserve it',()=>{
  const rom=mmc1Diagnostic(({serial,ppuSample,ppuStore})=>{
    ppuStore(0x2000,0x15);ppuSample(0x2400,0);
    serial(0x8000,0x0d);ppuStore(0x2000,0x2a);ppuSample(0x2400,1);ppuSample(0x3000,2);
    serial(0x8000,0x0e);for(const [i,a] of [0x2000,0x2400,0x2800,0x2c00].entries())ppuSample(a,i+3);
    serial(0x8000,0x0f);for(const [i,a] of [0x2000,0x2400,0x2800,0x2c00,0x3800].entries())ppuSample(a,i+7);
    ppuStore(0x2c00,0x33);serial(0x8000,0x0e);ppuSample(0x2400,12);
  });
  execute(rom,ram=>assert.deepEqual([...ram.slice(0,13)],[0x15,0x2a,0x2a,0x15,0x2a,0x15,0x2a,0x15,0x15,0x2a,0x2a,0x2a,0x33]));
});
test('MMC1 real CPU: disabled PRG RAM reads open bus and ignores writes, re-enable preserves original data',()=>{
  const rom=mmc1Diagnostic(({serial,store,sample})=>{
    store(0x6000,0x5a);sample(0x6000,0);serial(0xe000,0x10);store(0x6000,0x99);sample(0x6000,1);
    serial(0xe000,0);sample(0x6000,2);
    serial(0xa000,16);store(0x6000,0x22);sample(0x6000,3);serial(0xa000,0);sample(0x6000,4);
    serial(0xe000,16);serial(0x8000,0x1c);serial(0xa000,16);
    store(0x6000,0x33);sample(0x6000,5); // PRG disable wins even with mixed SNROM E bits.
    serial(0xa000,0);serial(0xe000,0);sample(0x6000,6);
  });
  execute(rom,ram=>assert.deepEqual([...ram.slice(0,7)],[0x5a,0x60,0x5a,0x60,0x5a,0x60,0x5a]));
});
test('MMC1 header boundaries reject unimplemented outer banks, too much CHR, RAM and persistence',()=>{
  for(const prg of [1,2,4,8,16])for(const chr of [0,1,2,4,8,16])assert.equal(validateNesROM(cartridge(1,prg,chr))[4],prg);
  for(const [prg,chr] of [[0,0],[3,0],[32,0],[2,3],[2,32]])assert.throws(()=>validateNesROM(cartridge(1,prg,chr)),/MMC1B/);
  const battery=cartridge(1,2,1);battery[6]|=2;assert.throws(()=>validateNesROM(battery),/Battery/);
  const ram=cartridge(1,2,0);ram[8]=2;assert.throws(()=>validateNesROM(ram),/PRG RAM/);
});

for(const nametable of [0,2])test(`MMC1 rendered PPU pixels preserve physical CIRAM page ${nametable >>> 1} through horizontal mapping`,()=>{
  const rom=mmc1Diagnostic(({serial,ppuAddress,ppuStore,store,load})=>{
    serial(0x8000,0x0f);
    // Original solid-color CHR RAM tiles: tile 1 uses palette color 1, tile 2 color 2.
    ppuAddress(16);for(let i=0;i<16;i++)store(0x2007,i<8?255:0);
    ppuAddress(32);for(let i=0;i<16;i++)store(0x2007,i<8?0:255);
    ppuAddress(0x3f00);for(const color of [0x0f,0x16,0x12,0x30])store(0x2007,color);
    ppuStore(0x2000,1);ppuStore(0x2800,2);
    load(0x2002);store(0x2000,nametable);store(0x2005,0);store(0x2005,0);store(0x2001,0x0e);
  });
  execute(rom,(_ram,frame)=>{
    const expected=nametable===0?[188,25,0,255]:[34,14,220,255];
    for(let y=1;y<8;y++)for(let x=0;x<8;x++)assert.deepEqual([...frame.slice((y*256+x)*4,(y*256+x)*4+4)],expected,`pixel ${x},${y}`);
  });
});

test('MMC1 mixed SNROM 4 KiB RAM-enable wiring fails explicitly on real CPU RAM access',()=>{
  const rom=mmc1Diagnostic(({serial,sample})=>{serial(0x8000,0x1c);serial(0xa000,0x10);sample(0x6000,0);});
  const core=createNesCore(rom);try{assert.throws(()=>core.frame(),/mixed 4 KiB CHR RAM-enable wiring/);}finally{core.dispose();}
});
