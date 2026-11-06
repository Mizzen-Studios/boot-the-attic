// Fabricated response fixture, real RGBDS + binjgb WASM. Never contacts Kiro.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createProject} from '../src/project-state.js';
import {prepareKiroRequest,parseKiroProposal,approvedProposalSource} from '../src/kiro-proposals.mjs';
import {compileInWorker} from '../src/compilers/rgbds-core.mjs';
import {createBrowserGameBoyAdapter} from '../src/emulators/browser-gameboy.js';
const vendor=new URL('../src/vendor/',import.meta.url),wasmBinary={};
for(const [name,file] of Object.entries({rgbasm:'rgbasm-DJFpVymF.wasm',rgblink:'rgblink-w5-xozLA.wasm',rgbfix:'rgbfix-CIGuq3nM.wasm'}))wasmBinary[name]=await readFile(new URL('rgbds/'+file,vendor));
const wrapper=await readFile(new URL('binjgb/binjgb.js',vendor),'utf8');
const emulatorWasm=await readFile(new URL('binjgb/binjgb.wasm',vendor));
async function frame(program){
 const context=vm.createContext({console,WebAssembly,Uint8Array,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array,ArrayBuffer,TextDecoder,TextEncoder,setTimeout,clearTimeout,performance,URL});
 vm.runInContext(wrapper,context);let callback,pixels;
 const adapter=createBrowserGameBoyAdapter({runtimeFactory:options=>context.Binjgb({...options,wasmBinary:emulatorWasm}),requestFrame:cb=>{callback=cb;return 1;},cancelFrame:()=>{callback=null;},createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(92160)}),putImageData:image=>{pixels=image.data.slice();}})})});
 try{await adapter.start({program});for(let n=0;n<60;n++){assert.ok(callback);callback(n*1000/60);}assert.equal(adapter.status.state,'running');return pixels;}finally{await adapter.stop();}
}
test('reviewed fixture source → real WASM compiler → changed native framebuffer',async()=>{
 const original=await readFile(new URL('../src/examples/ghost-garden.asm',import.meta.url),'utf8');
 const project=createProject('gameboy',original);
 const request=prepareKiroRequest({project,revision:4,mode:'build',instruction:'Move the starting sprite right',includeSource:true});
 const edited=original.replace(/DEF START_X\s+EQU 80/,'DEF START_X           EQU 96');assert.notEqual(edited,original);
 const fixture=JSON.stringify({format:'second-life-source-v1',machineId:'gameboy',summary:'Test fixture, not a new Kiro response',source:edited});
 const proposal=parseKiroProposal(fixture,request);
 assert.equal(project.source,original);assert.throws(()=>approvedProposalSource(proposal,project,4,false));
 const accepted=approvedProposalSource(proposal,project,4,true);
 const first=await compileInWorker(original,{wasmBinary}),second=await compileInWorker(accepted,{wasmBinary});
 assert.notEqual(first.binarySha256,second.binarySha256);
 const a=await frame(first.program),b=await frame(second.program);let changed=0;
 for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])changed++;
 assert.ok(changed>0 && changed<=128,`Expected isolated sprite movement, saw ${changed} changed pixels`);
 console.log(`Verified fixture proposal through real RGBDS and binjgb: ${changed} changed pixels. No live Kiro or browser visual claim.`);
});

test('reviewed Atari 800 fixture compiles native XEX and changes actual ANTIC pixels offline',async()=>{
 const {compileAtari800InWorker}=await import('../src/compilers/atari800-compiler-core.mjs');
 const {createAtari800Machine}=await import('../src/emulators/atari800-machine.mjs');
 const {validateAtari800XEX}=await import('../src/emulators/atari800-format.mjs');
 const binary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await readFile(new URL('cc65/'+name+'.wasm',vendor))])));
 const original=await readFile(new URL('../src/examples/beacon-pond.asm',import.meta.url),'utf8');
 const project=createProject('atari',original),edited=original.replaceAll('lda #$2e','lda #$4e');assert.notEqual(edited,original);
 const request=prepareKiroRequest({project,revision:7,mode:'build',instruction:'Change the beacon colour',includeSource:true});
 const fixture=JSON.stringify({format:'second-life-source-v1',machineId:'atari',summary:'Assistant test fixture, not a Kiro response',source:edited});
 const proposal=parseKiroProposal(fixture,request);assert.throws(()=>approvedProposalSource(proposal,project,7,false));
 const accepted=approvedProposalSource(proposal,project,7,true);assert.equal(project.source,original);
 const prior=globalThis.fetch;globalThis.fetch=()=>{throw Error('No network permitted by this test');};
 let a,b,replay;
 try {
  const first=await compileAtari800InWorker(original,{wasmBinary:binary}),second=await compileAtari800InWorker(accepted,{wasmBinary:binary});
  validateAtari800XEX(second.program);assert.notEqual(first.binarySha256,second.binarySha256);
  a=await createAtari800Machine(first.program);b=await createAtari800Machine(second.program);a.frame(3);b.frame(3);
  const initial=a.frame(),changed=b.frame();assert.equal(changed.rgba.length,384*240*4);assert.notDeepEqual(initial.rgba,changed.rgba);
  const exported=new Uint8Array(await new Blob([second.program]).arrayBuffer());assert.deepEqual(exported,second.program);
  replay=await createAtari800Machine(exported);replay.frame(3);assert.deepEqual(replay.frame().rgba,changed.rgba);
  console.log('Reviewed Atari fixture: native XEX, actual Atari800 WASM 6502/ANTIC pixel change and identical byte/frame replay. No live Kiro or browser claim.');
 }finally {a?.dispose();b?.dispose();replay?.dispose();globalThis.fetch=prior;}
});
