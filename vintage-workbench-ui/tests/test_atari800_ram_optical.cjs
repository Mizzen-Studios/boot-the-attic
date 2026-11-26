'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const reference=require('../docs/pcb-evidence/atari800-ram-runtime.json');

test('Rev F RAM card renders the optical set and preserves inspection',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const reports=[];
 const env=environment(1280,800,{initialMachine:'atari',onTeardown:s=>reports.push(s)});
 try{
  env.api.setTeardown(true);env.step();
  env.api.selectTeardownView('atari-ram');env.step();
  const board=env.renderer.scene.getObjectByName('teardown-atari');
  const hit=board.getObjectByName('teardown-region-ram');
  const card=hit.parent;
  const laminate=card.parent.getObjectByName('teardown-pcb');
  assert.equal(laminate.geometry.parameters.shapes.holes.length,2,'both photographed mounting holes remain open');
  const {atariRamCopperSize,atariRamCopperBits,atariRamCopperPixels}=await import('../src/atari800-ram-optical-copper-data.mjs');
  const {decodeAtariCardCopper}=await import('../src/room-atari-cpu-optical.mjs');
  const artwork=decodeAtariCardCopper({bits:atariRamCopperBits,size:atariRamCopperSize});
  assert.equal(artwork.pixels.reduce((sum,n)=>sum+n,0),atariRamCopperPixels);
  assert.ok(atariRamCopperPixels>40000,'front artwork has broad visible coverage');
  const [w,h]=atariRamCopperSize,sample=(x,y)=>artwork.pixels[Math.round(y*h)*w+Math.round(x*w)];
  for(const [x,y] of [[.3483368,.4530372],[.7537384,.6668471],[.45,.493],[.24,.635],[.01,.01]])
   assert.equal(sample(x,y),0,'apertures, sticker, edge fingers and outside are unpainted');
  const overlays=['atari-ram','atari-ram-rear','atari-ram-middle'].map(key=>board
   .getObjectByName('atari-mounted-station-'+key).getObjectByName('atari-ram-apparent-front-copper'));
  assert.ok(overlays.every(o=>o.isMesh&&o.material.map===overlays[0].material.map),'three seated cards share one mask texture');
  const layer=overlays[0];
  assert.equal(layer.geometry.parameters.shapes,laminate.geometry.parameters.shapes);
  layer.updateWorldMatrix(true,false);laminate.updateWorldMatrix(true,false);
  const positions=layer.geometry.attributes.position;
  const mean=new THREE.Vector3();
  for(const i of [0,1,2])mean.add(new THREE.Vector3().fromBufferAttribute(positions,layer.geometry.index.getX(i)));
  mean.multiplyScalar(1/3);mean.z+=.05;
  const ray=new THREE.Raycaster(layer.localToWorld(mean),new THREE.Vector3(0,0,-1).transformDirection(layer.matrixWorld));
  assert.ok(ray.intersectObject(laminate).length,'aimed ray sees the seated substrate');
  assert.deepEqual(ray.intersectObject(layer),[],'same ray cannot pick artwork');

  assert.equal(reports.at(-1).view,'atari-ram');
  assert.deepEqual({...card.userData.atariRamOptical},
   {fittedIcs:12,fittedPassives:23,partialPassives:1,edgeFingers:22,visibleTraceFragments:6});
  const ram=card.children.filter(n=>n.children.some(c=>c.name.startsWith('atari-ram-ic-')||c.name==='teardown-chip-ram'));
  assert.equal(ram.length,8);
  const detail=card.children.find(n=>n.isGroup&&n.children.some(c=>c.isMesh&&c.geometry.type==='BufferGeometry')&&!ram.includes(n));
  assert.ok(detail,'the visual evidence set is batched');
  const leads=detail.userData.atariRamLeads;
  const expected=reference.passives.flatMap(({ref,fillets})=>fillets.flatMap((terminal,end)=>terminal?[{ref,end,terminal}]:[]));
  assert.equal(leads.length,45,'only measured termination points are represented');
  for(const [i,lead] of leads.entries()){
   assert.equal(lead.ref,expected[i].ref);
   assert.equal(lead.end,expected[i].end);
   assert.deepEqual(Array.from(lead.terminal),expected[i].terminal);
  }
  card.updateWorldMatrix(true,true);
  laminate.updateWorldMatrix(true,true);
  for(const {pad:[x,z]} of leads){
   const origin=card.localToWorld(new THREE.Vector3(x,.018,z));
   const intoCard=new THREE.Vector3(0,-1,0).transformDirection(card.matrixWorld);
   assert.ok(new THREE.Raycaster(origin,intoCard).intersectObject(laminate).length,'observed solder termination is seated on laminate');
  }

  let visible=0;
  detail.traverse(n=>{
   if(n.isMesh){
    visible++;const hits=[];n.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);
   }
  });
  assert.ok(visible>4&&visible<12,'parts/finish/materials are batched, without interactive trace meshes');
  const p=hit.getWorldPosition(new THREE.Vector3()).project(env.renderer.camera);
  assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1);
  const event={clientX:(p.x+1)*640,clientY:(1-p.y)*400,pointerType:'mouse',button:0,buttons:0,
   detail:1,pointerId:1,preventDefault(){},stopImmediatePropagation(){}};
  const listeners=env.renderer.domElement.listeners;
  listeners.pointermove(event);listeners.click(event);env.step();
  assert.equal(reports.at(-1).selected,'ram');
  assert.equal(reports.at(-1).hovered,'ram');
  assert.deepEqual(env.physicalKeys,[]);
  env.api.selectTeardownView('atari');env.step();
  assert.equal(reports.at(-1).selected,null);
  assert.ok(board.getObjectByName('teardown-case-floor').visible);
 }finally{env.api.dispose();}
});
