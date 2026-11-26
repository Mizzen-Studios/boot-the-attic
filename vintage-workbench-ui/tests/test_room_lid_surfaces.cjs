'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
test('parked lids do not cut through unrelated visible hardware',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const {Box3,Vector3,Ray}=THREE;
 const ray=new Ray(), hit=new Vector3();
 // Bounds cull triangle pairs only; they are not proof that angled surfaces intersect.
 function meshes(root){
  const m=[];
  root?.traverseVisible(o=>{
   if(!o.isMesh||!o.material?.visible||(o.material.transparent&&o.material.opacity<.5)||o.isInstancedMesh)return;
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
   const b=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
   if(!b.isEmpty())m.push({o,b});
  });return m;
 }
 function triangles(ent,testBox){
  const {o}=ent,arr=o.geometry.attributes.position,index=o.geometry.index,count=index?.count??arr.count, vv=[];
  for(let i=0;i<count;i+=3){
   const t=[0,1,2].map(j=>new Vector3().fromBufferAttribute(arr,index?index.getX(i+j):i+j).applyMatrix4(o.matrixWorld));
   const b=new Box3().setFromPoints(t);
   if(b.intersectsBox(testBox))vv.push({t,b});
  }return vv;
 }
 function intersect(a,b){
  for(let i=0;i<3;i++){
   ray.origin.copy(a[i]);ray.direction.subVectors(a[(i+1)%3],a[i]);const length=ray.direction.length();
   if(length<=1e-8)continue;ray.direction.multiplyScalar(1/length);
   const p=ray.intersectTriangle(...b,false,hit);
   if(p){const d=p.distanceTo(ray.origin);if(d>1e-5&&d<length-1e-5)return true;}
  }return false;
 }
 const e=environment(1440,850,{initialMachine:'c64'});
 try{
  const root=e.renderer.scene;
  for(const [id,props] of [
   ['gameboy',['editor-monitor','editor-keyboard','project-disks']],
   ['c64',['computer-joystick']],
   ['atari',['computer-joystick']],
  ]){
   e.api.setMachine(id);e.step();e.api.setTeardown(true);e.step();
   const lid=root.getObjectByName('teardown-'+id)?.getObjectByName('teardown-lifted-shell');
   const covers=meshes(lid);
   for(const p of props){
    const obstacles=meshes(root.getObjectByName(p));
    assert.ok(obstacles.length&&covers.length, `${id}: expected visible lid and ${p} meshes`);
    const intersections=[];
    for(const a of obstacles)for(const b of covers){
     const common=a.b.clone().intersect(b.b);if(common.isEmpty())continue;
     const at=triangles(a,common),bt=triangles(b,common);
     if(at.some(x=>bt.some(y=>x.b.intersectsBox(y.b)&&(intersect(x.t,y.t)||intersect(y.t,x.t))))){
      intersections.push([a.o.name||a.o.geometry.type,b.o.name||b.o.geometry.type]);
     }
    }
    assert.deepEqual(intersections,[],`${id}: lid has surface intersections with ${p}`);
   }
   e.api.setTeardown(false);e.step();
  }
 }finally{e.api.dispose();}
});
