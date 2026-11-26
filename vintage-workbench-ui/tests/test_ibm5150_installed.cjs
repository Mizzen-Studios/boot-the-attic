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

test('early IBM two-drive bay keeps both logic and servo boards fitted with the adapter ribbon',async()=>{
 const {THREE,environment}=await loadHarness();
 const states=[];
 const env=environment(390,844,{initialMachine:'dos',onTeardown:state=>states.push(state)});
 const keys=['ibm-tandon-logic-a','ibm-tandon-servo-a','ibm-tandon-logic-b','ibm-tandon-servo-b'];
 try {
  env.api.setTeardown(true);env.step();
  const board=env.renderer.scene.getObjectByName('teardown-dos').getObjectByName('teardown-board');
  const group=key=>board.children.find(o=>o.userData.teardownView===key);
  const point=o=>board.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const names=['dos','ibm-mda','ibm-fdc',...keys];
  assert.ok(names.every(key=>group(key)?.visible));
  for(const [i,side] of ['a','b'].entries()){
   const drive=group('ibm-tandon-logic-'+side), servo=group('ibm-tandon-servo-'+side);
   assert.equal(drive.position.x,i===0?.02:.36,'matches Drive A and Drive B bay faces');
   assert.equal(servo.position.x,drive.position.x,'servo is on the same drive frame');
   assert.ok(servo.position.z<drive.position.z,'servo is fitted vertically across the rear');
   const plate=servo.getObjectByName('ibm-tandon-servo-laminate');
   assert.equal(plate.geometry.parameters.shapes.holes.length,2);
   const zip=drive.getObjectByName('ibm-tandon-ribbon-socket');
   assert.ok(point(zip).z>servo.position.z);
   const servoNames=[];
   servo.traverse(o=>{if(o.name.startsWith('ibm-tandon-servo-part-'))servoNames.push(o.name);});
   assert.equal(servoNames.length,32);
   assert.equal(new Set(servoNames).size,servoNames.length);
  }
  const ribbons=board.children.filter(x=>x.name==='ibm-tandon-signal-ribbon');
  assert.equal(ribbons.length,2);
  const midpoint=(mesh,i)=>{
   const a=mesh.geometry.getAttribute('position');
   return new THREE.Vector3().fromBufferAttribute(a,i).lerp(new THREE.Vector3().fromBufferAttribute(a,i+1),.5);
  };
  assert.ok(midpoint(ribbons[0],48).distanceTo(midpoint(ribbons[1],0))<.005,'one continuous cable spans A and B');
  assert.ok(ribbons.every(r=>new THREE.Raycaster().intersectObject(r).length===0),'ribbons cannot steal picks');
  for(const key of keys){
   env.api.selectTeardownView(key);env.step();
   assert.equal(states.at(-1)?.view,key);
   assert.ok(ribbons.every(r=>key.includes('servo')?r.material.opacity<.25&&r.material.transparent:r.material.opacity===1&&!r.material.transparent));
   assert.ok(names.every(id=>group(id)?.visible),'focus must not detach the other boards');
   const chip=key.includes('servo')?key.slice(4)+'-r4':key.endsWith('-a')?'tandon-logic-shunt':'tandon-logic-b-shunt';
   const pick=group(key).getObjectByName('teardown-region-'+chip)??group(key).getObjectByName('teardown-chip-'+chip);
   const aim=pick.getWorldPosition(new THREE.Vector3()).project(env.renderer.camera);
   assert.ok(Math.abs(aim.x)<1&&Math.abs(aim.y)<1,'named component is framed on portrait');
   const event={clientX:(aim.x+1)*195,clientY:(1-aim.y)*422,button:0,pointerId:1,detail:1,isPrimary:true,
    pointerType:'touch',buttons:1,preventDefault(){},stopImmediatePropagation(){}};
   const events=env.renderer.domElement.listeners;
   events.pointerdown(event);events.pointerup({...event,buttons:0});events.click({...event,buttons:0});
   assert.equal(states.at(-1)?.selected,chip,'a real 3D component remains tappable in place');
  }
 }finally{env.api.dispose();}
});
