'use strict';
// Actual room/source application flow with deterministic DOM doubles.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,until}=require('./test_room_ui.cjs');
const original=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
async function ready(options){const e=environment(options);respond(e.requests[0],original);await flush();e.e.foundryToggle.click();e.e.worldMode.value='world';e.e.worldMode.fire('change');return e;}
const cells=e=>e.e.worldGrid.children.flatMap(row=>row.children);
async function prepare(e){e.e.foundryPrepare.click();await until(()=>!e.value('spriteFoundry.snapshot().pending'));assert.equal(e.e.foundryReview.hidden,false);}
test('world mode creates original full source without a template fetch, runtime, storage or Kiro call',async()=>{
 const e=await ready(),requests=e.requests.length;await prepare(e);
 assert.match(e.e.foundrySource.value,/WORLD FOUNDRY/);assert.match(e.e.foundrySource.value,/TryMove:/);assert.match(e.e.foundryReviewNote.textContent,/wall collision/);
 assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);assert.equal(e.e.source.value,original);
 e.setConfirm(false);e.e.foundryOpen.click();await flush();assert.equal(e.e.source.value,original);assert.match(e.e.foundryStatus.textContent,/cancelled/);
 e.setConfirm(true);e.e.foundryOpen.click();await flush();assert.equal(e.e.source.value,e.e.foundrySource.value);assert.equal(e.builds.length,0);
});
test('map, sprite, mode and target changes invalidate prepared world source',async()=>{
 for(const change of [e=>cells(e)[34].fire('keydown',{key:'2'}),e=>e.e.foundryFlip.click(),e=>{e.e.worldMode.value='sprite';e.e.worldMode.fire('change');},e=>{e.e.foundryTarget.value='nes';e.e.foundryTarget.fire('change');}]){
  const e=await ready();await prepare(e);change(e);assert.equal(e.e.foundryReview.hidden,true);assert.equal(e.value('spriteFoundry.snapshot().prepared'),null);assert.equal(e.e.source.value,original);
 }
});
test('world transition cancels older template generation and invalid worlds cannot prepare',async()=>{
 const e=environment();respond(e.requests[0],original);await flush();e.e.foundryToggle.click();e.e.foundryPrepare.click();const request=e.requests.at(-1);
 e.e.worldMode.value='world';e.e.worldMode.fire('change');respond(request,original);await flush();assert.equal(e.e.foundryReview.hidden,true);
 cells(e)[174].fire('keydown',{key:'0'});e.e.foundryPrepare.click();await flush();assert.equal(e.e.foundryReview.hidden,true);assert.match(e.e.foundryStatus.textContent,/exactly one exit/);assert.equal(e.e.source.value,original);
});
test('every registered world target offers native controls and applies its original source to the correct machine',async()=>{
 const first=await ready();
 const targets=JSON.parse(first.value('JSON.stringify(WORLD_TARGETS)'));
 assert.deepEqual([...targets].sort(),['atari','atari2600','c64','dos','gameboy','nes','spectrum'].sort());
 for(const target of targets){
  const e=await ready({nesReady:true,c64Ready:true});
  e.e.foundryTarget.value=target;e.e.foundryTarget.fire('change');
  const requests=e.requests.length;e.e.foundryChoose.click();await flush();
  if(e.requests.length>requests){respond(e.requests.at(-1),'target test sample');await flush();}
  assert.equal(e.value('controller.current'),target,'choose '+target);
  await prepare(e);assert.match(e.e.foundrySource.value,/WORLD FOUNDRY/);
  assert.ok(e.e.foundryReviewNote.textContent.length>0);
  const source=e.e.foundrySource.value;e.setConfirm(true);e.e.foundryOpen.click();await flush();
  assert.equal(e.e.source.value,source,target+' source');
  assert.equal(e.value('controller.current'),target,target+' machine');
 }
});
