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

test('NES, IBM PC and Atari 2600 frame the actual mainboard before the tool pot',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const [width,height] of [[390,844],[1440,850]]){
  const e=environment(width,height,{initialMachine:'gameboy',compact:width<height});
  try{
   const camera=e.renderer.camera;
   for(const id of ['nes','dos','atari2600']){
    e.api.setMachine(id);e.step();e.api.setTeardown(true);e.step();
    const assembly=e.renderer.scene.getObjectByName('teardown-'+id);
    const key=id==='nes'?'nes-installed':id;
    let board;
    assembly.traverseVisible(node=>{
     if(board||node.name!=='teardown-pcb')return;
     for(let n=node;n;n=n.parent)if(n.userData.teardownView===key){board=node;break;}
    });
    assert.ok(board,'seated mainboard shown: '+id);
    const bounds=new THREE.Box3().setFromObject(board);
    const corners=[];
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])
     for(const z of [bounds.min.z,bounds.max.z])corners.push(new THREE.Vector3(x,y,z).project(camera));
    assert.ok(corners.every(p=>Math.abs(p.x)<1&&Math.abs(p.y)<1),'mainboard is within view: '+id);
    const xs=corners.map(p=>p.x);
    assert.ok(Math.max(...xs)-Math.min(...xs)>(id==='dos'?.44:.9),'mainboard is not a thumbnail: '+id);
    e.api.setTeardown(false);e.step();
   }
  }finally{e.api.dispose();}
 }
});
