import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';
import { packedRings } from '../src/nes-cpu07-rear-paths.mjs';
import { buildNesCpu07RearView, fitNesCpu07RearGeometry } from '../src/room-nes-cpu07-rear.mjs';

const photo=BOARD_PHOTOS.nes.find(p=>p.key==='nes'),width=.64,depth=width/photo.aspect;
function mat(color,extra={}){
 return new THREE.MeshStandardMaterial({color,...extra});
}
function mesh(geometry,material,x,y,z,parent){
 const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;
}
function board(){
 const parent=new THREE.Group();
 const {plate}=buildBoardMesh({key:'nes',width,depth,regions:{},parent,mesh,mat,
  box:(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p),
  cylinder:(a,b,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(a,a,b,12),m,x,y,z,p),materials:new Set(),batch(){}});
 return {photo,width,depth,surface:plate};
}

test('turned-over CPU-07 scene shows only the fifteen observed paths on the existing proxy',()=>{
 const sourceView=board(),parent=new THREE.Group(),floor=.01;
 const rear=buildNesCpu07RearView({sourceView,parent,mesh,mat,floor});
 assert.ok(rear);
 assert.equal(parent.rotation.z,Math.PI);
 assert.equal(rear.plate.rotation.x,-Math.PI/2);
 assert.notEqual(rear.plate.geometry,sourceView.surface.geometry);
 assert.deepEqual(rear.plate.geometry.parameters,sourceView.surface.geometry.parameters);
 assert.equal(rear.plate.material.map,null);
 parent.updateMatrixWorld(true);
 assert.ok(Math.abs(new THREE.Box3().setFromObject(rear.plate).min.y-floor)<1e-7);
 assert.equal(sourceView.surface.parent.getObjectByName('nes-cpu07-observed-rear-copper'),undefined);

 const copper=parent.getObjectByName('nes-cpu07-observed-rear-copper');
 assert.ok(copper);
 assert.equal(copper.material.map,null);
 assert.equal(copper.userData.teardownChip,undefined);
 assert.equal(copper.geometry.userData.observedCopperSpans.length,15);
 assert.deepEqual(copper.geometry.userData.observedCopperSpans.map(s=>s.id),Object.keys(packedRings));
 assert.equal(copper.geometry.index.count/3,442);
 const {position}=copper.geometry.attributes,index=copper.geometry.index;
 const vec=()=>new THREE.Vector3();
 const a=vec(),b=vec(),c=vec(),centre=vec();
 // Independent check against Three's actual proxy mesh rather than the
 // production polygon validator: a downward ray beyond every triangle
 // centroid must hit both the correct copper face and the solid behind it.
 for(let j=0;j<index.count;j+=3){
  a.fromBufferAttribute(position,index.getX(j));
  b.fromBufferAttribute(position,index.getX(j+1));
  c.fromBufferAttribute(position,index.getX(j+2));
  centre.copy(a).add(b).add(c).divideScalar(3);
  const world=copper.localToWorld(centre.clone());
  const ray=new THREE.Raycaster(world.clone().add(new THREE.Vector3(0,.025,0)),new THREE.Vector3(0,-1,0));
  const hits=[];
  THREE.Mesh.prototype.raycast.call(copper,ray,hits);
  assert.ok(hits.length>0,'trace is visible from above the rear face');
  assert.equal(ray.intersectObject(copper).length,0,'trace is not selectable');
  const [support]=ray.intersectObject(rear.plate);
  assert.ok(support,'solid laminate is directly behind the trace');
  assert.ok(Math.abs(world.y-support.point.y-.00015)<1e-7,'no floating copper');
 }

 // A well separated pair of surveyed centres ties handedness to the actual
 // original rear (not to an arbitrary independent UV reflection).
 // A-start rear x=3208; E1-start rear x=4003, and E1 is toward the back.
 const worldCentre=(x,y)=>parent.localToWorld(new THREE.Vector3((x/4570-.5)*width,0,(y/3330-.5)*depth));
 const left=worldCentre(1423.829,2052.719),right=worldCentre(627.025,958.763);
 assert.ok(right.x>left.x&&right.z<left.z);
 for(const [id,point] of [['A',left],['E1',right]]){
  const ray=new THREE.Raycaster(point.clone().add(new THREE.Vector3(0,.025,0)),new THREE.Vector3(0,-1,0));
  const hits=[];
  THREE.Mesh.prototype.raycast.call(copper,ray,hits);
  const span=copper.geometry.userData.observedCopperSpans.find(row=>row.id===id);
  assert.ok(hits.some(hit=>hit.faceIndex*3>=span.firstIndex&&hit.faceIndex*3<span.firstIndex+span.indexCount),
   'surveyed donor terminal is underneath its own runtime span');
 }
});

