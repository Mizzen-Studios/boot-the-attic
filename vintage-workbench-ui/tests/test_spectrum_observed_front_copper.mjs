import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';
import { batchInertHardware } from "../src/loft-assets.js";
import { spectrumObservedCopper as fanout } from '../src/room-spectrum-front-copper-data.mjs';
import { spectrumPhotoTrunk as trunk } from '../src/room-spectrum-photo-trunk-data.mjs';

const boardTop=.032, width=.87, depth=width*578/960;
const label='teardown-spectrum-observed-ic6-front';
const mat=(color,p={})=>new THREE.MeshStandardMaterial({color,...p});
const mesh=(g,m,x,y,z,p)=>{
 const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;
};
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
const originalChipIds=['cpu','ula','lowram','highram','rom'];
const passiveChipId=/^spectrum-passive-opt-\d{3}$/;
function assertChipIds(chips){
 for(const id of originalChipIds)assert(chips.has(id),id+' must stay registered');
 const extra=[...chips.keys()].filter(id=>!originalChipIds.includes(id));
 assert.equal(extra.filter(id=>passiveChipId.test(id)).length,120);
 assert.equal(extra.filter(id=>!passiveChipId.test(id)).length,15);
 assert.equal(chips.size,140);
}

function makeBoard(key){
 const parent=new THREE.Group();
 const result=buildBoardMesh({key,regions:BOARD_PHOTOS[key][0].regions,width,depth,boardTop,
  parent,mesh,box,cylinder,mat,materials:new Set(),batch:batchInertHardware,floor:0});
 parent.updateMatrixWorld(true);
 return {...result,parent};
}

for(const [study,name,count] of [[fanout,label,3],[trunk,'teardown-spectrum-observed-front-trunk',9]])
test('renders '+count+' observed Spectrum front segments as one named noninteractive mesh',()=>{
 const {plate,parent,chips}=makeBoard('spectrum');
 const object=parent.getObjectByName(name);
 assert(object?.isMesh); assert.equal(object.userData.observedCopperSegments,count);
 assert.equal(object.castShadow,false); assert.equal(object.receiveShadow,false);
 assertChipIds(chips);
 assert(study.holdoutErrorsPx?.every(e=>e<=2)??study.previewComparisonPixelCorrelation>.90);
 const position=object.geometry.getAttribute('position');
 const normals=object.geometry.getAttribute('normal');
 const indices=object.geometry.getIndex();
 const point=(i)=>new THREE.Vector3().fromBufferAttribute(position,i).add(object.position);
 let area=0;
 function visibleOnLaminate(p){
  assert(p.y>boardTop && p.y<boardTop+.001);
  const ray=new THREE.Raycaster(new THREE.Vector3(p.x,1,p.z),new THREE.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(object,false).length,0,'Copper must not intercept click');
  // Invisible RAM learning region is not an occluding renderable object.
  const hits=ray.intersectObject(parent,true).filter(h=>h.object.material?.visible!==false);
  assert.equal(hits[0]?.object.uuid,plate.uuid,'Copper must lie over exposed board, not a package or a hole');
 }
 for(let i=0;i<indices.count;i+=3){
  const ids=[indices.getX(i),indices.getX(i+1),indices.getX(i+2)];
  for(const id of ids)assert(normals.getY(id)>.999);
  const [a,b,c]=ids.map(point);
  visibleOnLaminate(a.clone().add(b).add(c).divideScalar(3));
  const n=b.clone().sub(a).cross(c.clone().sub(a));assert(n.y>0);area+=n.y/2;
 }
 for(let i=0;i<position.count;i++)visibleOnLaminate(point(i));
 let photoArea=0;
 for(const [,ring] of study.segmentsPx){
  photoArea+=Math.abs(ring.reduce((s,p,j)=>{const q=ring[(j+1)%ring.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2);
 }
 assert(Math.abs(area/(photoArea*width*depth/(960*578))-1)<.0001);
});

test('does not add a Spectrum trace mesh to other teardown boards',()=>{
 for(const key of ['nes','gameboy','c64','dos','atari','atari2600']){
  const {parent}=makeBoard(key);
  assert.equal(parent.getObjectByName(label),undefined);
 }
});
