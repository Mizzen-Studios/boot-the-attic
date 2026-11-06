import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compileAtari800InWorker} from '../src/compilers/atari800-compiler-core.mjs';
import {createAtari800Core,atari800Color} from '../src/emulators/atari800-core.mjs';
import {parseAtari800XEX,ATARI800_WIDTH as W,ATARI800_HEIGHT as H} from '../src/emulators/atari800-format.mjs';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await readFile(new URL(`../src/vendor/cc65/${name}.wasm`,import.meta.url))])));
const source=await readFile(new URL('../src/examples/beacon-pond.asm',import.meta.url),'utf8');
const build=async s=>(await compileAtari800InWorker(s,{wasmBinary})).program;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const pixel=(frame,x,y)=>[...frame.rgba.slice((y*W+x)*4,(y*W+x+1)*4)];
const boot=program=>{const core=createAtari800Core(program);core.frame(3);return core;};
const store=(address,value)=>`lda #$${value.toString(16)}\nsta $${address.toString(16)}\n`;
const loop='forever: jmp forever\n';

// Tests intentionally exercise the local JS CPU/hardware core, not a browser.
test('supplied local WASMs compile and execute with fetch disabled; export/import is reproducible',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=()=>{throw new Error('Network access forbidden in offline hardware test');};
  try {
    const first=await build(source),second=await build(source);
    assert.deepEqual(first,second);
    const exported=new Uint8Array(await new Blob([first]).arrayBuffer());
    assert.deepEqual(parseAtari800XEX(exported).bytes,first);
    const a=boot(first),b=boot(exported);
    assert.equal(hash(a.frame().rgba),hash(b.frame().rgba));
    assert.deepEqual(a.inspect().state,b.inspect().state);
    a.dispose();b.dispose();
  } finally {globalThis.fetch=original;}
});

test('real 6502 arithmetic, branching, stack subroutine and RAM bus writes execute',async()=>{
  const p=await build(`.segment "CODE"
sei
cld
ldx #5
lda #0
sum: clc
adc #3
dex
bne sum
jsr twice
sta $6000
${loop}
twice: asl a
rts
`);
  const c=createAtari800Core(p);c.frame();
  assert.equal(c.read(0x6000),30);
  assert.equal(c.inspect().state.s,0xfd);
  assert.equal(c.inspect().state.x,0);
  c.dispose();
});

test('sample uses active-low joystick/fire/console input and releases without stuck movement',async()=>{
  const c=boot(await build(source));
  assert.equal(c.read(0x82),20);assert.equal(c.read(0x83),48);
  assert.equal(c.read(0xd300),255);assert.equal(c.read(0xd010),1);assert.equal(c.read(0xd01f),7);
  assert.equal(c.key('ArrowRight',true),true);assert.equal(c.read(0xd300),247);
  c.frame(2);assert.equal(c.read(0x82),22);
  c.key('ArrowRight',false);c.frame(2);assert.equal(c.read(0x82),22);
  c.key('ArrowUp',true);c.frame();assert.equal(c.read(0x83),47);
  c.releaseKeys();c.frame();assert.equal(c.read(0x83),47);
  c.key('Space',true);assert.equal(c.read(0xd010),0);c.frame();assert.equal(c.inspect().gtia[0x18],0x4e);
  c.releaseKeys();c.frame();assert.equal(c.inspect().gtia[0x18],0x2e);
  c.key('Enter',true);assert.equal(c.read(0xd01f),6);c.frame();
  assert.equal(c.read(0x82),20);assert.equal(c.read(0x83),48);
  c.key('Enter',false);assert.equal(c.read(0xd01f),7);
  c.key('ArrowLeft',true);c.key('ArrowDown',true);c.frame();assert.equal(c.read(0x82),19);assert.equal(c.read(0x83),49);
  c.releaseKeys();assert.equal(c.read(0xd300),255);
  assert.equal(c.key('KeyA',true),false);assert.throws(()=>c.key('Space',1),TypeError);
  c.dispose();
});

test('editing assembled palette instructions changes real framebuffer pixels',async()=>{
  const a=boot(await build(source)),b=boot(await build(source.replaceAll('#$2e','#$6e')));
  const fa=a.frame(),fb=b.frame();
  const x=32+20*8,y=24+48;
  assert.deepEqual(pixel(fa,x,y),atari800Color(0x2e));
  assert.deepEqual(pixel(fb,x,y),atari800Color(0x6e));
  assert.notEqual(hash(fa.rgba),hash(fb.rgba));
  assert.deepEqual(pixel(fa,0,y),atari800Color(0x82));
  a.dispose();b.dispose();
});

