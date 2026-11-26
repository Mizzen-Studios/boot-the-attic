import * as THREE from './vendor/three.module.js';
import { c64ObservedCassetteTails } from './room-c64-cassette-tails-data.mjs';

// This is the visible colour contrast of copper under original mask. These
// short surfaces are lifted only to prevent z-fighting, not to claim depth.
export function addC64ObservedCassetteTails({width,depth,boardTop,layer,mat}) {
 const material=mat('#388565',{roughness:.62,metalness:.08});
 const positions=[],indices=[];
 for(const [,points] of c64ObservedCassetteTails) {
  const vertices=points.map(([u,v])=>new THREE.Vector2((u-.5)*width,(v-.5)*depth));
  const first=positions.length/3;
  for(const p of vertices) positions.push(p.x,0,p.y);
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(vertices,[])) {
   const [p,q,r]=[vertices[a],vertices[b],vertices[c]];
   const area=(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
   if(Math.abs(area)<1e-11)continue; // collinear sample points
   const ccw=area>0;
   indices.push(first+a,first+(ccw?c:b),first+(ccw?b:c));
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 const strip=new THREE.Mesh(geometry,material);
 strip.name='teardown-c64-observed-cassette-tails';
 strip.position.y=boardTop+.00017;
 strip.castShadow=strip.receiveShadow=false;
 strip.raycast=()=>{};
 strip.userData.observedFragments=c64ObservedCassetteTails.length;
 layer.add(strip);
 return strip;
}
