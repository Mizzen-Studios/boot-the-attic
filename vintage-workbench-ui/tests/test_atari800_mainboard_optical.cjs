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
 }finally{e.api.dispose();}
});