test('guard refuses missing spans, out-of-outline points, wrong donor and covered proxy holes',()=>{
 const source=board(),shape=source.surface.geometry.parameters.shapes;
 const fit=(newShape,opts={})=>fitNesCpu07RearGeometry({shape:newShape,width,depth,...opts});
 assert.equal(fit(shape,{rings:{...packedRings,A:undefined}}),null);
 const oob=structuredClone(packedRings);oob.A[0]=[25,25];
 assert.equal(fit(shape,{rings:oob}),null);
 const crossing=structuredClone(packedRings);crossing.A[3]=[701000,701000];
 assert.equal(fit(shape,{rings:crossing}),null);
 const geom=fit(shape);
 assert.ok(geom);
 const pos=geom.attributes.position,ix=geom.index;
 // Find an interior triangle well away from the edge of the first ring.
 const [first]=geom.userData.observedCopperSpans;
 let biggest=0,center;
 for(let i=first.firstIndex;i<first.firstIndex+first.indexCount;i+=3){
  const [a,b,c]=Array.from({length:3},(_,j)=>new THREE.Vector3().fromBufferAttribute(pos,ix.getX(i+j)));
  const area=new THREE.Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a)).length();
  if(area>biggest){biggest=area;center=a.add(b).add(c).divideScalar(3);}
 }
 assert.ok(center);
 const mutant=shape.clone(),hole=new THREE.Path();
 hole.absarc(center.x,center.y,.000005,0,Math.PI*2,true);mutant.holes.push(hole);
 assert.equal(fit(mutant),null,'a hole completely enclosed by copper is rejected');
 const parent=new THREE.Group();
 assert.equal(buildNesCpu07RearView({sourceView:{...source,photo:{...source.photo,source:'wrong donor'}},parent,mesh,mat,floor:.01}),null);
 assert.equal(parent.children.length,0);
});

