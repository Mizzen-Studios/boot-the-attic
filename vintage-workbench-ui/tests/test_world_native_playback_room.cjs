'use strict';
// Actual room/controller bridge with fake DOM/runtime transport. Proof bytes come
// from real ca65/ld65 and JSNES; this suite is not a browser/live-core rendering test.
const test=require('node:test'),assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {environment,respond,flush,edit}=require('./test_room_ui.cjs');
let fixturePromise;
function realProof(){return fixturePromise??=(async()=>{
 const {proveWorldRoute}=await import('../src/world-native-proof.mjs');
 const {compileInWorker}=await import('../src/compilers/cc65-core.mjs');
 const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await readFile(require('node:path').join(__dirname,'../src/vendor/cc65',k+'.wasm'))])));
 const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;
 return proveWorldRoute({world:{tiles,start:17},pixels:Array.from({length:64},(_,i)=>i%4),route:['left','right','down','right','right','up','left']},{compile:source=>compileInWorker(source,{wasmBinary})});
})();}
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function ready({prepare,machine='nes'}={}){
 const {prepareWorldNativeCartridge}=await import('../src/world-native-playback.mjs');
 const e=environment({nesReady:true,worldPlaybackPrepare:prepare||prepareWorldNativeCartridge});respond(e.requests[0],'initial GB source');await flush();
 if(machine==='nes'){e.machine('nes').click();respond(e.requests.at(-1),'keep NES source');await flush();}
 e.ctx.candidate=structuredClone(await realProof());return e;
}
test('exact verified bytes start existing NES transport, preserve unsaved source/art/storage, expose live identity',{timeout:30000},async()=>{
 const e=await ready();edit(e,'unsaved NES editor');e.e.foundryToggle.click();const art=JSON.stringify(e.value('spriteFoundry.snapshot().pixels')),source=e.e.source.value;
 const outcome=await e.value('playVerifiedWorldCartridge(candidate)');assert.equal(outcome.status,'started');assert.equal(e.instances.length,1);assert.equal(e.builds.length,0);
 assert.deepEqual(e.instances[0].args.program,e.ctx.candidate.program);assert.notEqual(e.instances[0].args.program,e.ctx.candidate.program);
 assert.equal(e.e.source.value,source);assert.equal(e.value('controller.dirty'),true);assert.equal(JSON.stringify(e.value('spriteFoundry.snapshot().pixels')),art);assert.equal(e.storage.size,0);
 const d=JSON.parse(e.e.diagnostics.textContent);assert.equal(d.machineId,'nes');assert.equal(d.worldProof.binarySha256,e.ctx.candidate.binarySha256);assert.equal(d.worldProof.routeAttempts,7);assert.match(d.note,/reset.*does not replay/);assert.match(e.e.status.textContent,/Verified NES cartridge.*Editor source is unchanged.*reset/);
 assert.equal(e.value('lastBuild.source'),null);assert.equal(e.value('nativePrograms.get("nes").filename'),'world-route-verified.nes');
});
test('wrong target never switches, while normal Choose NES preserves unsaved Save/Discard/Cancel flow',async()=>{
 const e=await ready({machine:'gameboy'});edit(e,'unsaved GB work');await assert.rejects(e.value('playVerifiedWorldCartridge(candidate)'),/Choose NES/);assert.equal(e.instances.length,0);
 e.value('requestMachine("nes",{keepEditor:true})');assert.equal(e.e.switchDialog.open,true);e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,'unsaved GB work');assert.equal(e.instances.length,0);
 e.value('requestMachine("nes",{keepEditor:true})');e.e.saveSwitch.click();await flush();assert.equal(e.value('controller.current'),'nes');assert.equal(e.authority('second-life.project-disks.v1')[0].source,'unsaved GB work');assert.equal(e.instances.length,0);
});
test('replacement is explicit and denial leaves old imported bytes and live runtime untouched',async()=>{
 const e=await ready();await e.value('playVerifiedWorldCartridge(candidate)');const a=e.instances[0],old=e.value('nativePrograms.get("nes")'),build=e.value('lastBuild');let message='';e.setConfirmHandler(text=>{message=text;return false;});
 const out=await e.value('playVerifiedWorldCartridge(candidate)');assert.equal(out.status,'cancelled');assert.match(message,/verified NES cartridge.*replaces.*stops.*Editor source.*reset/);assert.equal(e.instances.length,1);assert.equal(a.stops,0);assert.equal(a.status.state,'running');assert.equal(e.value('nativePrograms.get("nes")'),old);assert.equal(e.value('lastBuild'),build);
});
test('proof invalidation, source edit, navigation, new runtime and signal abort during validation prevent all effects',async()=>{
 for(const change of [e=>{e.ctx.current=false;},e=>edit(e,'new editor'),e=>e.value('++importIntent'),e=>e.value('++runtimeEpoch'),e=>e.ctx.abort.abort()]){
  const g=gate(),prepared=gate(),{prepareWorldNativeCartridge}=await import('../src/world-native-playback.mjs');const e=await ready({prepare:async(...args)=>{const result=await prepareWorldNativeCartridge(...args);prepared.resolve();await g.promise;return result;}});e.ctx.current=true;e.ctx.abort=new AbortController();
  const pending=e.value('playVerifiedWorldCartridge(candidate,{signal:abort.signal,isCurrent:()=>current})');await prepared.promise;change(e);g.resolve();assert.equal((await pending).status,'cancelled');assert.equal(e.instances.length,0);assert.equal(e.value('nativePrograms.has("nes")'),false);
 }
});
test('single-flight lock rejects repeated play; malformed proof cannot stop or overwrite existing run',async()=>{
 const g=gate(),{prepareWorldNativeCartridge}=await import('../src/world-native-playback.mjs');let delayed=false;
 const e=await ready({prepare:async(...args)=>{const r=await prepareWorldNativeCartridge(...args);if(delayed)await g.promise;return r;}});await e.value('playVerifiedWorldCartridge(candidate)');const a=e.instances[0];delayed=true;
 const pending=e.value('playVerifiedWorldCartridge(candidate)');assert.equal((await e.value('playVerifiedWorldCartridge(candidate)')).status,'cancelled');e.ctx.candidate.program[100]^=1;
 // Original pending request already captured its proof before the mutation.
 e.setConfirm(false);g.resolve();await pending;await assert.rejects(e.value('playVerifiedWorldCartridge(candidate)'),/mismatch/);assert.equal(a.stops,0);assert.equal(e.instances.length,1);
});
test('failed runtime start restores selected native and export identity without claiming success',async()=>{
 const e=await ready();await e.value('playVerifiedWorldCartridge(candidate)');const old=e.value('nativePrograms.get("nes")'),build=e.value('lastBuild');
 e.value('adapters.nes=()=>({status:{state:"idle"},start:async()=>{throw Error("native start fault");},stop:async()=>{},releaseKeys(){}})');
 await assert.rejects(e.value('playVerifiedWorldCartridge(candidate)'),/native start fault/);assert.equal(e.value('nativePrograms.get("nes")'),old);assert.equal(e.value('lastBuild'),build);assert.match(e.e.status.textContent,/native start fault/);assert.equal(e.e.source.value,'keep NES source');
});
test('abort during asynchronous native startup prevents successful late launch and restores selection',async()=>{
 const e=await ready(),g=gate();e.ctx.startGate=g.promise;e.ctx.abort=new AbortController();e.value('adapters.nes=()=>({status:{state:"idle"},start:async function(){await startGate;this.status.state="running";},stop:async function(){this.status.state="idle";},releaseKeys(){}})');
 const pending=e.value('playVerifiedWorldCartridge(candidate,{signal:abort.signal})');for(let i=0;i<30&&!e.value('starting');i++)await new Promise(r=>setTimeout(r,5));assert.equal(e.value('starting'),true);e.ctx.abort.abort();g.resolve();const out=await pending;assert.equal(out.status,'cancelled');assert.equal(e.value('nativePrograms.has("nes")'),false);assert.notEqual(e.value('adapter?.status.state'),'running');assert.equal(e.e.source.value,'keep NES source');assert.match(e.e.status.textContent,/Verified NES playback cancelled/);assert.doesNotMatch(e.e.status.textContent,/Loading/);
});
