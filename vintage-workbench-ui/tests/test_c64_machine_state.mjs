import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {inspectC64NativePRG,validateC64NativePRG,validateC64Launch,validateC64Firmware} from '../src/emulators/c64-media.mjs';
import {encodeC64State,decodeC64State,validateC64State,c64Digest} from '../src/emulators/c64-state.mjs';
const readAsset=async url=>new Uint8Array(await readFile(url));
const firmware=Object.fromEntries(await Promise.all([['basic','basic_generic.rom'],['kernal','kernal_generic.rom'],['chargen','chargen_openroms.rom']].map(async([name,file])=>[name,await readAsset(new URL('../src/vendor/open-roms/'+file,import.meta.url))])));
const sidNative=Uint8Array.from([0,0xc0,0x78,0xa9,0x35,0x85,1,0xa9,0,0x8d,0,0xd4,0x8d,5,0xd4,0xa9,0x20,0x8d,1,0xd4,0xa9,0xf0,0x8d,6,0xd4,0xa9,15,0x8d,0x18,0xd4,0xa9,0x21,0x8d,4,0xd4,0x4c,33,0xc0]);
const native=Uint8Array.from([0,0xc0,0x78,0xa9,0x35,0x85,1,0xa9,12,0x8d,0x20,0xd0,0xee,0,0xc1,0x4c,10,0xc0]);
test('native PRGs are independent of SYS compiler validation and never wrap at $10000',()=>{
  assert.deepEqual(inspectC64NativePRG(native),{loadAddress:0xc000,endAddress:0xc010,payloadLength:16});
  assert.equal(validateC64NativePRG(new Uint8Array(65538)).length,65538);
  assert.equal(inspectC64NativePRG(Uint8Array.of(255,255,42)).endAddress,65536);
  for(const bad of [new Uint8Array(2),new Uint8Array(65539),Uint8Array.of(255,255,42,43)])assert.throws(()=>validateC64NativePRG(bad));
  assert.throws(()=>validateC64Launch('run',null,native),/\$0801/);
  for(const entry of [-1,65536,1.5,null,'49152'])assert.throws(()=>validateC64Launch('sys',entry));
  assert.throws(()=>validateC64Firmware({...firmware,basic:new Uint8Array(8191)}));
  assert.throws(()=>validateC64Firmware({...firmware,wasm:new Uint8Array(3)}),/only basic/);
});
test('native C000 SYS executes through firmware and load-only neither runs nor loses final RAM byte',async()=>{
  const core=await createC64Core(native,{readAsset,launch:'sys',entryAddress:49152});
  const loaded=await createC64Core(Uint8Array.of(255,255,42),{readAsset,launch:'load'});
  const auto=await createC64Core(native,{readAsset});
  try{assert.equal(core.inspect().border,12);assert.equal(loaded.inspect(65535).ram[0],42);assert.equal(auto.status.launch,'load');assert.deepEqual(auto.inspect(49152,16).ram,native.slice(2));}
  finally{core.dispose();loaded.dispose();auto.dispose();}
});
test('selected firmware is used without fetching replacements and caller buffers remain unchanged',async()=>{
  const before=firmware.basic.slice(),reads=[];
  const core=await createC64Core(undefined,{firmware,readAsset:async url=>{reads.push(url.pathname);return readAsset(url);}});
  try{assert.equal(reads.length,1);assert.match(reads[0],/c64\.wasm$/);assert.equal(core.status.firmware,'user');assert.match(core.bootScreen,/READY\./);assert.deepEqual(firmware.basic,before);}finally{core.dispose();}
});
test('firmware-free state round-trip preserves exact CPU RAM video and SID continuation',async()=>{
  const core=await createC64Core(sidNative,{readAsset,launch:'sys',entryAddress:49152,inputMode:'keyboard',joystickPort:1});let restored;
  try{
    assert.ok(core.frame(3).audio.some(x=>Math.abs(x)>.01));const bytes=await core.saveState(),decoded=await decodeC64State(bytes);
    assert.equal(decoded.frames,3);assert.equal(decoded.inputMode,'keyboard');assert.equal(decoded.joystickPort,1);
    // Full ROM byte sequences are absent; replacing ROMs requires an exact hash match.
    assert.equal(Buffer.from(decoded.payload).includes(Buffer.from(firmware.basic)),false);
    assert.equal(Buffer.from(decoded.payload).includes(Buffer.from(firmware.kernal)),false);
    assert.equal(Buffer.from(decoded.payload).includes(Buffer.from(firmware.chargen)),false);
    restored=await createC64Core(undefined,{readAsset,state:bytes});
    assert.deepEqual(restored.inspect(0,65536),core.inspect(0,65536));
    assert.deepEqual(restored.screen(),core.screen());assert.equal(restored.status.frames,3,'preview must not execute a frame');
    for(let i=0;i<4;i++){const a=core.frame(3),b=restored.frame(3);assert.equal(a.frames,b.frames);assert.deepEqual(a.rgba,b.rgba);assert.deepEqual(a.audio,b.audio);}
    restored.reset();restored.frame(3);assert.notEqual(restored.inspect().pc,core.inspect().pc);
  }finally{core.dispose();restored?.dispose();}
});
test('state corruption, invalid headers and mismatched core/firmware fail before instantiation',async()=>{
  const core=await createC64Core(undefined,{readAsset});const bytes=await core.saveState();core.dispose();
  for(const at of [0,12,80,112,116,117,118,400]){const bad=bytes.slice();bad[at]^=255;await assert.rejects(()=>decodeC64State(bad));}
  assert.throws(()=>validateC64State(new Uint8Array(1024*1024+1)));
  await assert.rejects(()=>decodeC64State(bytes,{coreHash:new Uint8Array(32)}),/core build/);
  const altered={...firmware,basic:firmware.basic.slice()};altered.basic[0]^=1;
  await assert.rejects(()=>createC64Core(undefined,{readAsset,firmware:altered,state:bytes}),/same firmware/);
  const decoded=await decodeC64State(bytes),changed=await encodeC64State(decoded.payload,{...decoded,version:999,coreHash:bytes.slice(16,48),firmwareHash:bytes.slice(48,80)});
  await assert.rejects(()=>createC64Core(undefined,{readAsset,state:changed}),/rejected/);
});
function bridgePlayer(){
  let callback=null;const exits=[];
  const adapter=createBrowserC64Adapter({
    workerFactory(){const worker=new Worker(new URL('./fixtures/c64-node-worker.mjs',import.meta.url));const bridge={postMessage:(...a)=>worker.postMessage(...a),terminate:()=>worker.terminate()};worker.on('message',data=>bridge.onmessage?.({data}));worker.on('error',e=>bridge.onerror?.({message:e.message}));exits.push(new Promise(r=>worker.once('exit',r)));return bridge;},
    requestFrame:fn=>{callback=fn;return 1;},cancelFrame:()=>{callback=null;},
    createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(426496)}),putImageData(){}})}),
  });
  return {adapter,exits,get scheduled(){return !!callback;}};
}
test('actual Worker adapter saves only paused state and restores paused muted with saved controls',async()=>{
  const a=bridgePlayer(),b=bridgePlayer();
  try{
    await a.adapter.start({program:native,launch:'sys',entryAddress:49152,inputMode:'keyboard',joystickPort:1});
    await assert.rejects(()=>a.adapter.captureState(),/Pause/);a.adapter.pause(true);
    const bytes=await a.adapter.captureState();await decodeC64State(bytes);assert.equal(a.adapter.status.state,'paused');
    await b.adapter.start({state:bytes});assert.equal(b.adapter.status.state,'paused');assert.equal(b.adapter.status.muted,true);assert.equal(b.adapter.status.inputMode,'keyboard');assert.equal(b.adapter.status.joystickPort,1);assert.equal(b.scheduled,false);
    b.adapter.pause(false);assert.equal(b.scheduled,true);assert.equal(b.adapter.reset(),true);
  }finally{await a.adapter.stop();await b.adapter.stop();await Promise.all([...a.exits,...b.exits]);}
});

