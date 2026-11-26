'use strict';
const test=require('node:test'),assert=require('node:assert/strict');

test('the PCB camera zooms closer and background drags never close the assembly',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const reducedMotion of [true,false]){
  let state=null;
  const e=environment(390,844,{initialMachine:'gameboy',compact:true,reducedMotion,onTeardown:value=>{state=value;}});
  try{
   let time=1;
   const settle=(frames=55)=>{for(let i=0;i<frames;i++)e.step(time+=16);};
   e.api.setTeardown(true);settle();
   const scene=e.renderer.scene;
   const center=scene.getObjectByName('teardown-gameboy').getObjectByName('teardown-pcb').getWorldPosition(new THREE.Vector3());
   const assemblyDistance=e.renderer.camera.position.distanceTo(center);
   e.api.focusTeardown();settle();
   const distance=e.renderer.camera.position.distanceTo(center);
   assert.ok(distance<assemblyDistance*.8,'inspection closes in on the board');
   const camera=e.renderer.camera,before=camera.position.clone();
   const canvas=e.renderer.domElement.listeners;
   const finger={clientX:10,clientY:15,button:0,buttons:1,pointerId:13,pointerType:'mouse',
    isPrimary:true,detail:1,cancelable:true,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
   canvas.pointerdown({...finger});canvas.pointermove({...finger,clientX:89,clientY:42});settle(8);
   assert.ok(camera.position.distanceTo(before)>.015,'holding a drag rotates the real camera');
   canvas.pointerup({...finger,clientX:89,clientY:42,buttons:0});canvas.click({...finger,clientX:89,clientY:42,buttons:0});
   assert.equal(state?.level,'board','a drag is not a background click');
   settle();
   const wheel={...finger,clientX:195,clientY:422,deltaY:-160,deltaMode:0};
   canvas.wheel(wheel);settle();
   assert.ok(camera.position.distanceTo(center)<distance*.96,'wheel input can move even closer');
   assert.equal(wheel.defaultPrevented,true,'wheel does not scroll the surrounding room');
  }finally{e.api.dispose();}
 }
});