test('the installed and detached CPU-07 reverse show 415 isolated donor solder bodies seated on laminate',()=>{
 const sourceView=board();
 for(const mounted of [true,false]){
  const parent=new THREE.Group();
  const rear=buildNesCpu07RearView({sourceView,parent,mesh,mat,floor:.02,mounted});
  parent.updateMatrixWorld(true);
  const silver=parent.getObjectByName('nes-cpu07-observed-solder-relief');
  assert.ok(silver.isInstancedMesh);
  assert.equal(silver.count,415);
  const {packageCounts}=silver.userData;
  assert.deepEqual(Object.fromEntries(Object.entries(packageCounts).slice(0,21)),{U1:24,U2:20,U3:15,U4:24,U5:40,U6:40,U7:16,U8:16,U9:14,U10:16,P2:48,P4:6,P5:7,P6:5,Q1:3,Q2:3,Q3:3,X2:3,TC1:2,RA1:13,RA2:5});
  assert.equal(silver.userData.teardownChip,undefined);
  const joints=[];
  for(let i=0;i<silver.count;i++){
   const matrix=new THREE.Matrix4();
   silver.getMatrixAt(i,matrix);
   const joint=silver.localToWorld(new THREE.Vector3().setFromMatrixPosition(matrix));
   const ray=new THREE.Raycaster(joint.clone().add(new THREE.Vector3(0,.05,0)),new THREE.Vector3(0,-1,0));
   assert.equal(ray.intersectObject(silver).length,0,'not interactive');
   const [backing]=ray.intersectObject(rear.plate);
   assert.ok(backing,'solder sits on solid stock, not off the PCB or over a through-hole');
   assert.ok(Math.abs(joint.y-backing.point.y-.00013)<1e-7);
   joints.push(joint);
  }
  // One continuous row at consistent pitch, with no coincident bodies.
  let offset=0;
  for(const lengths of [[20,20],[20,20],[12,12],[10,10],[7,8],[12,12],[8,8],[8,8],[7,7],[8,8]]){
   for(const count of lengths){
    for(let i=1;i<count;i++){
     const distance=joints[offset+i].distanceTo(joints[offset+i-1]);
     assert.ok(distance>.006&&distance<.009);
    }
    offset+=count;
   }
  }
  assert.equal(offset,225,'IC geometry and order unchanged');
  const connectorRows=[['P2',24,'x',.006,.009],['P2',24,'x',.006,.009],
   ['P4',6,'x',.004,.007],['P5',7,'z',.004,.007],['P6',5,'z',.012,.026],
   ['Q1',3,'x',.006,.009],['Q2',3,'x',.006,.009],['Q3',3,'x',.006,.009],
   ['X2',3,'z',.006,.009],['TC1',2,'z',.012,.021],
   ['RA1',13,'x',.006,.009],['RA2',5,'x',.006,.009]];
  for(const [ref,count,axis,min,max] of connectorRows){
   const across=axis==='x'?'z':'x';
   const row=joints.slice(offset,offset+count);
   assert.ok(row.every((j,i)=>i===0||Math.abs(j[across]-row[0][across])<.003),ref+' follows the original axis');
   for(let i=1;i<row.length;i++){
    const pitch=row[i].distanceTo(row[i-1]);
    assert.ok(pitch>min&&pitch<max,ref+' optical pitch: '+pitch);
   }
   const matrix=new THREE.Matrix4();
   silver.getMatrixAt(offset,matrix);
   const ratio=new THREE.Vector3().setFromMatrixScale(matrix).x/(width*.0028);
   assert.ok(Math.abs(ratio-(ref==='P6'?1.62:ref==='P4'||ref==='P5'?.76:1))<1e-6);
   offset+=count;
  }
  // Distinctive observed axial, ceramic-bank, and X1 positions are expected.
  const passiveRefs=['R6','R2','C41','C42','C43','C44','C45','C25','C-near-U3','C-at-WRAM','C32','C22','C-near-U5-left','C40','C37-row','C36-row','C35-row','C34-row','C33-row','C-near-P5-inner','C18','C17','C16','C15','C14','C20','C21','C-near-U2','C5','C4','R9','R7','R8','R13','R12','R11','R10','C2','X1','R-at-ram-a','R-at-ram-b','R5','R1','FC1','FC2'];
  assert.deepEqual(Object.keys(packageCounts).slice(21),passiveRefs);
  const passiveCentres=new Map();
  for(const ref of passiveRefs){
   const count=ref==='X1'?4:2;
   assert.equal(packageCounts[ref],count);
   passiveCentres.set(ref,joints.slice(offset,offset+count));
   const pitch=joints[offset].distanceTo(joints[offset+1]);
   assert.ok(pitch>.007&&pitch<.043,ref+' observed first terminal pair');
   offset+=count;
  }
  assert.equal(offset,joints.length);
  const [x1a,x1b,x1c,x1d]=passiveCentres.get('X1');
  assert.ok(Math.abs(x1a.x-x1b.x)<.003&&Math.abs(x1c.x-x1d.x)<.003);
  assert.ok(Math.abs(x1a.x-x1c.x)>.025,'separate X1 leads and strap anchors');
  for(const ref of ['C33-row','C34-row','C35-row','C36-row','C37-row']){
   const [a,b]=passiveCentres.get(ref);
   assert.ok(Math.abs(a.x-b.x)<.003&&Math.abs(a.z-b.z)>.008,ref+' fitted pair');
  }
  for(let i=0;i<joints.length;i++)for(let j=0;j<i;j++)
   assert.ok(joints[i].distanceToSquared(joints[j])>.005**2,'no duplicate or overlapping solder bodies');
  assert.equal(Math.abs(joints[0].x-joints[19].x)>.10,true);
  // Optical handedness: mounted orientation looks from the other edge.
  assert.equal(joints[0].x>joints[19].x,mounted);
 }
});
