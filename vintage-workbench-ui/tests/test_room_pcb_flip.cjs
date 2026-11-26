'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const solidTarget=require('./fixtures/room-solid-target.cjs');

test('physical board tab flips from either face without treating copper as a button',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const pairs=[
  ['gameboy','gameboy','dmg-cpu04-rear'],['nes','nes','nes-cpu07-solder'],
  ['nes','nes-sw-02-fitted','nes-sw-02'],['c64','c64','c64-replica-solder'],
  ['atari2600','atari2600','atari2600-rev16-solder'],
 ];
 for(const [w,h] of [[390,844],[1440,850]]){
  let state=null;
  const e=environment(w,h,{initialMachine:'gameboy',compact:w<h,onTeardown:v=>{state=v;}});
  const canvas=e.renderer.domElement.listeners,world=e.renderer.scene;
  try{
   for(const [id,front,back] of pairs){
    e.api.setMachine(id);e.api.setTeardown(true);e.api.selectTeardownView(front);e.step();
    assert.equal(state?.view,front);
    for(const dest of [back,front]){
     const tab=world.getObjectByName('board-flip-tab');
     assert.ok(tab?.visible,`${w} ${state.view}: flip tab is visible`);
     const point=solidTarget(THREE,world,e.renderer.camera,tab,w,h);
     assert.ok(point,`${w} ${state.view}: physical tab is inside frame and not occluded`);
     const event={clientX:point.x,clientY:point.y,button:0,buttons:1,pointerId:4,pointerType:'mouse',
      isPrimary:true,detail:1,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
     canvas.pointermove(event);assert.match(state.boardAction,/View /);
     canvas.pointerdown(event);canvas.pointerup({...event,buttons:0});canvas.click({...event,buttons:0});
     assert.equal(state?.view,dest,`${w} ${id}: physical tab switches to ${dest}`);
     assert.equal(state?.level,'board');e.step();
    }
    e.api.setTeardown(false);e.step();
    assert.equal(world.getObjectByName('board-flip-tab').visible,false,'no flip tab in the room');
   }
  }finally{e.api.dispose();}
 }
});
