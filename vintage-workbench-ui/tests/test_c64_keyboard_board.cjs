'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('Mitsumi keyboard board and unplugged cable stay with the lid; motherboard remains inspectable',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const states=[];
 const e=environment(390,844,{initialMachine:'c64',onTeardown:state=>states.push(state)});
 try{
  e.api.setTeardown(true);e.step();
  const machine=e.renderer.scene.getObjectByName('teardown-c64');
  const lid=machine.getObjectByName('teardown-lifted-shell');
  const keyboard=lid.getObjectByName('c64-keyboard-mounted');
  const pcb=keyboard.getObjectByName('c64-keyboard-pcb');
  const plug=keyboard.getObjectByName('c64-keyboard-unplugged-cn1');
  const motherboard=machine.getObjectByName('teardown-c64-replica-study');
  assert.equal(keyboard.parent,lid);
  assert.equal(pcb.geometry.parameters.shapes.holes.length,24,'PCB fasteners plus shift-lock cutout');
  assert.equal(plug.children.filter(o=>o.name==='c64-keyboard-contact-aperture').length,19);
  const plugMouth=plug.getObjectByName('c64-keyboard-plug-body');
  assert.equal(plugMouth.geometry.parameters.shapes.holes.length,19);
  const probe=i=>{
   const local=new THREE.Vector3((i-9.5)*.0094,.0008,-.045);
   const from=plug.localToWorld(local.clone()),to=plug.localToWorld(local.clone().add(new THREE.Vector3(0,0,.050)));
   return new THREE.Raycaster(from,to.sub(from).normalize()).intersectObject(plugMouth,false).length;
  };
  assert.equal(probe(plugMouth.userData.keyedPosition)>0,true,'key blocks the vacant position');
  for(let i=0;i<20;i++)if(i!==plugMouth.userData.keyedPosition)assert.equal(probe(i),0,'position has a real opening');
  assert.equal(keyboard.children.filter(o=>o.name==='c64-shift-lock-lead').length,2);
  const harness=keyboard.getObjectByName('c64-keyboard-harness');
  const ends=keyboard.getObjectByName('c64-keyboard-harness-terminations');
  assert.deepEqual(harness.userData.wiredPins,Array.from({length:20},(_,i)=>20-i).filter(n=>n!==2&&n!==4));
  assert.equal(ends.userData.solderLands,18);
  for(const group of [harness,ends]){
   let actualMeshes=0;
   group.traverse(o=>{if(o.isMesh){actualMeshes++;assert.equal(o.raycast(),undefined);}});
   assert.ok(actualMeshes>0&&actualMeshes<=18,'physical cable geometry can batch without adding hit targets');
  }
  const showing=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
  for(const [view,chip] of [['c64-keyboard','c64-key-matrix'],['c64-keyboard','c64-key-cable'],['c64','cpu']]){
   e.api.selectTeardownView(view);e.step();
   assert.equal(states.at(-1)?.view,view);
   assert.ok(showing(motherboard)&&showing(keyboard));
   e.api.selectTeardownChip(chip);e.step();assert.equal(states.at(-1)?.selected,chip);
  }
  e.api.selectTeardownView('c64-keyboard');e.step();
  const aim=pcb.localToWorld(new THREE.Vector3(.1,0,0)).project(e.renderer.camera);
  assert.ok(Math.abs(aim.x)<1&&Math.abs(aim.y)<1,'board accessible in portrait');
  const event={clientX:(aim.x+1)*195,clientY:(1-aim.y)*422,button:0,pointerId:1,detail:1,isPrimary:true,
   pointerType:'touch',buttons:1,preventDefault(){},stopImmediatePropagation(){}};
  const handlers=e.renderer.domElement.listeners;
  handlers.pointerdown(event);handlers.pointerup({...event,buttons:0});handlers.click({...event,buttons:0});
  assert.equal(states.at(-1)?.selected,'c64-key-matrix');
  e.api.selectTeardownView('c64-replica-solder');e.step();
  assert.ok(!showing(motherboard)&&!showing(keyboard),'detached comparison replaces fitted views');
 }finally{e.api.dispose();}
});
