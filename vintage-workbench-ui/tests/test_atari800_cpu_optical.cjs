'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
test('original GTIA / 6502B processor card exposes fitted packages and inert appearance copper',async()=>{
 const {atariCpuParts,atariCpuFingers}=await import('../src/atari800-cpu-optical-data.mjs');
 const {decodeAtariCpuCopper}=await import('../src/room-atari-cpu-optical.mjs');
 const {pixels,width,height}=decodeAtariCpuCopper();
 assert.deepEqual([width,height],[960,679]);
 assert.equal(pixels.reduce((a,b)=>a+b,0),8294);
 assert.equal(atariCpuFingers.length,28);
 assert.equal(atariCpuParts.length,24);
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const reports=[];
 const env=environment(1280,800,{initialMachine:'atari',onTeardown:s=>reports.push(s)});
 try{
  env.api.setTeardown(true);env.step();
  env.api.selectTeardownView('atari-cpu');env.step();
  const board=env.renderer.scene.getObjectByName('teardown-atari');
  const overlay=board.getObjectByName('atari-cpu-apparent-front-copper');
  assert.ok(overlay);
  const hits=[];overlay.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);
  assert.equal(reports.at(-1).view,'atari-cpu');
  for(const [ref] of atariCpuParts)assert.ok(board.getObjectByName('atari-cpu-fitted-'+ref)?.isMesh,ref);
  for(const id of ['cpu','gtia','antic']){
   const body=board.getObjectByName('teardown-chip-'+id);
   assert.ok(body?.isMesh);
   const socket=body.userData.atariProcessorSocket;
   assert.equal(socket.contacts,40);
   assert.ok(socket.height>0&&Math.abs(body.position.y-body.geometry.parameters.height/2-socket.height)<1e-8,
    'processor package sits on its fitted socket rather than in the laminate');
  }
  assert.equal(board.getObjectByName('atari-cpu-fitted-Adjuster').userData.measuredLugs,3);
  const hit=board.getObjectByName('teardown-region-cpu');
  const p=hit.getWorldPosition(new THREE.Vector3()).project(env.renderer.camera);
  const event={clientX:(p.x+1)*640,clientY:(1-p.y)*400,pointerType:'mouse',button:0,buttons:0,
   detail:1,pointerId:1,preventDefault(){},stopImmediatePropagation(){}};
  const listeners=env.renderer.domElement.listeners;
  listeners.pointermove(event);listeners.click(event);env.step();
  assert.equal(reports.at(-1).selected,'cpu');
  assert.equal(reports.at(-1).hovered,'cpu');
  env.api.selectTeardownView('atari');env.step();
  assert.equal(reports.at(-1).view,'atari');
  assert.ok(board.getObjectByName('teardown-case-floor').visible);
 }finally{env.api.dispose();}
});
