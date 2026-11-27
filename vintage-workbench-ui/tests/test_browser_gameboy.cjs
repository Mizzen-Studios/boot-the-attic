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
