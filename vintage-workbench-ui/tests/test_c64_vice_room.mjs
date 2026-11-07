import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {ready,respond,flush,until}=createRequire(import.meta.url)('./test_room_ui.cjs');
async function setup(){const e=await ready(false,{c64Ready:true});e.machine('c64').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await flush();e.e.c64Engine.value='vice';e.e.c64Engine.fire('change');await flush();return e;}
function tape(){const b=new Uint8Array(98);b.set(new TextEncoder().encode('C64 tape image file'));b[33]=1;b[34]=1;b[36]=1;b[64]=1;b[65]=0x82;b[67]=16;b[68]=2;b[69]=16;b[72]=96;b[96]=0x60;b[97]=0x60;return b;}
const importTape=async e=>{const b=tape();e.e.programFile.fire('change',{target:{files:[{name:'MY-TAPE.t64',size:b.length,arrayBuffer:async()=>b.buffer}],value:'file'}});await until(()=>e.value('nativePrograms.has("c64")'));};
test('real Room imports VICE tape separately, displays its actual export extension and blocks chips replay',async()=>{
 const e=await setup(),source=e.e.source.value;await importTape(e);
 assert.equal(e.e.binaryBtn.textContent,'Export .T64');assert.equal(e.value('lastBuild.filename'),'MY-TAPE.t64');assert.equal(e.e.source.value,source);
 e.e.c64Engine.value='chips';e.e.c64Engine.fire('change');e.e.nativeRunBtn.click();await flush();
 assert.equal(e.instances.length,0);assert.match(e.e.status.textContent,/PRG files only/);assert.equal(e.value('lastBuild.filename'),'MY-TAPE.t64');
});
test('real Room applies local VICE firmware and sends tape bytes plus NTSC without source compilation',async()=>{
 const e=await setup(),source=e.e.source.value;
 for(const [id,size]of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096]])e.e[id].files=[{size,arrayBuffer:async()=>new Uint8Array(size).buffer}];
 e.e.c64ApplyFirmware.click();await until(()=>e.value('!c64Workbench.busy'));assert.ok(e.value('c64Workbench.settings().firmware'));
 e.e.c64Region.value='ntsc';e.e.c64Region.fire('change');await importTape(e);e.e.nativeRunBtn.click();await until(()=>e.instances.length===1&&!e.value('starting'));
 assert.equal(e.instances[0].args.t64EntryIndex,0);assert.equal(e.instances[0].args.engine,'vice');assert.equal(e.instances[0].args.region,'ntsc');assert.equal(e.instances[0].args.filename,'MY-TAPE.t64');assert.equal(e.instances[0].args.program.length,98);assert.equal(e.instances[0].args.firmware.kernal.length,8192);assert.equal(e.builds.length,0);assert.equal(e.e.source.value,source);
});

