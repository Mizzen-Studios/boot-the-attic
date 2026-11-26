import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { decodeAtari2600Optical, addAtari2600OpticalSurface, buildAtari2600RearView } from '../src/room-atari2600-optical.mjs';

const mat=(color,options)=>new THREE.MeshStandardMaterial({color,...options});
const mesh=(g,m,x,y,z,p)=>{const result=new THREE.Mesh(g,m);result.position.set(x,y,z);p.add(result);return result};
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const source='https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg';
function makePlate(){
 const shape=new THREE.Shape().moveTo(-.48,-.21).lineTo(.48,-.21).lineTo(.48,.21).lineTo(-.48,.21).closePath();
 shape.holes.push(new THREE.Path().absarc(0,0,.06,0,Math.PI*2,true));
 const surface=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.01,bevelEnabled:false}),mat('#22573d'));
 surface.rotation.x=-Math.PI/2;
 return {surface,width:1,depth:.45,photo:{key:'atari2600',source}};
}
test('binary data contains no raw image colours and leaves metal-covered centre blank',()=>{
 for(const [face,expected] of [['front',34322],['rear',131040]]){
  const {data,width,height}=decodeAtari2600Optical(face);
  assert.deepEqual([width,height],[1250,748]);
  let count=0;
  for(let i=0;i<data.length;i+=4){
   assert.equal(data[i],255);assert.equal(data[i+1],255);assert.equal(data[i+2],255);
   assert.ok(data[i+3]===0||data[i+3]===255);count+=data[i+3]/255;
  }
  assert.equal(count,expected);
  if(face==='rear')for(let y=250;y<600;y+=13)for(let x=460;x<780;x+=13)assert.equal(data[(y*width+x)*4+3],0);
 }
 assert.equal(decodeAtari2600Optical('unknown'),null);
});
test('turn-over retains five downward-facing paths plus an opaque shield, all inert',()=>{
 const parent=new THREE.Group(),src=makePlate();
 assert.equal(buildAtari2600RearView({sourceView:{...src,photo:{...src.photo,key:'different'}},parent,mesh,mat,box,floor:.02}),null);
 const model=buildAtari2600RearView({sourceView:src,parent,mesh,mat,box,floor:.02});
 const shield=parent.getObjectByName('atari2600-rev16-lower-emi-shield');
 const artwork=parent.getObjectByName('atari2600-rev16-rough-optical-rear');
 const paths=parent.getObjectByName('atari2600-rev16-observed-rear-tracks');
 assert.ok(shield.material.opacity===1&&shield.geometry.parameters.height>0);
 assert.equal(paths.children.length,5);
 assert.ok(paths.visible);
 assert.equal(artwork.material.side,THREE.BackSide);
 assert.equal(model.plate.geometry.parameters.shapes.holes.length,1);
 assert.equal(parent.rotation.z,Math.PI);
 for(const item of [shield,artwork,...paths.children]){
  const hits=[]; item.raycast(new THREE.Raycaster(),hits);assert.deepEqual(hits,[]);
 }
 const top=addAtari2600OpticalSurface({face:'front',plate:src.surface,width:1,depth:.45,parent:new THREE.Group(),mesh,mat});
 assert.equal(top.material.side,THREE.FrontSide);
 assert.ok(top.position.y>model.plate.geometry.parameters.options.depth);
 let disposed=false;top.material.map.addEventListener('dispose',()=>{disposed=true;});
 top.material.dispose();assert.ok(disposed);
});
test('visible solder relief matches its registered physical position and cannot consume taps',()=>{
 const parent=new THREE.Group(),sourceView=makePlate();
 buildAtari2600RearView({sourceView,parent,mesh,mat,box,floor:.02});
 const relief=parent.getObjectByName('atari2600-rev16-observed-solder-relief');
 const fold=parent.getObjectByName('atari2600-rev16-lower-emi-shield-fold');
 assert.ok(relief.isInstancedMesh);
 assert.equal(relief.count,197);
 const matrix=new THREE.Matrix4(),position=new THREE.Vector3();
 const coords=new Set();
 for(let i=0;i<relief.count;i++){
  relief.getMatrixAt(i,matrix);
  position.setFromMatrixPosition(matrix);
  if(i===0){
   assert.ok(Math.abs(position.x-(376/1000-.5))<1e-6);
   assert.ok(Math.abs(position.z-(78/598-.5)*sourceView.depth)<1e-6);
  }
  assert.ok(position.y<0);
  assert.ok(Math.abs(position.x)>.205 || position.z<-.25*sourceView.depth || position.z>.40*sourceView.depth,
   'do not put inferred joints beneath the fitted shield');
  coords.add(position.toArray().join(','));
 }
 assert.equal(coords.size,relief.count);
 for(const item of [relief,fold]){
  const hits=[];
  item.raycast(new THREE.Raycaster(),hits);
  assert.deepEqual(hits,[]);
 }
});
