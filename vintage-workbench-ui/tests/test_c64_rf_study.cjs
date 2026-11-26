'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('documented C64 PAL RF comparator is separate, rendered and passive',async()=>{
 const {environment}=await require('./fixtures/room-scene-harness.cjs')();
 const {C64_RF_FIT,C64_RF_VISIBLE_ROUTES,C64_RF_BOUNDS}=await import('../src/room-c64-rf-study.mjs');
 const states=[];
 const e=environment(390,844,{initialMachine:'c64',onTeardown:state=>states.push(state)});
 try{
  e.api.setTeardown(true);e.step();
  const scene=e.renderer.scene;
  const rf=scene.getObjectByName('c64-md6-ue3603-comparison');
  const motherboard=scene.getObjectByName('teardown-c64-replica-study');
  const showing=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
  assert.ok(!showing(rf)&&showing(motherboard));
  e.api.selectTeardownView('c64-rf-comparison');e.step();
  assert.equal(states.at(-1).view,'c64-rf-comparison');
  assert.ok(showing(rf)&&!showing(motherboard));
  const fitted=rf.getObjectByName('c64-md6-ue3603-moulded-relief');
  for(const [id] of C64_RF_FIT) assert.ok(fitted.getObjectByName('c64-md6-ue3603-'+id));
  assert.equal(new Set(C64_RF_FIT.map(([id])=>id)).size,70);
  assert.equal(C64_RF_FIT.filter(([,kind])=>kind==='electrolytic').length,4);
  const routes=rf.getObjectByName('c64-md6-ue3603-passive-visible-copper');
  const [l,t,r,b]=C64_RF_BOUNDS;
  assert.equal(C64_RF_VISIBLE_ROUTES.length,16);
  for(const route of C64_RF_VISIBLE_ROUTES)
   for(const [u,v] of route)assert.ok(u>=l&&u<=r&&v>=t&&v<=b);
  assert.ok(routes.userData.batchStats.sourceMeshes>16);
  assert.equal(routes.userData.batchStats.drawCalls,1);
  assert.ok(fitted.userData.batchStats.sourceMeshes>70&&fitted.userData.batchStats.drawCalls<=15);
  for(const g of [routes,fitted])g.traverse(o=>{if(o.isMesh)assert.equal(o.raycast(),undefined);});
  e.api.selectTeardownView('c64');e.step();
  assert.ok(!showing(rf)&&showing(motherboard));
 }finally{e.api.dispose();}
});
