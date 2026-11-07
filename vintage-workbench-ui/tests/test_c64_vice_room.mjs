import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {ready,respond,flush,until}=createRequire(import.meta.url)('./test_room_ui.cjs');
async function setup(){const e=await ready(false,{c64Ready:true});e.machine('c64').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await flush();e.e.c64Engine.value='vice';e.e.c64Engine.fire('change');await flush();return e;}
function tape(){const b=new Uint8Array(98);b.set(new TextEncoder().encode('C64 tape image file'));b[33]=1;b[34]=1;b[36]=1;b[64]=1;b[67]=16;b[68]=2;b[69]=16;b[72]=96;b[96]=0x60;b[97]=0x60;return b;}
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
 assert.equal(e.instances[0].args.engine,'vice');assert.equal(e.instances[0].args.region,'ntsc');assert.equal(e.instances[0].args.filename,'MY-TAPE.t64');assert.equal(e.instances[0].args.program.length,98);assert.equal(e.instances[0].args.firmware.kernal.length,8192);assert.equal(e.builds.length,0);assert.equal(e.e.source.value,source);
});
