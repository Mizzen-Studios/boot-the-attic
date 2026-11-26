'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const loadHarness=require('./fixtures/room-scene-harness.cjs');
test('IBM 5150 keeps cards seated and their brackets registered while focusing any installed board',async()=>{
 const {THREE,environment}=await loadHarness();
 const states=[];
 const e=environment(390,844,{initialMachine:'dos',onTeardown:state=>states.push(state)});
 try{
  e.api.setTeardown(true);e.step();
  const board=e.renderer.scene.getObjectByName('teardown-dos').getObjectByName('teardown-board');
  const planar=board.children.find(o=>o.userData.teardownView==='dos');
  const chassis=board.getObjectByName('teardown-lower-case');
  const reg=point=>board.worldToLocal(point);
  const center=o=>reg(o.getWorldPosition(new THREE.Vector3()));
  const keyboardPort=planar.getObjectByName('ibm5150-fitting-keyboard');
  const keyboardPin=keyboardPort.children[0].children[0];
  assert.ok(center(keyboardPin).z<-.30,'keyboard socket is on the physical rear edge');
  const slots=[];
  planar.traverse(o=>{if(o.userData.ibmPart?.kind==='isa')slots.push(o);});
  slots.sort((a,b)=>b.userData.ibmPart.index-a.userData.ibmPart.index);
  assert.equal(slots.length,5);
  assert.ok(slots.every((slot,i)=>!i||center(slot).x>center(slots[i-1]).x));
  for(const [key,number,bracket,chip] of [
   ['ibm-mda',2,'ibm-mda-rear-hardware','mda-crtc'],
   ['ibm-fdc',5,'ibm-fdc-rear-hardware','fdc-controller'],
  ]){
   const card=board.children.find(o=>o.userData.teardownView===key);
   const info=card.userData.ibmIsaSlot;
   assert.equal(info.slot,number);
   const contacts=card.getObjectByName('ibm-isa-contact-datums').children;
   assert.equal(contacts.length,3);
   const {x,y,z}=center(contacts[1]);
   assert.ok(Math.abs(y-info.mouthY+info.edgeInsertion)<1e-9,'card edge is inserted into the mouth');
   const socket=center(slots[number-1]);
   assert.ok(Math.abs(socket.x-x)<.012&&Math.abs(socket.z-z)<1e-9,'card enters the selected slot');
   assert.ok(Math.abs(center(contacts[0]).z-center(contacts[2]).z-info.contactSpan)<1e-9);
   assert.ok(Math.abs(center(card.getObjectByName(bracket).children[0]).z-info.rearWall)<1e-9,
    'bracket reaches rear expansion wall independently of the contact registration');
   assert.ok(info.edgeInsertion>.006&&info.edgeInsertion<.02);
   const plate=card.getObjectByName('teardown-pcb');
   const points=plate.geometry.getAttribute('position');
   for(let i=0;i<points.count;i++){
    const p=reg(plate.localToWorld(new THREE.Vector3().fromBufferAttribute(points,i)));
    assert.ok(p.z<.341 && p.z>-.36 && p.y>.05&&p.y<.20,'adapter PCB stays within chassis envelope');
   }
   e.api.selectTeardownView(key);e.step();
   assert.equal(states.at(-1)?.view,key);
   assert.ok(chassis.visible&&planar.visible&&board.children.filter(o=>o.userData.ibmIsaSlot&&o.visible).length===2);
   const picking=card.getObjectByName('teardown-region-'+chip);
   const aim=picking.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
   assert.ok(Math.abs(aim.x)<1&&Math.abs(aim.y)<1,'the named component is framed on mobile');
   const event={clientX:(aim.x+1)*195,clientY:(1-aim.y)*422,button:0,pointerId:1,detail:1,
    isPrimary:true,pointerType:'touch',buttons:1,preventDefault(){},stopImmediatePropagation(){}};
   const eventHandlers=e.renderer.domElement.listeners;
   eventHandlers.pointerdown(event);
   eventHandlers.pointerup({...event,buttons:0});
   eventHandlers.click({...event,buttons:0});
   assert.equal(states.at(-1)?.selected,chip,'the real 3D chip can be tapped in place');
   assert.equal(new THREE.Raycaster().intersectObject(card.getObjectByName(key+'-optical-front')).length,0);
  }
  e.api.selectTeardownView('dos');e.step();
  assert.ok(board.children.filter(o=>o.userData.ibmIsaSlot&&o.visible).length===2);
 }finally{e.api.dispose();}
});
