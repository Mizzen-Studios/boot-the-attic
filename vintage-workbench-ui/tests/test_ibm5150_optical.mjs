import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group, MeshStandardMaterial, Raycaster, Vector3} from '../src/vendor/three.module.js';
import {decodeIbm5150Optical,addIbm5150Optical} from '../src/room-ibm5150-optical.mjs';

test('IBM component-side optical artwork has guarded surface coverage',()=>{
 const {rgba,width,height,visible}=decodeIbm5150Optical();
 assert.deepEqual([width,height,visible],[1603,1147,59859]);
 const coverage=(x,y,w,h)=>{
  let n=0;
  for(let i=y;i<y+h;i++)for(let j=x;j<x+w;j++)n+=+(rgba[(i*width+j)*4+3]===255);
  return n;
 };
 for(const [x,y,w,h] of [[170,605,360,62],[165,738,380,59],[170,864,380,57],[157,990,392,57],[850,920,146,50],[734,291,100,244]])assert.ok(coverage(x,y,w,h)>400);
 assert.equal(coverage(0,0,width,90),0);
 assert.equal(coverage(325,623,80,36),0,'separate ISA polygons are not painted twice');
});

test('IBM copper is correctly oriented, nonintercepting and disposed',()=>{
 const parent=new Group(),materialHolder={};
 const patch=addIbm5150Optical({width:.32,depth:.23,boardTop:.01,layer:parent,mat:(_,options)=>materialHolder.value=new MeshStandardMaterial(options)});
 parent.updateMatrixWorld(true);
 assert.equal(patch.name,'ibm5150-approx-optical-front');
 assert.ok(patch.position.y>.01&&patch.position.y<.011);
 const {uv,position}=patch.geometry.attributes;
 for(let i=0;i<uv.count;i++)assert.equal(uv.getY(i),position.getY(i)>0?0:1);
 assert.deepEqual(new Raycaster(new Vector3(0,.1,0),new Vector3(0,-1,0)).intersectObject(patch),[]);
 let disposed=false;materialHolder.value.map.addEventListener('dispose',()=>{disposed=true;});
 materialHolder.value.dispose();assert.equal(disposed,true);
});
