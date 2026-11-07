import test from 'node:test';
import assert from 'node:assert/strict';
import {createC64Workbench} from '../src/c64-workbench.mjs';
import {encodeC64State} from '../src/emulators/c64-state.mjs';
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
const flush=async()=>{for(let i=0;i<5;i++)await new Promise(r=>setImmediate(r));};
const file=(name,bytes,gate)=>({name,size:bytes.length,arrayBuffer:async()=>{if(gate)await gate.promise;return bytes.slice().buffer;}});
const sampleState=()=>encodeC64State(new Uint8Array(500),{version:1,frames:12,inputMode:'keyboard',joystickPort:1,coreHash:new Uint8Array(32),firmwareHash:new Uint8Array(32)});
function harness(){
 const elements=new Map(),output=[],downloads=[],restores=[];
 const document={getElementById(id){if(!elements.has(id))elements.set(id,{value:'',listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}});return elements.get(id);}};
 const state={machine:'c64',epoch:1,busy:false,adapter:null};let confirmation=true;
 const ui=createC64Workbench({document,getState:()=>state,report:m=>output.push(m),refresh(){ui.render();},releaseKeyboard(){},download:(...a)=>downloads.push(a),restore:async bytes=>restores.push(bytes),confirm:()=>confirmation});
 const $=id=>document.getElementById(id);
 return {ui,state,$,output,downloads,restores,setConfirmation:v=>confirmation=v,click:id=>$(id).listeners.click(),change:(id,f)=>{$(id).files=[f];return $(id).listeners.change({target:$(id)});}};
}
test('firmware selection is explicit, size-bounded, tab-local, immutable and forgettable',async()=>{
 const h=harness();h.ui.render();assert.equal(h.$('c64StateSave').disabled,true);
 h.$('c64BasicRom').files=[file('basic.rom',new Uint8Array(8192))];h.$('c64KernalRom').files=[file('kernal.rom',new Uint8Array(8192))];h.$('c64CharRom').files=[file('chars.rom',new Uint8Array(4096))];
 await h.click('c64ApplyFirmware');assert.equal(h.ui.settings().firmware.basic.length,8192);assert.match(h.output.at(-1),/not uploaded/);assert.equal(h.$('c64Boot').textContent,'Boot local firmware');
 h.click('c64ClearFirmware');assert.equal(h.ui.settings().firmware,null);assert.equal(h.$('c64BasicRom').value,'');
 h.$('c64BasicRom').files=[file('short.rom',new Uint8Array(10))];await h.click('c64ApplyFirmware');assert.match(h.output.at(-1),/8192/);assert.equal(h.ui.settings().firmware,null);
});
test('late firmware read after runtime replacement never changes current firmware',async()=>{
 const h=harness(),gate=deferred();for(const [id,n] of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096]])h.$(id).files=[file('local.rom',new Uint8Array(n),gate)];
 const pending=h.click('c64ApplyFirmware');h.state.epoch++;gate.resolve();await pending;assert.equal(h.ui.settings().firmware,null);assert.equal(h.ui.busy,false);
});
test('compiler startup ignores native SYS settings and native entry validation is explicit',()=>{
 const h=harness();h.$('c64Launch').value='sys';h.$('c64Entry').value='49152';assert.equal(h.ui.settings(true).entryAddress,49152);assert.equal(h.ui.settings(false).launch,'auto');
 h.$('c64Entry').value='1e3';assert.throws(()=>h.ui.settings(true),/decimal/);h.$('c64Entry').value='65536';assert.throws(()=>h.ui.settings(true),/65535/);
});
test('save pauses and downloads separate state while stale completion cannot download',async()=>{
 const h=harness(),bytes=await sampleState(),gate=deferred();
 const adapter={status:{state:'running'},pause(p){this.status.state=p?'paused':'running';},captureState:async()=>{await gate.promise;return bytes;}};h.state.adapter=adapter;
 const first=h.click('c64StateSave');assert.equal(adapter.status.state,'paused');assert.equal(h.ui.busy,true);gate.resolve();await first;
 assert.equal(h.downloads[0][1],'C64-machine.slc64');assert.match(h.output.at(-1),/firmware ROM regions and source are omitted/);
 const next=deferred();adapter.captureState=async()=>{await next.promise;return bytes;};const pending=h.click('c64StateSave');h.state.epoch++;next.resolve();await pending;assert.equal(h.downloads.length,1);
});
test('restore validates before confirmation and cancel keeps live runtime untouched',async()=>{
 const h=harness(),bytes=await sampleState();h.state.adapter={status:{state:'running'}};h.setConfirmation(false);
 await h.change('c64StateFile',file('state.slc64',bytes));assert.equal(h.restores.length,0);
 h.setConfirmation(true);const corrupt=bytes.slice();corrupt[200]^=1;await h.change('c64StateFile',file('bad.slc64',corrupt));assert.match(h.output.at(-1),/checksum/);assert.equal(h.restores.length,0);
 await h.change('c64StateFile',file('good.slc64',bytes));assert.equal(h.restores.length,1);assert.deepEqual(h.restores[0],bytes);
});
test('reset requires confirmation and active state; changing machine cancels import read',async()=>{
 const h=harness();let resets=0;h.state.adapter={status:{state:'paused'},reset(){resets++;return true;}};h.setConfirmation(false);h.click('c64Reset');assert.equal(resets,0);h.setConfirmation(true);h.click('c64Reset');assert.equal(resets,1);
 const gate=deferred(),bytes=await sampleState(),pending=h.change('c64StateFile',file('state.slc64',bytes,gate));h.state.machine='dos';gate.resolve();await pending;assert.equal(h.restores.length,0);assert.equal(h.ui.busy,false);
});

test('late firmware and capture failures cannot overwrite a newer runtime status',async()=>{
 const h=harness(),gate=deferred();
 for(const [id,n] of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096]])h.$(id).files=[file('local.rom',new Uint8Array(n),gate)];
 const pending=h.click('c64ApplyFirmware');h.state.epoch++;gate.reject(new Error('old file read failed'));await pending;assert.equal(h.output.length,0);
 const next=deferred();h.state.adapter={status:{state:'running'},pause(){this.status.state='paused';},captureState:()=>next.promise};const capture=h.click('c64StateSave');h.state.epoch++;next.reject(new Error('old capture failed'));await capture;assert.equal(h.output.length,0);
});