test('writable C64 runtime requires discard permission on Stop and machine switch and warns on unload',async()=>{
 const e=await setup();
 e.value("adapter=adapters.c64({onStatus(){}});adapter.status={state:'running',disk:{name:'test.d64',writable:true}};");const a=e.instances.at(-1);
 e.setConfirm(false);e.e.stopBtn.click();await flush();assert.equal(a.stops,0);
 e.machine('dos').click();await flush();assert.equal(e.value('controller.current'),'c64');assert.equal(a.stops,0);
 assert.equal(e.window.fire('beforeunload').prevented,true);e.window.fire('pagehide');await flush();assert.equal(a.stops,0);assert.equal(a.status.state,'paused');
 e.setConfirm(true);e.e.stopBtn.click();await flush();assert.equal(a.stops,1);
});
async function viceState(){
 const {encodeViceState}=await import('../src/emulators/c64-vice-state.mjs');
 const names=['MAINCPU','C64MEM','VIC-II','CIA1','CIA2'],payload=new Uint8Array(58+names.length*22);
 payload.set(new TextEncoder().encode('VICE Snapshot File\x1a'));payload[19]=2;payload.set(new TextEncoder().encode('C64SC'),21);
 names.forEach((name,i)=>{const p=58+i*22;payload.set(new TextEncoder().encode(name),p);new DataView(payload.buffer).setUint32(p+18,22,true);});
 return encodeViceState({payload,rgba:new Uint8ClampedArray(4),coreHash:new Uint8Array(32),firmwareHash:new Uint8Array(32),region:'ntsc',frames:1,inputMode:'keyboard',joystickPort:1,width:1,height:1});
}
const firmware=async e=>{for(const [id,size]of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096]])e.e[id].files=[{size,arrayBuffer:async()=>new Uint8Array(size).buffer}];e.e.c64ApplyFirmware.click();await until(()=>!e.value('c64Workbench.busy'));};
const stateFile=(e,bytes)=>e.e.c64StateFile.fire('change',{target:{files:[{name:'session.slvice',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
test('VICE prepared restore requires firmware and retains live runtime when candidate restore fails',async()=>{
 const e=await setup(),bytes=await viceState();stateFile(e,bytes);await flush();assert.equal(e.instances.length,0);assert.match(e.e.status.textContent,/requires matching local firmware/);
 await firmware(e);e.value("adapter=adapters.c64({onStatus(){}});adapter.status={state:'running'};");const original=e.instances.at(-1);e.setC64StateStartError('Firmware mismatch');
 stateFile(e,bytes);await until(()=>!e.value('c64Workbench.busy'));assert.equal(original.stops,0);assert.equal(e.value('adapter'),original);assert.equal(e.instances.at(-1).stops,1);assert.match(e.e.status.textContent,/Firmware mismatch/);
});
test('VICE pending prepared restore cannot replace a newer machine session',async()=>{
 const e=await setup(),bytes=await viceState();await firmware(e);let resolve;const promise=new Promise(r=>resolve=r);e.setC64StateStartGate({promise});
 stateFile(e,bytes);await until(()=>e.instances.length===1);const candidate=e.instances[0];
 e.machine('dos').click();await flush();resolve();await until(()=>!e.value('c64Workbench.busy'));assert.equal(e.value('controller.current'),'dos');assert.equal(e.value('adapter'),null);assert.equal(candidate.stops,1);
});
test('enabled writable checkbox applies only to native D64 and cannot block firmware or prepared restore',async()=>{
 const e=await setup();await firmware(e);e.e.c64DiskWritable.checked=true;
 assert.equal(e.value('C64_VICE_DISK_WRITES_SUPPORTED'),true);
 e.value("nativePrograms.set('c64',{program:new Uint8Array(174848),filename:'local.d64'})");
 assert.equal(e.value('c64Workbench.settings(true).diskWritable'),true);assert.equal(e.value('c64Workbench.settings(false).diskWritable'),false);
 e.e.c64Boot.click();await until(()=>e.instances.length===1&&!e.value('starting'));assert.equal(e.instances[0].args.diskWritable,false);
 e.e.stopBtn.click();await flush();const bytes=await viceState();stateFile(e,bytes);await until(()=>e.instances.length===2&&!e.value('c64Workbench.busy'));
 assert.equal(e.instances[1].args.diskWritable,false);assert.equal(e.value('adapter'),e.instances[1]);assert.equal(e.instances[1].status.state,'paused');
});

test('real Room requires a T64 entry and preserves imported archive and export after selection',async()=>{
 const e=await setup();await firmware(e);const b=new Uint8Array(132),first=tape();b.set(first.subarray(0,96));b[34]=2;b[36]=2;b[72]=128;b.set(b.subarray(64,96),96);b[104]=130;b.set([0x60,0x60,0x60,0x60],128);
 e.e.programFile.fire('change',{target:{files:[{name:'TWO.t64',size:b.length,arrayBuffer:async()=>b.buffer}],value:'file'}});await until(()=>e.value('nativePrograms.has("c64")'));
 e.e.nativeRunBtn.click();await flush();assert.equal(e.instances.length,0);assert.match(e.e.status.textContent,/Choose a T64 program/);
 e.e.c64T64Entry.value='1';e.e.c64T64Entry.fire('change');e.e.c64Launch.value='load';e.e.nativeRunBtn.click();await until(()=>e.instances.length===1&&!e.value('starting'));
 assert.equal(e.instances[0].args.t64EntryIndex,1);assert.equal(e.instances[0].args.launch,'load');assert.deepEqual(e.instances[0].args.program,b);assert.deepEqual(e.value('nativePrograms.get("c64").program'),b);assert.equal(e.e.binaryBtn.textContent,'Export .T64');assert.equal(e.e.c64T64Entry.disabled,true);
});
