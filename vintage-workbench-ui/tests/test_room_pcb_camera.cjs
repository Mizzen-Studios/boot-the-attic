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

test('whole installed hardware stays in the viewport on all seven machines',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const [width,height] of [[390,738],[844,390],[1440,850]]){
  const e=environment(width,height,{initialMachine:'gameboy',compact:width/height<.90});
  try{
   const {scene,camera}=e.renderer;
   for(const id of ['nes','dos','atari2600','spectrum','c64','atari','gameboy']){
    e.api.setMachine(id);e.step();e.api.setTeardown(true);e.step();
    const assembly=scene.getObjectByName('teardown-'+id);
    const lid=assembly.getObjectByName('teardown-lifted-shell');
    let seen=0,minX=1,maxX=-1;
    const inspect=o=>{
     if(!o.visible)return;
     if(o===lid){
      // A parked empty cover is not required, but its mounted PCBs are.
      for(const n of lid.children)if(n.userData.teardownView)inspect(n);
      if(id==='spectrum')inspect(lid.getObjectByName('spectrum-keyboard-membrane'));
      return;
     }
     const materials=Array.isArray(o.material)?o.material:[o.material];
     if(o.isMesh&&materials.some(m=>m?.visible!==false&&(!m?.transparent||m.opacity>.01))){
      if(o.isInstancedMesh)o.computeBoundingBox();else if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      const b=o.isInstancedMesh?o.boundingBox:o.geometry.boundingBox;
      for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
       const p=new THREE.Vector3(x,y,z).applyMatrix4(o.matrixWorld).project(camera);
       assert.ok(Math.abs(p.x)<=1.001&&Math.abs(p.y)<=1.001,width+'x'+height+' '+id+': '+o.name+' '+p.x+','+p.y);
       seen++;minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
      }
     }
     for(const child of o.children)inspect(child);
    };
    inspect(assembly);
    if(id==='dos'){assert.equal(lid.visible,false,'the parked empty cover cannot occlude the fitted hardware');inspect(scene.getObjectByName('dos-keyboard'));}
    assert.ok(seen>30&&maxX-minX>.55,'assembly occupies useful screen width: '+id);
    e.api.setTeardown(false);e.step();
   }
  }finally{e.api.dispose();}
 }
});
