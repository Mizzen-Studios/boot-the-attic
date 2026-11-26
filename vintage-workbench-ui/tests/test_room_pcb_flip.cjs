'use strict';
const test=require('node:test'),assert=require('node:assert/strict');

function boardButtons(){
 const buttons=['front','back'].map(side=>({
  state:null,listener:null,getAttribute:()=>side,
  setAttribute(name,value){assert.equal(name,'aria-pressed');this.state=value;},
  addEventListener(name,fn){assert.equal(name,'click');this.listener=fn;},
  removeEventListener(name,fn){assert.equal(this.listener,fn);this.listener=null;},
  click(){this.listener({currentTarget:this});},
 }));
 return {buttons,hidden:true,querySelectorAll:()=>buttons};
}

test('PCB sides switch both ways, preserve installed origin and hide without a pair',async()=>{
 const {environment}=await require('./fixtures/room-scene-harness.cjs')();
 const pairs=[
  ['gameboy','gameboy','dmg-cpu04-rear'],['gameboy','dmg-jack03-installed','dmg-jack03-rear'],
  ['nes','nes','nes-cpu07-solder'],['nes','nes-installed','nes-cpu07-solder'],
  ['nes','nes-sw-02-fitted','nes-sw-02'],['c64','c64','c64-replica-solder'],
  ['atari2600','atari2600','atari2600-rev16-solder'],
 ];
 for(const [w,h] of [[390,844],[1440,850]]){
  let state=null;
  const sideControls=boardButtons();
  const [frontButton,backButton]=sideControls.buttons;
  const e=environment(w,h,{sideControls,initialMachine:'gameboy',compact:w<h,onTeardown:v=>{state=v;}});
  try{
   for(const [id,front,back] of pairs){
    e.api.setMachine(id);e.api.setTeardown(true);
    assert.equal(sideControls.hidden,true,'no PCB-side control before focusing');
    e.api.selectTeardownView(front);e.step();
    assert.equal(state?.view,front);
    assert.equal(sideControls.hidden,false,front);
    assert.equal(frontButton.state,'true');
    frontButton.click();assert.equal(state?.view,front,'same-side click is a no-op');
    backButton.click();assert.equal(state?.view,back,front);
    assert.equal(backButton.state,'true');assert.equal(state?.level,'board');
    frontButton.click();assert.equal(state?.view,front,'Front returns to the original installed or detached view');
    assert.equal(frontButton.state,'true');
    e.api.setTeardown(false);assert.equal(sideControls.hidden,true,'no PCB-side controls in the room');
   }
   e.api.setMachine('atari');e.api.setTeardown(true);e.api.focusTeardown();
   assert.equal(sideControls.hidden,true,'no invented reverse face');
  }finally{e.api.dispose();}
  assert.equal(sideControls.hidden,true);
  assert.ok(sideControls.buttons.every(button=>!button.listener),'all listeners released');
 }
});
