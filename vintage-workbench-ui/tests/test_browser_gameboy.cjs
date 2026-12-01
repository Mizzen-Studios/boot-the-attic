const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const adapter = import(require("node:url").pathToFileURL(path.join(root, "src/emulators/browser-gameboy.js")).href);
// Synthetic headers are only lifecycle fixtures, never presented as playable output.
function fixture() { const bytes = new Uint8Array(32768); let sum=0; for(let i=0x134;i<=0x14c;i++) sum=(sum-bytes[i]-1)&255; bytes[0x14d]=sum; return bytes; }
function canvas() { return {getContext: () => ({createImageData: () => ({data:new Uint8ClampedArray(160*144*4)}),putImageData(){}})}; }
function harness(overrides={}) {
  let next=0; const queued=new Map(), calls=[];
  const module={HEAPU8:new Uint8Array(200000),_malloc:()=>100000,_free:p=>calls.push(['free',p]),_emulator_new_simple:()=>1,_emulator_delete:e=>calls.push(['delete',e]),_emulator_set_builtin_palette(){},_joypad_new:()=>2,_joypad_delete:p=>calls.push(['joypadDelete',p]),_emulator_set_default_joypad_callback(){},_emulator_get_ticks_f64:()=>0,_emulator_run_until_f64:()=>5,_get_frame_buffer_ptr:()=>0,_get_frame_buffer_size:()=>160*144*4};
  for(const key of ['A','B','up','down','left','right','start','select']) module['_set_joyp_'+key]=(e,v)=>calls.push([key,v]);
  Object.assign(module,overrides);
  return {module,calls,queued,options:{runtimeFactory:async()=>module,createCanvas:canvas,requestFrame:cb=>{queued.set(++next,cb);return next;},cancelFrame:id=>queued.delete(id)},step(time=0){const [id,cb]=queued.entries().next().value;queued.delete(id);cb(time);}};
}
test('validates bounds, declared size and checksum',async()=>{const {validateGameBoyROM:v}=await adapter; assert.equal(v(fixture()).length,32768);assert.throws(()=>v(new Uint8Array(12)));const b=fixture();b[0x134]++;assert.throws(()=>v(b),/checksum/);const c=fixture();c[0x148]=1;assert.throws(()=>v(c),/size/);});
test('frames, callbacks, keys, pause and repeated cleanup',async()=>{const {createBrowserGameBoyAdapter:create}=await adapter;const h=harness();const a=create({...h.options,onFrame(){throw Error('UI');},onStatus(){throw Error('UI');}});await a.start({program:fixture()});h.step();assert.equal(a.status.frames,1);assert.equal(a.key('KeyZ',true),true);assert.equal(a.key('KeyQ',true),false);assert.throws(()=>a.key('KeyZ',1),TypeError);assert.throws(()=>a.pause('false'),TypeError);a.pause(true);assert.ok(h.calls.some(c=>c[0]==='A'&&c[1]===0));assert.equal(h.queued.size,0);a.pause(false);h.step(10);await a.start({program:fixture()});await a.stop();await a.stop();assert.equal(h.calls.filter(c=>c[0]==='free').length,2);assert.equal(h.calls.filter(c=>c[0]==='delete').length,2);assert.equal(h.calls.filter(c=>c[0]==='joypadDelete').length,2);assert.equal(h.queued.size,0);});
test('stop completes and frees resources when releasing a held key throws',async()=>{const {createBrowserGameBoyAdapter:create}=await adapter;const h=harness({_set_joyp_A:(e,v)=>{if(v===0)throw Error('trap');}});const a=create(h.options);await a.start({program:fixture()});assert.equal(a.key('KeyZ',true),true);await a.stop();assert.equal(a.status.state,'idle');assert.equal(h.calls.filter(c=>c[0]==='delete').length,1);assert.equal(h.calls.filter(c=>c[0]==='joypadDelete').length,1);assert.equal(h.calls.filter(c=>c[0]==='free').length,1);assert.equal(h.queued.size,0);});
test('stop during asynchronous loading never allocates',async()=>{const {createBrowserGameBoyAdapter:create}=await adapter;const h=harness();let resolve;const a=create({...h.options,runtimeFactory:()=>new Promise(r=>resolve=r)});const start=a.start({program:fixture()});await a.stop();resolve(h.module);await start;assert.equal(a.status.state,'idle');assert.equal(h.queued.size,0);assert.equal(h.calls.length,0);});
test('failed cartridge releases ROM and stalled core is bounded',async()=>{const {createBrowserGameBoyAdapter:create}=await adapter;const h=harness({_emulator_new_simple:()=>0});const a=create(h.options);await assert.rejects(a.start({program:fixture()}));assert.deepEqual(h.calls,[['free',100000]]);let count=0;const stall=harness({_emulator_run_until_f64:()=>{count++;return 0;}});const b=create(stall.options);await b.start({program:fixture()});stall.step();assert.equal(count,128);assert.equal(b.status.state,'error');assert.equal(stall.queued.size,0);});
test('newest start wins and long RAF gaps never request over five frames',async()=>{
  const {createBrowserGameBoyAdapter:create}=await adapter;const h=harness();const pending=[];
  const a=create({...h.options,runtimeFactory:()=>new Promise(resolve=>pending.push(resolve))});
  const first=a.start({program:fixture()}), second=a.start({program:fixture()});
  pending[1](h.module);await second;pending[0](h.module);await first;
  assert.equal(h.queued.size,1);await a.stop();assert.equal(h.calls.filter(c=>c[0]==='free').length,1);
  const targets=[];const timed=harness({_emulator_run_until_f64:(_,target)=>{targets.push(target);return 4;}});
  const b=create(timed.options);await b.start({program:fixture()});timed.step(0);timed.step(999999);
  assert.ok(targets.every(target=>target<=Math.floor(4194304*5/60)));await b.stop();
});
// Deterministic fake-core tests for the startup position probe. They prove event gating, guards and identity,
// not that a real ROM draws a sprite; the real-WASM test below is the only one that runs binjgb.
const OAM = {y: 0xfe00, x: 0xfe01, ly: 0xff44, stat: 0xff41};
function oamHarness(values, extra = {}) {
  const reads = [];
  const h = harness({_emulator_read_mem: (e, address) => { reads.push(address); return values[address]; }, ...extra});
  return {h, reads};
}
const validOam = () => ({[OAM.ly]: 144, [OAM.stat]: 0x91, [OAM.y]: 72, [OAM.x]: 80});
test('position probe (fake core) ignores invalid initial OAM bytes and VBlank-guard failures, then samples once',async()=>{
  const {createBrowserGameBoyAdapter:create}=await adapter;
  const values={...validOam(),[OAM.y]:0,[OAM.x]:0}, {h,reads}=oamHarness(values), samples=[], order=[];
  const probe=Object.freeze({onSample:s=>{samples.push(s);order.push('sample');}});
  const a=create({...h.options,onFrame:()=>order.push('frame')});
  await a.start({program:fixture(),positionProbe:probe});
  assert.equal(a.status.lessonPositionSupported,true);
  for(const [y,x] of [[0,0],[255,255],[0,80],[72,0],[255,80],[72,255],[undefined,80],[12,80],[72,4]]){values[OAM.y]=y;values[OAM.x]=x;h.step();}
  assert.equal(samples.length,0);
  values[OAM.y]=72;values[OAM.x]=80;
  values[OAM.ly]=100;h.step();
  values[OAM.ly]=144;values[OAM.stat]=0x92;h.step();
  assert.equal(samples.length,0);
  values[OAM.stat]=0x91;h.step();
  assert.equal(samples.length,1);
  const s=samples[0];
  assert.deepEqual([s.oamX,s.oamY,s.screenX,s.screenY,s.ly,s.mode,s.frame],[80,72,72,56,144,1,12]);
  assert.equal(s.probe,probe);assert.ok(Object.isFrozen(s));
  assert.deepEqual(order.slice(-2),['frame','sample']);
  const count=reads.length;h.step();h.step();
  assert.equal(samples.length,1);assert.equal(reads.length,count);
  await a.stop();assert.equal(a.status.lessonPositionSupported,undefined);
});
test('position probe (fake core) reads only after a NEW_FRAME event and only for an explicit opt-in',async()=>{
  const {createBrowserGameBoyAdapter:create}=await adapter;
  const samples=[];
  {const {h,reads}=oamHarness(validOam(),{_emulator_run_until_f64:()=>4});const a=create(h.options);
    await a.start({program:fixture(),positionProbe:{onSample:s=>samples.push(s)}});h.step();h.step();
    assert.equal(reads.length,0);assert.equal(samples.length,0);await a.stop();}
  {const {h,reads}=oamHarness(validOam());const a=create({...h.options,onLessonPosition:s=>samples.push(s)});
    await a.start({program:fixture()});assert.equal(a.status.lessonPositionSupported,undefined);h.step();h.step();
    assert.equal(reads.length,0);assert.equal(samples.length,0);await a.stop();}
  // A core that cannot read memory never offers the probe and never invents a value.
  {const h=harness();const a=create({...h.options,onLessonPosition:s=>samples.push(s)});
    await a.start({program:fixture(),positionProbe:{}});assert.equal(a.status.lessonPositionSupported,undefined);h.step();assert.equal(samples.length,0);await a.stop();}
  // Without a per-start callback the factory callback receives the sample.
  {const {h}=oamHarness(validOam());const a=create({...h.options,onLessonPosition:s=>samples.push(s)});
    await a.start({program:fixture(),positionProbe:{}});h.step();assert.equal(samples.length,1);assert.equal(samples[0].oamX,80);await a.stop();}
});
test('position probe (fake core) caps retries when OAM never becomes valid',async()=>{
  const {createBrowserGameBoyAdapter:create}=await adapter;
  const values={...validOam(),[OAM.y]:0,[OAM.x]:0},{h,reads}=oamHarness(values),samples=[];
  const a=create(h.options);await a.start({program:fixture(),positionProbe:{onSample:s=>samples.push(s)}});
  for(let i=0;i<130;i++)h.step();
  values[OAM.y]=72;values[OAM.x]=80;h.step();
  assert.equal(reads.filter(address=>address===OAM.ly).length,120);assert.equal(samples.length,0);await a.stop();
});
test('position probe (fake core) gives no stale sample after key input, stop, a newer session or a stopping callback',async()=>{
  const {createBrowserGameBoyAdapter:create}=await adapter;
  const samples=[];
  // Input before the first valid reading means the screen may no longer show the startup position.
  {const values={...validOam(),[OAM.y]:0},{h}=oamHarness(values);const a=create(h.options);
    await a.start({program:fixture(),positionProbe:{onSample:s=>samples.push(s)}});h.step();
    assert.equal(a.key('KeyZ',true),true);values[OAM.y]=72;h.step();h.step();assert.equal(samples.length,0);await a.stop();}
  // Stop before the first frame.
  {const {h}=oamHarness(validOam());const a=create(h.options);
    await a.start({program:fixture(),positionProbe:{onSample:s=>samples.push(s)}});await a.stop();assert.equal(h.queued.size,0);assert.equal(samples.length,0);}
  // A newer session without a probe supersedes the older run.
  {const {h}=oamHarness(validOam());const a=create(h.options);
    await a.start({program:fixture(),positionProbe:{onSample:s=>samples.push(s)}});
    await a.start({program:fixture()});assert.equal(a.status.lessonPositionSupported,undefined);h.step();h.step();assert.equal(samples.length,0);await a.stop();}
  // A callback that stops the session is safe and delivers once.
  {const {h}=oamHarness(validOam());let a;let delivered=0;a=create(h.options);
    await a.start({program:fixture(),positionProbe:{onSample:()=>{delivered++;void a.stop();}}});h.step();
    assert.equal(delivered,1);await a.stop();assert.equal(a.status.state,'idle');assert.equal(h.queued.size,0);}
});
test('real pinned WASM executes compiler-produced ROM and yields actual RGBA frames',async t=>{
  const romPath=process.env.GAMEBOY_TEST_ROM;
  if(!romPath) return t.skip('Set GAMEBOY_TEST_ROM to a real RGBDS-compiled homebrew ROM; no mock execution claim.');
  const vendor=path.join(root,'src/vendor/binjgb');
  const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
  vm.runInContext(fs.readFileSync(path.join(vendor,'binjgb.js'),'utf8'),context);
  const {createBrowserGameBoyAdapter:create}=await adapter;const h=harness();let frames=0, pixels;
  const a=create({...h.options,runtimeFactory:options=>context.Binjgb({...options,wasmBinary:fs.readFileSync(path.join(vendor,'binjgb.wasm'))}),createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(160*144*4)}),putImageData:image=>{pixels=image.data.slice();}})}),onFrame:()=>frames++});
  await a.start({program:new Uint8Array(fs.readFileSync(romPath))});for(let i=0;i<120;i++)h.step(i*1000/60);
  assert.equal(a.status.state,'running');assert.ok(a.status.frames>=100);assert.ok(frames>=100);assert.equal(pixels.length,92160);assert.ok(new Set(pixels).size>2);a.key('KeyZ',true);for(let i=120;i<150;i++)h.step(i*1000/60);a.key('KeyZ',false);
  a.pause(true);const sample=a.inspectDebug(0xc000);
  assert.ok(Number.isInteger(sample.pc)&&sample.pc>=0&&sample.pc<=0xffff);
  assert.equal(sample.ram.length,16);assert.equal(a.inspectDebug(0xffff).ram,null);
  const byte=sample.ram[0];sample.ram[0]^=255;assert.equal(a.inspectDebug(0xc000).ram[0],byte);
  await a.stop();assert.equal(a.inspectDebug(0xc000),null);assert.equal(h.queued.size,0);
});