test('checksum-valid NaN chip states are rejected before exposure',async()=>{
  const core=await createC64Core(undefined,{readAsset});const bytes=await core.saveState();core.dispose();
  const decoded=await decodeC64State(bytes),metadata={...decoded,coreHash:bytes.slice(16,48),firmwareHash:bytes.slice(48,80)};
  // Pinned wasm32 c64_t layout, independently measured via offsetof with the build toolchain.
  for(const offset of [880,884,888,892]){
    const payload=decoded.payload.slice();new DataView(payload.buffer).setFloat32(offset,NaN,true);
    const forged=await encodeC64State(payload,metadata);
    await assert.rejects(()=>createC64Core(undefined,{readAsset,state:forged}),/rejected/,`SID float ${offset}`);
  }
});

test('snapshot file pointers, maps and dedicated ROM regions are reconstructed rather than trusted',async()=>{
  const baseline=await createC64Core(sidNative,{readAsset,launch:'sys',entryAddress:49152});let restored;
  try {
    baseline.frame(3);const bytes=await baseline.saveState(),decoded=await decodeC64State(bytes),payload=decoded.payload.slice();
    // wasm32 offsets measured independently with offsetof(c64_t, field) using the
    // pinned official toolchain. Changing core layout changes its hash and these tests.
    for(const [start,end] of [[36,48],[296,304],[252,256],[7272,7280],[7260,7272],[2136,4696],[4696,7256],[77944,82040],[82040,90232],[90232,98424]])payload.fill(255,start,end);
    const forged=await encodeC64State(payload,{...decoded,coreHash:bytes.slice(16,48),firmwareHash:bytes.slice(48,80)});
    restored=await createC64Core(undefined,{readAsset,state:forged});assert.deepEqual(restored.inspect(0,65536),baseline.inspect(0,65536));
    for(let i=0;i<4;i++){const a=baseline.frame(),b=restored.frame();assert.deepEqual(a.rgba,b.rgba);assert.deepEqual(a.audio,b.audio);assert.deepEqual(restored.inspect(0,65536),baseline.inspect(0,65536));}
    const invalid=decoded.payload.slice();new DataView(invalid.buffer).setFloat32(7288,NaN,true);
    await assert.rejects(()=>encodeC64State(invalid,{...decoded,coreHash:bytes.slice(16,48),firmwareHash:bytes.slice(48,80)}).then(state=>createC64Core(undefined,{readAsset,state})),/rejected/);
  }finally{baseline.dispose();restored?.dispose();}
});
