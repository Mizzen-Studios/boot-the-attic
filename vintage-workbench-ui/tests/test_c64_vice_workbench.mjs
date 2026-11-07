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
test('VICE requires explicit firmware, supports region selection and keeps source startup automatic',async()=>{
 const h=harness();h.ui.render();assert.equal(h.ui.engine,'chips');assert.equal(h.ui.settings().region,'pal');
 h.$('c64Engine').value='vice';h.$('c64Engine').listeners.change({target:h.$('c64Engine')});
 assert.throws(()=>h.ui.settings(),/VICE requires local/);assert.match(h.$('c64FirmwareStatus').textContent,/before booting/);
 assert.equal(h.$('programFile').accept,'.prg,.d64,.g64,.t64,.tap,.crt');
 for(const [id,n] of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096],['c64DriveRom',16384]])h.$(id).files=[file('local.rom',new Uint8Array(n))];
 await h.click('c64ApplyFirmware');h.$('c64Region').value='ntsc';h.$('c64Region').listeners.change({target:h.$('c64Region')});
 h.$('c64Launch').value='sys';h.$('c64Entry').value='49152';
 assert.equal(h.ui.settings(false).launch,'auto');assert.equal(h.ui.settings().region,'ntsc');assert.equal(h.ui.settings().firmware.drive1541.length,16384);
 assert.equal(h.ui.validateMedia(new Uint8Array(174848),'Local disk.d64').kind,'disk');
 h.$('c64Engine').value='chips';h.$('c64Engine').listeners.change({target:h.$('c64Engine')});assert.equal(h.ui.settings().region,'pal');assert.equal(h.ui.settings().firmware.drive1541,undefined);
 assert.throws(()=>h.ui.validateMedia(new Uint8Array(174848),'Local disk.d64'),/PRG files only/);
});
test('VICE cannot capture or restore legacy SLc64 states, even through direct event dispatch',async()=>{
 const h=harness();h.$('c64Engine').value='vice';h.$('c64Engine').listeners.change({target:h.$('c64Engine')});
 let captures=0;h.state.adapter={status:{state:'running'},captureState(){captures++;}};h.ui.render();
 assert.equal(h.$('c64StateSave').disabled,true);assert.equal(h.$('c64StateFile').disabled,true);assert.equal(h.$('c64Engine').disabled,true);
 await h.click('c64StateSave');assert.equal(captures,0);assert.equal(h.downloads.length,0);assert.match(h.output.at(-1),/not supported/);
 await h.change('c64StateFile',file('old.slc64',await sampleState()));assert.equal(h.restores.length,0);assert.match(h.output.at(-1),/requires matching local firmware/);
});
test('VICE rejects wrong drive ROM length and clears firmware without fallback',async()=>{
 const h=harness();h.$('c64Engine').value='vice';h.$('c64Engine').listeners.change({target:h.$('c64Engine')});
 for(const [id,n] of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096],['c64DriveRom',8192]])h.$(id).files=[file('local.rom',new Uint8Array(n))];
 await h.click('c64ApplyFirmware');assert.match(h.output.at(-1),/16384/);assert.throws(()=>h.ui.settings(),/requires local/);
 h.$('c64DriveRom').files=[];await h.click('c64ApplyFirmware');assert.equal(h.ui.settings().firmware.drive1541,undefined);
 h.click('c64ClearFirmware');assert.throws(()=>h.ui.settings(),/requires local/);assert.match(h.output.at(-1),/Select local ROMs/);
});

const selectVice=h=>{h.$('c64Engine').value='vice';h.$('c64Engine').listeners.change({target:h.$('c64Engine')});};
const applyFirmware=async h=>{for(const [id,n] of [['c64BasicRom',8192],['c64KernalRom',8192],['c64CharRom',4096],['c64DriveRom',16384]])h.$(id).files=[file('local.rom',new Uint8Array(n))];await h.click('c64ApplyFirmware');};
test('writable D64 copy is explicit and capability gated even with forged checkbox state',async()=>{
 const h=harness();selectVice(h);await applyFirmware(h);h.$('c64DiskWritable').checked=true;
 h.state.nativeFilename='local.d64';assert.equal(h.ui.settings(true).diskWritable,false);h.state.viceDiskWritableSupported=true;
 assert.equal(h.ui.settings(true).diskWritable,true);assert.equal(h.ui.settings(false).diskWritable,false);
 h.state.nativeFilename='program.prg';assert.equal(h.ui.settings(true).diskWritable,false);h.state.nativeFilename='local.d64';
 h.$('c64DiskWritable').checked=false;assert.equal(h.ui.settings(true).diskWritable,false);
});
test('D64 capture pauses, rejects stale completion, preserves original and keeps discard warning after download',async()=>{
 const h=harness();selectVice(h);const original=new Uint8Array(174848),bytes=original.slice();bytes[20]=7;
 const adapter={status:{state:'running',disk:{name:'disk.d64',writable:true}},pause(){this.status.state='paused';},captureDisk:async()=>({bytes,name:'disk.d64',writable:true})};h.state.adapter=adapter;
 await h.click('c64DiskDownload');assert.equal(adapter.status.state,'paused');assert.equal(h.downloads[0][1],'disk-current.d64');assert.equal(original[20],0);assert.match(h.output.at(-1),/download started/);assert.equal(h.ui.mayHaveWrites,true);
 h.setConfirmation(false);assert.equal(h.ui.confirmDiscard('stopping'),false);h.setConfirmation(true);assert.equal(h.ui.confirmDiscard('stopping'),true);
 const gate=deferred();adapter.captureDisk=()=>gate.promise;const pending=h.click('c64DiskDownload');h.state.epoch++;gate.resolve({bytes,name:'late.d64'});await pending;assert.equal(h.downloads.length,1);
});
test('VICE state capture requires explicit runtime support and uses separate extension',async()=>{
 const h=harness();selectVice(h);h.state.adapter={status:{state:'running',stateSupported:true},pause(){this.status.state='paused';},captureState:async()=>new Uint8Array(200)};
 h.ui.render();assert.equal(h.$('c64StateSave').disabled,false);await h.click('c64StateSave');assert.equal(h.downloads[0][1],'C64-machine.slvice');
});
test('VICE restore rejects chips states and unsupported media capture',async()=>{
 const h=harness();selectVice(h);await applyFirmware(h);await h.change('c64StateFile',file('old.slc64',await sampleState()));assert.equal(h.restores.length,0);assert.match(h.output.at(-1),/slvice/);
 h.state.adapter={status:{state:'running',stateSupported:false},captureState(){throw Error('must not capture');}};await h.click('c64StateSave');assert.match(h.output.at(-1),/not supported/);
});
test('VICE serializes disk capture clicks and suppresses late errors from replaced runtime',async()=>{
 const h=harness();selectVice(h);const gate=deferred();let calls=0;
 h.state.adapter={status:{state:'running',disk:{name:'disk.d64',writable:true}},pause(){this.status.state='paused';},captureDisk(){calls++;return gate.promise;}};
 const pending=h.click('c64DiskDownload');await h.click('c64DiskDownload');assert.equal(calls,1);h.state.epoch++;gate.reject(Error('Old disk failed'));await pending;assert.equal(h.output.length,1);assert.equal(h.downloads.length,0);assert.equal(h.ui.busy,false);
});
