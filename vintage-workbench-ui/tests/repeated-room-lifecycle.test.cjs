'use strict';
// Actual room/controller handlers with deterministic compiler, adapter and DOM
// doubles. Counts establish orchestration ownership, not native memory usage.
const test=require('node:test');
const assert=require('node:assert/strict');
const {ready,respond,flush,start,until}=require('./test_room_ui.cjs');
const machines=['gameboy','dos','nes','c64','atari2600','spectrum','atari'];
async function select(e,id){
 const requests=e.requests.length;e.machine(id).click();
 for(const request of e.requests.slice(requests))respond(request,'source for '+id);
 await until(()=>e.value('controller.current')===id&&!e.value('stopping'));
 await flush();assert.equal(e.e.switchDialog.open,false,'clean source switches without discard');
}
function instrument(e){
 const live=new Set(),records=[];let peak=0;
 for(const id of machines){const factory=e.ctx.adapters[id];e.ctx.adapters[id]=callbacks=>{
  const runtime=factory(callbacks),stop=runtime.stop,record={id,runtime,callbacks,disposals:0};
  records.push(record);live.add(runtime);peak=Math.max(peak,live.size);
  runtime.dispose=async function(){assert.equal(this,runtime);record.disposals++;await stop.call(this);live.delete(this);};
  return runtime;
 };}
 return {live,records,get peak(){return peak;}};
}
function rejectStale(e,record){
 const frames=e.frames.length,draws=e.draws.length,status=e.e.status.textContent,output=e.e.runtimeOutput.textContent;
 record.callbacks.onFrame({width:160,height:144});
 record.callbacks.onStatus({state:'error',error:'stale runtime',frames:999});
 record.callbacks.onOutput('stale output');
 assert.equal(e.frames.length,frames);assert.equal(e.draws.length,draws);
 assert.equal(e.e.status.textContent,status);assert.equal(e.e.runtimeOutput.textContent,output);
}
test('two seven-machine build/stop/rebuild/switch passes retain one owner and ignore stale callbacks',{timeout:10000},async()=>{
 const e=await ready(false,{nesReady:true,c64Ready:true}),owned=instrument(e),sources=new Map();
 for(let pass=0;pass<2;pass++)for(const id of machines){
  await select(e,id);const source=e.e.source.value;
  if(sources.has(id))assert.equal(source,sources.get(id));else sources.set(id,source);
  assert.equal(e.value('controller.dirty'),false);
  for(let build=0;build<2;build++){
   const runtime=await start(e);assert.equal(owned.live.size,1);assert.equal(e.value('adapter'),runtime);
   if(owned.records.length>1)rejectStale(e,owned.records.at(-2));
   e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowLeft'});
   assert.equal(e.value('keyboard'),true);
   if(build===0){e.e.stopBtn.click();await until(()=>!e.value('stopping')&&e.value('adapter')===null);}
   else {const next=machines[(machines.indexOf(id)+1)%machines.length];await select(e,next);}
   assert.ok(runtime.keys.some(([code,down])=>code==='ArrowLeft'&&!down),'terminal navigation releases held input');
   assert.equal(owned.live.size,0);assert.equal(owned.records.at(-1).disposals,1);assert.equal(e.value('keyboard'),false);
   rejectStale(e,owned.records.at(-1));
   if(build===0){assert.equal(e.e.source.value,source);assert.equal(e.e.startBtn.disabled,false);}
  }
 }
 assert.equal(owned.records.length,28);assert.equal(owned.peak,1);assert.equal(owned.live.size,0);
 assert.ok(owned.records.every(record=>record.disposals===1));
 for(const [id,source] of sources){await select(e,id);assert.equal(e.e.source.value,source);}
 assert.equal(e.value('adapter'),null);assert.equal(e.value('starting'),false);assert.equal(e.value('stopping'),false);
});

test('six superseded compile completions cannot allocate or replace the newest running session',{timeout:10000},async()=>{
 const e=await ready(false,{nesReady:true,c64Ready:true}),owned=instrument(e);
 for(let cycle=0;cycle<6;cycle++){
  await select(e,'gameboy');const count=e.builds.length;
  // Call the same production operation as Build so its completion is observable;
  // cancellation and subsequent build still use the real UI handlers.
  const pending=e.value('startSession()');await until(()=>e.builds.length===count+1);
  const obsolete=e.builds.at(-1);
  if(cycle%2===0){e.e.stopBtn.click();await until(()=>!e.value('starting'));}
  await select(e,'dos');assert.equal(obsolete.options.signal.aborted,true);
  const current=await start(e),allocated=owned.records.length;
  obsolete.resolve({program:new Uint8Array([7,8,9]),diagnostics:[]});await pending;
  assert.equal(owned.records.length,allocated);assert.equal(owned.live.size,1);
  assert.equal(e.value('adapter'),current);assert.equal(current.status.state,'running');
  assert.equal(e.value('controller.current'),'dos');assert.equal(current.stops,0);
  e.e.stopBtn.click();await until(()=>!e.value('stopping')&&e.value('adapter')===null);
  assert.equal(owned.live.size,0);
 }
 assert.equal(owned.records.length,6);assert.equal(owned.peak,1);
 assert.ok(owned.records.every(record=>record.disposals===1));
});
