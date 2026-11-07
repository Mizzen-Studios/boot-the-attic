'use strict';
// Actual room/controller handlers with a surface-navigation spy; complete DOM,
// CSS and browser pointer/focus coverage lives in the companion browser test.
const test=require('node:test'),assert=require('node:assert/strict');
const {ready,flush}=require('./test_room_ui.cjs');
function surfaces(e,focused='laptop') {
 e.value(`roomSurfaces={focused:${JSON.stringify(focused)},fullWindow:false,backs:0,refresh(){},releaseControls(){},refitFrame(){},focus(which){this.focused=which;},back(){this.backs++;this.focused=null;this.fullWindow=false;},disableScene(){}}`);
}
for(const failureMode of ['initial','gpu']) {
 test(`${failureMode} failure: repeated machine and loaded-project changes preserve the current fallback surface`,async()=>{
  const e=await ready(false,failureMode==='initial'?{sceneFailure:'WebGL test failure'}:{});if(failureMode==='gpu')e.failScene(Error('WebGL context lost'));
  surfaces(e);e.value('roomSurfaces.fullWindow=true');
  for(const id of ['dos','gameboy','dos','gameboy']){e.machine(id).click();assert.equal(e.value('controller.current'),id);assert.equal(e.value('roomSurfaces.focused'),'laptop');assert.equal(e.value('roomSurfaces.fullWindow'),true);}
  e.value('controller.load({...controller.project,name:"Loaded project"})');
  assert.equal(e.value('roomSurfaces.focused'),'laptop');assert.equal(e.value('roomSurfaces.backs'),0);
  e.value('roomSurfaces.focused="machine";roomSurfaces.fullWindow=false');e.machine('dos').click();
  assert.equal(e.value('roomSurfaces.focused'),'machine');assert.equal(e.value('roomSurfaces.backs'),0);
 });
 test(`${failureMode} failure: source-switch Cancel, failed Save, Save and Discard do not hide fallback`,async()=>{
  const e=await ready(false,failureMode==='initial'?{sceneFailure:'WebGL test failure'}:{});if(failureMode==='gpu')e.failScene(Error('WebGL context lost'));
  surfaces(e);e.e.source.value='kept source edits';e.e.source.fire('input');e.machine('dos').click();assert.equal(e.e.switchDialog.open,true);
  e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,'kept source edits');assert.equal(e.value('roomSurfaces.focused'),'laptop');
  e.machine('dos').click();e.setStorageError(true);e.e.saveSwitch.click();await flush();assert.equal(e.e.switchDialog.open,true);assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.value('roomSurfaces.focused'),'laptop');
  e.setStorageError(false);e.e.saveSwitch.click();await flush();assert.equal(e.value('controller.current'),'dos');assert.equal(e.e.switchDialog.open,false);assert.equal(e.value('roomSurfaces.focused'),'laptop');
  e.e.source.value='discard these DOS edits';e.e.source.fire('input');e.machine('gameboy').click();e.e.discardSwitch.click();await flush();
  assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,'kept source edits');assert.equal(e.value('roomSurfaces.backs'),0);
 });
}
test('working 3D retains camera/room reset on machine and project changes',async()=>{
 const e=await ready(false);surfaces(e);e.machine('dos').click();assert.equal(e.value('roomSurfaces.backs'),1);assert.equal(e.value('roomSurfaces.focused'),null);
 e.value('roomSurfaces.focus("laptop");controller.load({...controller.project,name:"Loaded 3D project"})');assert.equal(e.value('roomSurfaces.backs'),2);
});
