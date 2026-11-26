'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
test('Atari 800 motherboard renders the exposed fitted set and non-interactive forward copper',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const e=environment(1280,800,{initialMachine:'atari'});
 try{
  e.api.setTeardown(true);e.step();
  const board=e.renderer.scene.getObjectByName('teardown-atari');
  assert.ok(board.getObjectByName('teardown-case-floor').visible);
  assert.ok(board.getObjectByName('teardown-region-slots'));
  assert.ok(board.getObjectByName('teardown-region-cart'));
  assert.ok(board.getObjectByName('teardown-chip-pokey'));
  const group=board.getObjectByName('atari-mainboard-fitted-parts');
  assert.deepEqual({...group.userData.scope},{bodies:195,apparentCopperPixels:30076});
  let count=0;group.traverse(n=>{
   if(n.isMesh){count++;const hits=[];n.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);}
  });
  assert.ok(count>=10 && count<25,'batched by physical appearance');
  const layer=board.getObjectByName('atari-mainboard-apparent-front-copper');
  assert.ok(layer);const hits=[];layer.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);
  const strips=board.getObjectByName('atari-mainboard-left-edge-copper');
  assert.equal(strips.userData.observedFragments,7);
  assert.equal(strips.geometry.index.count,84);
  const rear=board.getObjectByName('atari-mainboard-rear-edge-copper');
  assert.equal(rear.userData.observedFragments,16);
  assert.equal(rear.geometry.index.count,114);
  const j115=board.getObjectByName('atari800-mainboard-j115');
  const sockets=j115.getObjectByName('atari800-j115-contacts');
  assert.equal(j115.userData.positionCount,22);
  assert.equal(sockets.count,22);
  const j114=board.getObjectByName('atari800-mainboard-j114');
  assert.equal(j114.userData.plugState,'unplugged as photographed');
  const conductors=j114.children.filter(n=>n.name==='atari800-j114-conductor');
  assert.equal(conductors.length,4);
  assert.equal(j114.children.filter(n=>n.name==='atari800-j114-board-terminal').length,4);
  const plug=j114.getObjectByName('atari800-j114-unplugged-housing');
  assert.ok(plug);
  const housing=plug.children[0].geometry.parameters;
  const plugInverse=plug.quaternion.clone().invert();
  for(const {geometry} of conductors){
   const seat=geometry.parameters.path.getPoint(1).sub(plug.position).applyQuaternion(plugInverse);
   assert.ok(Math.abs(seat.x)<housing.width/2&&Math.abs(seat.z)<housing.depth/2,
    'each insulated lead seats inside the molded housing');
  }
  for(const node of [j114,j115,rear])node.traverse(n=>{
   if(!n.isMesh)return;
   const hits=[];n.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);
  });
  const plate=strips.parent.children.find(n=>n.name==='teardown-pcb');
  e.renderer.scene.updateMatrixWorld(true);
  for(const strip of [strips,rear]){
  const position=strip.geometry.attributes.position;
  for(let i=0;i<position.count;i+=2){
   const point=new THREE.Vector3((position.getX(i)+position.getX(i+1))/2,position.getY(i),(position.getZ(i)+position.getZ(i+1))/2).applyMatrix4(strip.matrixWorld);
   const up=new THREE.Vector3(0,1,0).transformDirection(strip.matrixWorld);
   const ray=new THREE.Raycaster(point.clone().addScaledVector(up,.03),up.clone().negate());
   assert.equal(ray.intersectObject(strip).length,0);
   assert.ok(ray.intersectObject(plate).length>0,'fragment is over the original board outline');
  }
  }
 }finally{e.api.dispose();}
});
