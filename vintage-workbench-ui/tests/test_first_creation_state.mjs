import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFirstCreationState, startXToken } from '../src/first-creation-state.mjs';
const sample = await readFile(new URL('../src/examples/ghost-garden.asm', import.meta.url), 'utf8');
const token = startXToken(sample), variant = sample.slice(0, token.start) + '96' + sample.slice(token.end);
const build = (source, hash = source === sample ? 'original-hash' : 'edited-hash') => ({source, binarySha256:hash, sourceSha256:hash+'-source',kind:'compiled',program:new Uint8Array(32768)});
const first = build(sample), edited = build(variant), native = {...edited,kind:'imported',source:null};
function setup() {
 const model = createFirstCreationState(); model.observe('sample',{machineId:'gameboy',source:sample}); model.start();
 return model;
}
const event=(model,type,build,epoch=1)=>model.observe(type,{machineId:'gameboy',build,epoch});
const run=(model,build,epoch=1)=>{event(model,'started',build,epoch);event(model,'frame',build,epoch);};
const snapshot=(model,source=sample,build=first)=>model.snapshot({machineId:'gameboy',source,build});
test('exact START_X number selection handles tabs, comments and rejects duplicate/expression constants',()=>{
 assert.equal(sample.slice(token.start,token.end),'80');assert.equal(token.value,80);
 assert.equal(startXToken('DEF START_X\tEQU\t80 ; hi').value,80);
 assert.equal(startXToken('DEF START_X EQU 80+1'),null);
 assert.equal(startXToken('DEF START_X EQU 80\nDEF START_X EQU 96'),null);
});
test('opt-in, successful start and same-run first frame are all required',()=>{
 const model=createFirstCreationState();model.observe('sample',{machineId:'gameboy',source:sample});run(model,first);
 model.start();assert.equal(snapshot(model).step,1);
 event(model,'started',first,2);assert.equal(snapshot(model).step,1);
 event(model,'frame',first,3);assert.equal(snapshot(model).step,1);
 event(model,'frame',first,2);assert.equal(snapshot(model).step,2);
});
test('only the real sample with START_X changed to 96 and changed bytes advances',()=>{
 const model=setup();run(model,first);assert.equal(snapshot(model,variant).step,3);
 run(model,build(variant,first.binarySha256),2);assert.equal(snapshot(model,variant).step,3);
 run(model,build(variant+'\n'),3);assert.equal(snapshot(model,variant).step,3);
 run(model,edited,4);assert.equal(snapshot(model,variant,edited).step,4);
 assert.equal(snapshot(model,variant+'\n',edited).step,2);
 assert.equal(snapshot(model,variant,native).step,3);
});
test('export cannot claim a disk write; matching reimport and fresh native run are required',()=>{
 const model=setup();run(model,first);run(model,edited,2);
 event(model,'export',edited);assert.equal(snapshot(model,variant,edited).step,4);
 event(model,'inspect',edited);assert.equal(snapshot(model,variant,edited).step,5);
 event(model,'export',edited);assert.equal(snapshot(model,variant,edited).step,6);
 event(model,'import',{...native,binarySha256:'different'});assert.equal(snapshot(model,variant,native).step,6);
 event(model,'import',native);assert.equal(snapshot(model,variant,native).step,7);
 run(model,edited,3);assert.equal(snapshot(model,variant,edited).step,7);
 event(model,'started',native,4);assert.equal(snapshot(model,variant,native).step,7);
 event(model,'frame',native,4);assert.equal(snapshot(model,variant,native).step,8);
 model.reset();assert.equal(snapshot(model,variant,native).step,0);
});
test('other machines and wrong source cannot supply lesson evidence',()=>{
 const model=setup();for(const type of ['started','frame'])model.observe(type,{machineId:'nes',build:first,epoch:1});
 assert.equal(snapshot(model).step,1);run(model,{...first,source:'unrelated'});assert.equal(snapshot(model).step,1);
 assert.equal(model.snapshot({machineId:'dos',source:sample,build:first}).wrongMachine,true);
});
