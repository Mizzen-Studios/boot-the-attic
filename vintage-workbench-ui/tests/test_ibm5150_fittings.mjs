import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,CylinderGeometry,Group,Mesh,MeshStandardMaterial,Raycaster,Vector3} from '../src/vendor/three.module.js';
import {addIbm5150Fittings} from '../src/room-ibm5150-fittings.mjs';

test('IBM power connector pick boxes stay within their housings and resolve to distinct connectors',()=>{
 const parent=new Group();
 const mat=(color,opts={})=>new MeshStandardMaterial({color,...opts});
 const mesh=(geometry,material,x,y,z,owner)=>{
  const m=new Mesh(geometry,material);m.position.set(x,y,z);owner.add(m);return m;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const width=1;
 const base=addIbm5150Fittings({width,depth:.715,boardTop:.03,parent,box,cylinder,mat,batch(){}});
 parent.updateMatrixWorld(true);
 const housingWidth=width*.080;
 const hits=[1,2].map(n=>{
  const entry=base.userData.teardownChips.get('ibm5150-fitting-power-'+n);
  assert.ok(entry?.backing,'power connector '+n+' has a pick proxy');
  return entry.backing;
 });
 const boxes=hits.map(hit=>new Box3().setFromObject(hit));
 for(const b of boxes)assert.ok(b.max.x-b.min.x<=housingWidth+1e-9,'pick box is no wider than the housing');
 assert.ok(!boxes[0].intersectsBox(boxes[1]),'power pick boxes do not overlap');
 const expected=['ibm5150-fitting-power-1','ibm5150-fitting-power-2'];
 for(const [i,b] of boxes.entries()){
  const c=b.getCenter(new Vector3());
  const ray=new Raycaster(new Vector3(c.x,c.y+1,c.z),new Vector3(0,-1,0));
  const hit=ray.intersectObject(base,true)[0];
  assert.equal(hit?.object.userData.teardownChip,expected[i]);
  assert.equal(base.userData.teardownChips.get(hit.object.userData.teardownChip).label,'Power connector '+(i+1));
 }
});

test('IBM renders independent fitted connectors, seats and eight-lever switch banks',()=>{
 const parent=new Group();
 const mat=(color,opts={})=>new MeshStandardMaterial({color,...opts});
 const mesh=(geometry,material,x,y,z,owner)=>{
  const m=new Mesh(geometry,material);m.position.set(x,y,z);owner.add(m);return m;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const base=addIbm5150Fittings({width:1,depth:.715,boardTop:.03,parent,box,cylinder,mat,batch(){}});
 parent.updateMatrixWorld(true);
 assert.ok(base?.isGroup);
 const outlines=[];
 for(const [name,key,count] of [['power-1','contacts',6],['power-2','contacts',6],
   ['configuration-1','levers',8],['configuration-2','levers',8],
   ['keyboard','contacts',5],['cassette','contacts',5],['speaker-header','contacts',4],['coprocessor-socket','contacts',40]]){
  const fitting=base.getObjectByName('ibm5150-fitting-'+name);
  assert.equal(fitting?.userData[key],count);
  const bounds=new Box3().setFromObject(fitting);
  assert.ok(!bounds.isEmpty());outlines.push(bounds);
  fitting.traverse(child=>{if(child.isMesh)assert.equal(child.material.map,null);});
 }
 assert.ok(outlines[0].max.x<outlines[1].min.x,'PSU sockets don’t overlap');
 assert.ok(outlines[4].max.z<outlines[5].min.z,'DIN sockets don’t overlap');
 assert.equal(base.getObjectByName('ibm5150-fitting-coprocessor-socket').userData.fittedChip,false);
 for(const [name,dx,dy] of [
  ['cassette-p4',1347,468],['clock-trimmer-t1',402,73],
  ['cassette-motor-relay',66,434],['delay-pe21199',1277,285],
 ]){
  const part=base.getObjectByName('ibm5150-fitting-'+name);
  assert.ok(part);
  assert.ok(Math.abs(part.position.x-(dx/1400-.5))<1e-9);
  assert.ok(Math.abs(part.position.z-(dy/1002-.5)*.715)<1e-9);
  const bounds=new Box3().setFromObject(part);
  assert.ok(Math.abs(bounds.min.y-.03)<1e-8&&bounds.max.y>.03,'body sits on early planar');
  assert.ok(bounds.min.x>-.5&&bounds.max.x<.5,'body stays within planar edges');
  const physical=new Box3();
  part.traverse(o=>{if(o.isMesh&&!o.userData.teardownProxy)physical.expandByObject(o);});
  assert.ok(!physical.isEmpty(),'physical body is present');
  assert.ok(Math.abs(physical.min.y-.03)<1e-8&&physical.max.y>.03,'physical body still sits on the planar');
 }
 // Each fitted part answers a pick at its proxy centre with exactly its own
 // semantic tag, the proxy never reaches below the board, and its decorative
 // children still do not pick.
 const fittingKeys=[...base.userData.teardownChips.keys()].filter(k=>k.startsWith('ibm5150-fitting-'));
 assert.ok(fittingKeys.length>=8+4+5,'every fitted part is registered');
 for(const key of fittingKeys){
  const entry=base.userData.teardownChips.get(key);
  const proxyBounds=new Box3().setFromObject(entry.backing);
  assert.ok(proxyBounds.min.y>=.03-1e-9,key+' proxy does not extend below the board');
  const c=proxyBounds.getCenter(new Vector3());
  const ray=new Raycaster(new Vector3(c.x,c.y+1,c.z),new Vector3(0,-1,0));
  const hits=ray.intersectObject(base,true);
  assert.ok(hits.length>0,key+' proxy centre picks');
  assert.ok(hits[0].object===entry.backing,key+' proxy centre first hit is its backing, got semantic id '+hits[0].object.userData.teardownChip);
  assert.deepEqual([...new Set(hits.map(h=>h.object.userData.teardownChip))],[key]);
  entry.body.traverse(o=>{
   if(o.isMesh&&!o.userData.teardownProxy)assert.deepEqual(ray.intersectObject(o,false),[],key+' decorative mesh does not pick');
  });
 }
 const p4=base.getObjectByName('ibm5150-fitting-cassette-p4');
 assert.equal(p4.userData.contacts,4);
 const shunt=p4.getObjectByName('ibm-p4-fitted-shunt');
 const pins=p4.children[0].children.filter(o=>o.name==='ibm-p4-post');
 const bounds=new Box3().setFromObject(shunt);
 const capPosts=pins.filter(o=>bounds.containsPoint(o.getWorldPosition(new Vector3())));
 assert.equal(pins.length,4);
 assert.equal(capPosts.length,2,'the shunt straddles exactly one two-pin row');
 assert.equal(base.getObjectByName('ibm5150-fitting-delay-pe21199').userData.totalDelayNs,100);
 assert.equal(base.getObjectByName('ibm-relay-clear-cover').material.transparent,true);
 // Non-teaching geometry stays inert: every hit anywhere over the board comes
 // from a registered proxy, and no decorative mesh answers a ray directly.
 const registered=new Set(base.userData.teardownChips.keys());
 const caster=new Raycaster();
 for(let i=0;i<=40;i++)for(let j=0;j<=28;j++){
  caster.set(new Vector3(-.5+i/40,1,(-.5+j/28)*.715),new Vector3(0,-1,0));
  for(const h of caster.intersectObject(base,true)){
   assert.equal(h.object.userData.teardownProxy,true,'only proxies pick');
   assert.ok(registered.has(h.object.userData.teardownChip));
  }
 }
 base.traverse(o=>{
  if(!o.isMesh||o.userData.teardownProxy)return;
  const c=new Box3().setFromObject(o).getCenter(new Vector3());
  caster.set(new Vector3(c.x,c.y+1,c.z),new Vector3(0,-1,0));
  assert.deepEqual(caster.intersectObject(o,false),[],'decorative mesh does not pick at its centre');
 });
});
