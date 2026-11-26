import * as THREE from './vendor/three.module.js';
import { spectrumObservedCopper } from './room-spectrum-front-copper-data.mjs';

// Static observed silhouettes between the chip and the fitted passives.
// The surface separation avoids z-fighting; it makes no thickness claim.
const SURFACE_OFFSET = .00012;

export function addSpectrumObservedFrontCopper({width,depth,boardTop,parent,mesh,material,study=spectrumObservedCopper,name="teardown-spectrum-observed-ic6-front"}) {
 const [pxW,pxH] = study.previewFramePx;
 const positions=[], indices=[];
 for(const [,ring] of study.segmentsPx){
  const polygon = ring.map(([x,z])=>new THREE.Vector2(Math.fround((x/pxW-.5)*width),Math.fround((z/pxH-.5)*depth)));
  const count=positions.length/3;
  for(const {x,y} of polygon)positions.push(x,0,y);
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(polygon,[])){
   const p=polygon[a],q=polygon[b],r=polygon[c];
   const cross=(q.y-p.y)*(r.x-p.x)-(q.x-p.x)*(r.y-p.y);
   if(cross>0)indices.push(count+a,count+b,count+c);
   else if(cross<0)indices.push(count+a,count+c,count+b);
  }
 }
 const geom=new THREE.BufferGeometry();
 geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geom.setIndex(indices);
 geom.computeVertexNormals();
 const object=mesh(geom,material,0,boardTop+SURFACE_OFFSET,0,parent);
 object.name=name;
 object.userData.observedCopperSegments=study.segmentsPx.length;
 object.castShadow=object.receiveShadow=false;
 object.raycast=()=>{};
 return object;
}
