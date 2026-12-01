'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const keys=['atari-cpu','atari-ram-rear','atari-ram-middle','atari-ram','atari-os'];
const slots=[
 {key:'atari-ram',id:'atari-ram-z502'},
 {key:'atari-ram-middle',id:'atari-ram-z502--atari-ram-middle'},
 {key:'atari-ram-rear',id:'atari-ram-z502--atari-ram-rear'}];
const tagOf=n=>n.userData?.teardownChip;
test('three RAM slots register distinct tagged picks that share geometry and keep the board visible',async()=>{
 const {environment}=await require('./fixtures/room-scene-harness.cjs')();
 const reports=[];
 const e=environment(390,844,{initialMachine:'atari',onTeardown:x=>reports.push(x)});
 try{
  e.api.setTeardown(true);e.step();
  const console=e.renderer.scene.getObjectByName('teardown-atari');
  const groups=slots.map(s=>console.getObjectByName('atari-mounted-station-'+s.key));
  assert.ok(groups.every(Boolean));
  const picksBySlot=slots.map(({id},i)=>{
   const picks=[];
   groups[i].traverse(n=>{const t=tagOf(n);if(t&&t!=='ram')picks.push(n)});
   return picks;
  });
  const tagSets=picksBySlot.map(p=>new Set(p.map(tagOf)));
  picksBySlot.forEach((p,i)=>{
   assert.equal(p.length,36,slots[i].key+' has 36 tagged picks');
   assert.equal(tagSets[i].size,36,'pick tags are unique within a slot');
   assert.ok(tagSets[i].has(slots[i].id),slots[i].key+' contains its Z502 pick');
   if(i)assert.ok([...tagSets[i]].every(t=>t.endsWith('--'+slots[i].key)),'clone tags carry the slot suffix');
  });
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)
   assert.ok([...tagSets[i]].every(t=>!tagSets[j].has(t)),'pick tags are distinct across slots');
  const geometry=groups.map(g=>g.getObjectByName('teardown-pcb').geometry);
  assert.ok(geometry[0]===geometry[1]&&geometry[1]===geometry[2],'card geometry is shared');
  const mother=console.getObjectByName('atari-mainboard-fitted-parts');
  const floor=console.getObjectByName('teardown-case-floor');
  const descriptions=new Set();
  for(const {key,id} of slots){
   e.api.selectTeardownView(key);e.step();
   assert.equal(reports.at(-1).view,key);
   e.api.selectTeardownChip(id);e.step();
   assert.equal(reports.at(-1).selected,id);
   assert.equal(reports.at(-1).view,key,'selecting a pick keeps its own card view');
   for(const n of tagSets[slots.findIndex(s=>s.key===key)]){
    e.api.selectTeardownChip(n);e.step();
    assert.equal(reports.at(-1).selected,n);
    const part=reports.at(-1).selectedPart;
    descriptions.add(String(part?.label??'')+' '+String(part?.info??''));
   }
   assert.ok(groups.every(g=>g.visible)&&floor.visible&&mother.parent.visible,'no other board is hidden');
  }
  const all=[...descriptions].join('\n');
  assert.match(all,/Z502/);
  assert.match(all,/C515/);
 }finally{e.api.dispose();}
});
test('expanded Atari 800 keeps five upright cards seated and selectable without hiding the motherboard',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const reports=[];
 const e=environment(390,844,{initialMachine:'atari',onTeardown:x=>reports.push(x)});
 try{
  e.api.setTeardown(true);e.step();
  const console=e.renderer.scene.getObjectByName('teardown-atari');
  const floor=console.getObjectByName('teardown-case-floor');
  const mother=console.getObjectByName('atari-mainboard-fitted-parts');
  const groups=keys.map(key=>console.getObjectByName('atari-mounted-station-'+key));
  assert.ok(groups.every(a=>a?.visible) && floor.visible && mother.parent.visible);
  const plug=new THREE.Vector3(),direction=new THREE.Vector3();
  const heightRanges=[];
  for(let i=0;i<groups.length;i++){
   const g=groups[i],{bottom,anchor}=g.userData.atariMount;
   assert.equal(g.userData.teardownView,keys[i]);
   plug.fromArray(bottom).applyMatrix4(g.matrix);
   assert.ok(plug.distanceTo(new THREE.Vector3(...anchor))<1e-6,'contact edge seats in its connector row');
   assert.ok(direction.set(0,1,0).applyQuaternion(g.quaternion).dot(new THREE.Vector3(0,0,1))>.999,'upright component face points to keyboard');
   if(i)assert.ok(anchor[2]>groups[i-1].userData.atariMount.anchor[2],'rear CPU, rear/middle/front RAM, front OS');
   const plate=new THREE.Box3().setFromObject(g.getObjectByName('teardown-pcb'));
   heightRanges.push(plate.max.y-plate.min.y);
   assert.ok(heightRanges[i]>.06);
  }
  assert.equal(groups[1].getObjectByName('teardown-pcb').geometry,groups[2].getObjectByName('teardown-pcb').geometry,'identical optical RAM donor shares geometry');
  const side=console.getObjectByName('atari-power-installed-pcb');
  assert.ok(side?.isMesh&&side.parent.visible);
  assert.equal(side.geometry.parameters.shapes.holes.length,3);
  const get=id=>side.parent.getObjectByName('teardown-chip-'+id);
  assert.equal(get('a8-j201').userData.contactCount,22);
  assert.equal(get('a8-j202').userData.contactCount,4);
  assert.ok([204,205,206,207].map(i=>get('a8-s'+i).position.z).every((z,i,a)=>i===0||z>a[i-1]));
  const sidePose=side.getWorldPosition(new THREE.Vector3());
  e.api.selectTeardownView('atari-power');e.step();
  assert.ok(groups.every(g=>g.visible)&&side.parent.visible);
  e.api.selectTeardownChip('a8-j202');e.step();
  assert.ok(side.getWorldPosition(new THREE.Vector3()).distanceTo(sidePose)<1e-9);

  for(const key of keys){
   e.api.selectTeardownView(key);e.step();
   assert.equal(reports.at(-1).view,key);
   assert.ok(groups.every(a=>a.visible) && floor.visible && mother.parent.visible);
   assert.ok(reports.at(-1).level==='board');
  }
  e.api.selectTeardownView('atari');e.step();
  assert.equal(reports.at(-1).view,'atari');
  assert.ok(groups.every(a=>a.visible) && floor.visible && mother.parent.visible);
 }finally{e.api.dispose();}
});
