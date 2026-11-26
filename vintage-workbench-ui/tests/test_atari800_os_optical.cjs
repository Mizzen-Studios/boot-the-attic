'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
test('OS personality card is a detached, keyed, fitted C012989 Rev E board',async()=>{
 const {atariOsParts,atariOsFingers,atariOsSize,atariOsCopperBits,atariOsCopperPixels}=await import('../src/atari800-os-optical-data.mjs');
 const {decodeAtariCardCopper}=await import('../src/room-atari-cpu-optical.mjs');
 const image=decodeAtariCardCopper({bits:atariOsCopperBits,size:atariOsSize});
 assert.deepEqual([image.width,image.height],[1120,804]);
 assert.equal(image.pixels.reduce((sum,n)=>sum+n,0),atariOsCopperPixels);
 assert.ok(atariOsCopperPixels>40000);
 assert.equal(atariOsFingers.length,22);
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const reports=[];
 const e=environment(1280,800,{initialMachine:'atari',onTeardown:x=>reports.push(x)});
 try{
  e.api.setTeardown(true);e.step();
  e.api.selectTeardownView('atari-os');e.step();
  const board=e.renderer.scene.getObjectByName('teardown-atari');
  assert.equal(reports.at(-1).view,'atari-os');
  const overlap=board.getObjectByName('atari-os-apparent-front-copper');
  const hits=[];overlap.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);
  assert.equal(overlap.parent.getObjectByName('teardown-pcb').geometry.parameters.shapes.holes.length,2);
  for(const [ref] of atariOsParts)assert.ok(board.getObjectByName('atari-os-fitted-'+ref)?.isMesh,ref);
  for(const id of ['atariOs1','atariOs2','atariFp'])assert.ok(board.getObjectByName('teardown-chip-'+id));
  const hit=board.getObjectByName('teardown-region-atariFp');
  const p=hit.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
  const event={clientX:(p.x+1)*640,clientY:(1-p.y)*400,pointerType:'mouse',button:0,buttons:0,
   detail:1,pointerId:1,preventDefault(){},stopImmediatePropagation(){}};
  e.renderer.domElement.listeners.pointermove(event);e.renderer.domElement.listeners.click(event);e.step();
  assert.equal(reports.at(-1).selected,'atariFp');
  e.api.selectTeardownView('atari');e.step();
  assert.ok(board.getObjectByName('teardown-case-floor').visible);
 }finally{e.api.dispose();}
});