const wrapSource=mode=>`.segment "CODE"\nsei\ncld\n`+
  // Instruction at $33FF, LMS operands and JVB wrap to the same 1 KiB page.
  store(0x33ff,0x40|mode)+store(0x3000,0xff)+store(0x3001,0x4f)+
  store(0x3002,0x41)+store(0x3003,0xff)+store(0x3004,0x33)+
  // First screen byte at $4FFF, second must wrap to $4000, NOT $5000.
  store(0x4fff,0x1b)+store(0x4000,0xe4)+store(0x5000,0)+
  store(0xd016,0x26)+store(0xd017,0x4e)+store(0xd018,0x86)+store(0xd01a,0)+
  store(0xd402,0xff)+store(0xd403,0x33)+store(0xd400,0x22)+loop;

test('ANTIC E honors 1 KiB display-list wrap, 4 KiB screen wrap and two-bit pixel order',async()=>{
  const c=boot(await build(wrapSource(14))),f=c.frame();
  for(const [offset,color] of [[0,0],[2,0x26],[4,0x4e],[6,0x86],[8,0x86],[10,0x4e],[12,0x26],[14,0]]) {
    assert.deepEqual(pixel(f,32+offset,0),atari800Color(color));
    assert.deepEqual(pixel(f,33+offset,0),atari800Color(color));
  }
  assert.deepEqual(pixel(f,32,1),atari800Color(0)); // JVB waits, not another row.
  c.dispose();
});

test('ANTIC F uses COLPF2 hue/background and COLPF1 luminance for foreground',async()=>{
  const c=boot(await build(wrapSource(15))),f=c.frame();
  const bits=[0,0,0,1,1,0,1,1,1,1,1,0,0,1,0,0];
  for(let i=0;i<bits.length;i++)assert.deepEqual(pixel(f,32+i,0),atari800Color(bits[i]?0x8e:0x86));
  c.dispose();
});

test('ROM calls and unsupported hardware fail closed instead of silently succeeding',async()=>{
  const instructions=['jsr $e000','lda $d200','lda $d000',store(0xd200,0),store(0xd400,0x23),store(0xd01b,0x40),store(0xd01d,3),store(0xd404,1),store(0xd40e,0x40)];
  for(const code of instructions){const c=createAtari800Core(await build(`.segment "CODE"\n${code}\n${loop}`));assert.throws(()=>c.frame(),/Unsupported Atari 800/);c.dispose();}
  for(const instruction of [0x42,0xce,0x5e]) {
    const s=wrapSource(14).replace(store(0x33ff,0x4e),store(0x33ff,instruction));
    const c=createAtari800Core(await build(s));assert.throws(()=>c.frame(2),/Unsupported Atari 800/);c.dispose();
  }
});

test('frame batching, snapshot isolation, bounds and disposed lifecycle',async()=>{
  const p=await build(source),a=createAtari800Core(p),b=createAtari800Core(p);
  const batched=a.frame(3);b.frame();b.frame();const singles=b.frame();
  assert.equal(batched.frames,3);assert.equal(batched.rgba.length,W*H*4);
  assert.ok(batched.rgba instanceof Uint8ClampedArray);
  assert.equal(hash(batched.rgba),hash(singles.rgba));
  assert.deepEqual(a.inspect().state,b.inspect().state);
  const before=hash(batched.rgba);a.frame();assert.equal(hash(batched.rgba),before);
  const inspect=a.inspect();inspect.memory[0x2000]^=255;assert.notEqual(inspect.memory[0x2000],a.read(0x2000));
  for(const n of [0,4,-1,1.5,NaN])assert.throws(()=>a.frame(n));
  for(const n of [-1,65536,0.5])assert.throws(()=>a.read(n),RangeError);
  a.dispose();a.dispose();
  for(const fn of [()=>a.frame(),()=>a.inspect(),()=>a.read(0),()=>a.key('Space',true)])assert.throws(fn,/disposed/);
  b.dispose();
});

test('CPU-only bundle retains pinned MIT notice and has no firmware or runtime dependency',async()=>{
  const base=new URL('../src/vendor/6502ts/',import.meta.url);
  const bundle=await readFile(new URL('cpu.mjs',base),'utf8'),license=await readFile(new URL('upstream/LICENSE.md',base),'utf8');
  assert.ok(bundle.includes(license));
  const manifest=JSON.parse(await readFile(new URL('provenance.json',base),'utf8'));
  for(const entry of manifest.files)assert.equal(hash(await readFile(new URL(entry.path,base))),entry.sha256,entry.path);
  const graph=JSON.parse(await readFile(new URL('cpu-build-inputs.json',base),'utf8'));
  for(const filename of Object.keys(graph.inputs))assert.match(filename,/^src\/vendor\/6502ts\/(cpu-entry\.ts|upstream\/src\/(machine\/cpu\/|tools\/decorators\.ts))/);
  assert.deepEqual(graph.outputs['src/vendor/6502ts/cpu.mjs'].imports,[]);
  assert.equal(hash(bundle),'73f72ae03c7e57d3486ae7a98902ae6f47a7e97772f43417db36152144902b9c');
  assert.doesNotMatch(bundle.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,''),/\b(?:fetch|XMLHttpRequest|WebSocket|eval)\s*\(|new Function/);
});
