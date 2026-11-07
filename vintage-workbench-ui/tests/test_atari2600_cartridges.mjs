// Original diagnostic cartridges. Real pinned CPU/TIA/RIOT; no downloaded games.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {Atari2600Cartridge} from '../src/emulators/atari2600-cartridge.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {atari2600CartridgeInfo, validateAtari2600ROM, ATARI2600_BOARDS} from '../src/emulators/atari2600-format.mjs';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
const schemes = {f8:{banks:2,hotspot:0xff8}, f6:{banks:4,hotspot:0xff6}, f4:{banks:8,hotspot:0xff4}};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function fixture(board) {
  const bytes = new Uint8Array(ATARI2600_BOARDS[board]);
  for(let i=0;i<bytes.length;i++)bytes[i]=(i>>>12)+0x40;
  bytes.set([0x00,0xf0],bytes.length-4);
  return bytes;
}
function cpuProbe(board) {
  const {banks,hotspot}=schemes[board], bytes=fixture(board), code=[];
  const emit=(...b)=>code.push(...b);
  // Start from actual reset, observe last bank, then execute read AND write
  // hotspots with both 13-bit and high CPU address mirrors. PC is never forced.
  emit(0x78,0xd8,0xa2,0xff,0x9a,0xad,0x00,0xf3,0x85,0x80);
  for(let bank=0;bank<banks;bank++) {
    emit(0xad,(hotspot+bank)&255,0x1f,0x85,0xa0+bank);
    emit(0xad,0x00,0xf3,0x85,0x81+bank);
  }
  for(let bank=banks-1;bank>=0;bank--) {
    emit(0xa9,0xa5,0x8d,(hotspot+bank)&255,0xff);
    emit(0xad,0x00,0x13,0x85,0x90+bank);
  }
  const done=0xf000+code.length;emit(0x4c,done&255,done>>>8);
  for(let bank=0;bank<banks;bank++) {
    bytes.set(code,bank*4096);bytes[bank*4096+0x300]=0x40+bank;
    for(let selected=0;selected<banks;selected++)bytes[bank*4096+hotspot+selected]=0x70+bank;
    bytes.set([0x00,0xf0],bank*4096+0xffc);
  }
  return bytes;
}

test('raw banked files require an explicit supported board, exact size and mapped reset vector',()=>{
  for(const board of Object.keys(schemes)) {
    const bytes=fixture(board);
    assert.throws(()=>validateAtari2600ROM(bytes),/Select F8/);
    assert.equal(validateAtari2600ROM(bytes,{board}),bytes);
    for(const delta of [-1,1])assert.throws(()=>validateAtari2600ROM(new Uint8Array(bytes.length+delta),{board}),/exactly/);
    for(const wrong of Object.keys(ATARI2600_BOARDS).filter(b=>b!==board))assert.throws(()=>validateAtari2600ROM(bytes,{board:wrong}),/exactly/);
    bytes[bytes.length-3]=0xe0;assert.throws(()=>validateAtari2600ROM(bytes,{board}),/reset vectors/);
  }
  for(const board of ['f8sc','f6sc','f4sc','e0','dpc','__proto__',{},null,1])assert.throws(()=>validateAtari2600ROM(fixture('f8'),{board}),/Unsupported/);
  assert.equal(atari2600CartridgeInfo(fixture('2k')).board,'2k');
  assert.equal(atari2600CartridgeInfo(fixture('4k')).board,'4k');
});

test('2K is mirrored in both halves; debugger reads, ROM writes and caller mutation cannot change bytes',()=>{
  const bytes=fixture('2k');bytes[17]=0xab;
  const cart=new Atari2600Cartridge(bytes);bytes.fill(0);
  assert.equal(cart.read(0x1011),0xab);assert.equal(cart.read(0xf811),0xab);
  cart.write(0x1811,0);assert.equal(cart.peek(0x1011),0xab);
  assert.equal(cart.getType(),'vanilla_2k');
  const rom=new Uint8Array(2048).fill(0xea);
  rom.set([0xa9,0x5a,0x85,0x80,0x4c,4,0xf8]);rom.set([0,0xf8],2044);
  const core=createAtari2600Core(rom);
  try { core.frame();assert.equal(core.read(0x80),0x5a);assert.equal(core.read(0xf000),core.read(0xf800)); } finally {core.dispose();}
});

