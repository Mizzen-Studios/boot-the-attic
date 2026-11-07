'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {environment,respond,flush,until}=require('./test_room_ui.cjs');
async function room(){
  const e=environment();respond(e.requests[0],'db 1');await flush();
  e.e.startBtn.click();e.builds[0].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});
  await until(()=>!e.value('starting'));return e;
}
test('frame counters do not rebuild controls; state, sound and disk changes still refresh',async()=>{
  const e=await room(),a=e.instances[0];let refreshes=0;
  const replace=e.e.liveNote.replaceChildren.bind(e.e.liveNote);
  e.e.liveNote.replaceChildren=(...nodes)=>{refreshes++;replace(...nodes);};
  for(let frame=1;frame<=120;frame++){a.status.frames=frame;a.emitStatus();}
  assert.equal(refreshes,0,'two seconds of frames must not refresh the entire workspace');
  a.status.state='paused';a.emitStatus();assert.equal(refreshes,1);assert.equal(e.e.pauseBtn.textContent,'Resume');
  a.status.muted=false;a.emitStatus();assert.equal(refreshes,2);
  a.status.disk={writable:true,name:'test.d64'};a.emitStatus();assert.equal(refreshes,3);
  a.status.disk.writable=false;a.emitStatus();assert.equal(refreshes,4);
  a.status.state='error';a.status.error='Runtime stopped';a.emitStatus();
  assert.equal(e.e.status.textContent,'Runtime stopped');assert.equal(e.e.focusBtn.disabled,true);
});
test('same-size frames preserve canvas backing dimensions and mode changes resize once',async()=>{
  const e=await room(),a=e.instances[0],screen=e.e.flatScreen;
  let width=screen.width,height=screen.height,widthWrites=0,heightWrites=0;
  Object.defineProperty(screen,'width',{get:()=>width,set:value=>{width=value;widthWrites++;}});
  Object.defineProperty(screen,'height',{get:()=>height,set:value=>{height=value;heightWrites++;}});
  const frame={width:160,height:144};for(let i=0;i<120;i++)a.frame(frame);
  assert.equal(widthWrites,0);assert.equal(heightWrites,0);assert.equal(e.draws.length,120);
  a.frame({width:320,height:240});assert.equal(widthWrites,1);assert.equal(heightWrites,1);assert.equal(screen.style.aspectRatio,'320 / 240');
  a.frame({width:320,height:240});assert.equal(widthWrites,1);assert.equal(heightWrites,1);
});
test('old runtime status and frames cannot change the current screen after stopping',async()=>{
  const e=await room(),a=e.instances[0];e.e.stopBtn.click();await flush();
  const before=e.e.status.textContent,draws=e.draws.length;a.status.state='error';a.status.error='stale failure';a.emitStatus();a.frame({width:320,height:240});
  assert.equal(e.e.status.textContent,before);assert.equal(e.draws.length,draws);
});
