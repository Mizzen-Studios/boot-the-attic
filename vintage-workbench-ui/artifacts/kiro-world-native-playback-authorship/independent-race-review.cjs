'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),{readFile}=require('node:fs/promises');
const root=path.resolve(__dirname,'../repository/vintage-workbench-ui');
const {environment,respond,flush,edit}=require(root+'/tests/test_room_ui.cjs');
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
let fixture;
async function ready(){
 const {prepareWorldNativeCartridge}=await import(root+'/src/world-native-playback.mjs');
 if(!fixture){const {proveWorldRoute}=await import(root+'/src/world-native-proof.mjs'),{compileInWorker}=await import(root+'/src/compilers/cc65-core.mjs');const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await readFile(root+'/src/vendor/cc65/'+k+'.wasm')])));const tiles=Array(192).fill(0);tiles[0]=3;tiles[2]=2;fixture=await proveWorldRoute({world:{tiles,start:1},pixels:Array(64).fill(2),route:['right','left','left']},{compile:s=>compileInWorker(s,{wasmBinary})});}
 const e=environment({nesReady:true,worldPlaybackPrepare:prepareWorldNativeCartridge});respond(e.requests[0],'initial GB');await flush();e.machine('nes').click();respond(e.requests.at(-1),'keep NES');await flush();e.ctx.candidate=structuredClone(fixture);return e;
}
async function until(fn){for(let i=0;i<100&&!fn();i++)await new Promise(r=>setTimeout(r,2));assert.equal(Boolean(fn()),true);}
test('accepted replacement stops exactly old runtime and preserves exact new identity',async()=>{const e=await ready();await e.value('playVerifiedWorldCartridge(candidate)');const old=e.instances[0];const result=await e.value('playVerifiedWorldCartridge(candidate)');assert.equal(result.status,'started');assert.equal(old.stops,1);assert.equal(e.instances.length,2);assert.deepEqual(e.instances[1].args.program,e.ctx.candidate.program);});
for(const [label,mutate] of [
 ['abort',e=>e.ctx.abort.abort()],
 ['source edit',e=>edit(e,'newer unsaved text')],
 ['new navigation intent',e=>e.value('++importIntent')],
 ['new runtime epoch',e=>e.value('++runtimeEpoch')]
])test('pending old-runtime stop rejects '+label,async()=>{const e=await ready();await e.value('playVerifiedWorldCartridge(candidate)');const old=e.value('nativePrograms.get("nes")'),g=gate();e.ctx.g=g.promise;e.ctx.abort=new AbortController();e.value('adapter.stop=async()=>{await g}');const promise=e.value('playVerifiedWorldCartridge(candidate,{signal:abort.signal})');await until(()=>e.value('stopping'));mutate(e);g.resolve();assert.equal((await promise).status,'cancelled');assert.equal(e.value('nativePrograms.get("nes")'),old);assert.equal(e.instances.length,1);assert.equal(e.value('worldPlayPending'),false);});
test('new selected cartridge survives a cancelled obsolete launch',async()=>{const e=await ready(),g=gate();e.ctx.g=g.promise;e.ctx.abort=new AbortController();e.value('adapters.nes=()=>({status:{state:"idle"},start:async function(){await g;this.status.state="running"},stop:async function(){this.status.state="idle"},releaseKeys(){}})');const promise=e.value('playVerifiedWorldCartridge(candidate,{signal:abort.signal})');await until(()=>e.value('starting'));e.value('nativePrograms.set("nes",{program:new Uint8Array([9]),filename:"newer.nes"});++importIntent');g.resolve();assert.equal((await promise).status,'cancelled');assert.equal(e.value('nativePrograms.get("nes").filename'),'newer.nes');assert.notEqual(e.value('adapter?.status.state'),'running');});
test('late original startup cannot stop a newer runtime',async()=>{const e=await ready(),g=gate();e.ctx.g=g.promise;e.value('adapters.nes=()=>({status:{state:"idle"},start:async function(){await g;this.status.state="running"},stop:async function(){this.status.state="idle"},releaseKeys(){}})');const promise=e.value('playVerifiedWorldCartridge(candidate)');await until(()=>e.value('starting'));e.value('++runtimeEpoch; starting=false; ++importIntent; adapter={status:{state:"running"},releaseKeys(){},stops:0,stop:async function(){this.stops++;this.status.state="idle"}};nativePrograms.set("nes",{program:new Uint8Array([8]),filename:"newer.nes"})');const newer=e.value('adapter');g.resolve();assert.equal((await promise).status,'cancelled');assert.equal(newer.status.state,'running');assert.equal(newer.stops,0);assert.equal(e.value('nativePrograms.get("nes").filename'),'newer.nes');});