for(const [board,{banks,hotspot}] of Object.entries(schemes)) {
  test(`${board.toUpperCase()} read/write hotspots switch immediately; peeks and adjacent addresses do not`,()=>{
    const bytes=fixture(board), cart=new Atari2600Cartridge(bytes,{board});
    bytes.fill(0);
    assert.equal(cart.peek(0xf300),0x40+banks-1);
    for(let bank=0;bank<banks;bank++) {
      assert.equal(cart.read(0x1000+hotspot+bank),0x40+bank);
      assert.equal(cart.peek(0x1300),0x40+bank);
      for(let other=0;other<banks;other++)cart.peek(0xf000+hotspot+other);
      cart.read(0x1000+hotspot-1);cart.write(0x1000+hotspot+banks,0xff);
      assert.equal(cart.peek(0x1300),0x40+bank);
    }
    for(let bank=banks-1;bank>=0;bank--) {
      cart.write(0xf000+hotspot+bank,0xa5);assert.equal(cart.read(0xf300),0x40+bank);
      cart.write(0xf300,0);assert.equal(cart.read(0xf300),0x40+bank);
    }
    cart.reset();assert.equal(cart.peek(0xf300),0x40+banks-1);
    assert.equal(cart.getType(),`bankswitch_${banks*4}k_${board.toUpperCase()}`);
  });
  test(`${board.toUpperCase()} actual CPU reset and mirrored read/write execution reaches every ROM bank`,()=>{
    const program=cpuProbe(board), before=hash(program), core=createAtari2600Core(program,{board});
    try {
      core.frame();assert.equal(core.read(0x80),0x40+banks-1,'starts in final bank');
      for(let bank=0;bank<banks;bank++) {
        assert.equal(core.read(0x81+bank),0x40+bank,'CPU read switches bank');
        assert.equal(core.read(0x90+bank),0x40+bank,'CPU write switches bank');
        assert.equal(core.read(0xa0+bank),0x70+bank,'hotspot read returns newly selected bank byte');
        core.read(0xf000+hotspot+bank);
      }
      assert.equal(core.read(0xf300),0x40,'inspection did not alter final active bank');
      assert.equal(hash(program),before);
    }finally{core.dispose();}
  });
}

const source=await readFile(new URL('../src/examples/signal-garden.asm',import.meta.url),'utf8');
const wasmBinary={};for(const n of ['ca65','ld65'])wasmBinary[n]=await readFile(new URL(`../src/vendor/cc65/${n}.wasm`,import.meta.url));
const baseline=await compileAtari2600InWorker(source,{wasmBinary});
const baselineCore=createAtari2600Core(baseline.program);let expected;
try { for(let i=0;i<30;i++)expected=hash(baselineCore.frame().rgba); } finally {baselineCore.dispose();}
function workerRequest(worker,message) {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>done(new Error('Production worker response timed out.')),6000);
    const receive=data=>data.type==='error'?done(new Error(data.error)):done(null,data);
    const error=e=>done(e);
    function done(e,data){clearTimeout(timer);worker.off('message',receive);worker.off('error',error);e?reject(e):resolve(data);}
    worker.once('message',receive);worker.once('error',error);worker.postMessage(message);
  });
}
for(const [board,{banks,hotspot}] of Object.entries(schemes)) {
  test(`${board.toUpperCase()} production Worker runs a source-built bank-switching cartridge with unchanged TIA pixels`,{timeout:15000},async()=>{
    const changed=source.replace('Reset:\n','Reset:\n  lda $'+(0xf000+hotspot).toString(16)+'\n');
    const result=await compileAtari2600InWorker(changed,{wasmBinary});
    const program=new Uint8Array(banks*4096);for(let bank=0;bank<banks;bank++)program.set(result.program,bank*4096);
    const before=hash(program),worker=new Worker(new URL('./fixtures/atari2600-node-worker.mjs',import.meta.url));
    try {
      assert.equal((await workerRequest(worker,{type:'load',program,board})).type,'ready');
      let frame;
      for(let i=0;i<10;i++)frame=await workerRequest(worker,{type:'frame',id:i,count:3});
      assert.equal(frame.frames,30);assert.equal(frame.rgba.length,122880);assert.equal(hash(frame.rgba),expected);
      assert.equal(hash(program),before);
    }finally{await worker.terminate();}
  });
}

test('production Worker rejects an unspecified banked board and a mismatched explicit board',async()=>{
  const worker=new Worker(new URL('./fixtures/atari2600-node-worker.mjs',import.meta.url));
  try {
    await assert.rejects(workerRequest(worker,{type:'load',program:fixture('f8')}),/Select F8/);
    await assert.rejects(workerRequest(worker,{type:'load',program:fixture('f8'),board:'f4'}),/exactly/);
    assert.equal((await workerRequest(worker,{type:'load',program:baseline.program})).type,'ready','fresh valid load recovers');
  }finally{await worker.terminate();}
});
