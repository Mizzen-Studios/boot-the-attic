import * as THREE from './vendor/three.module.js';
import { atari2600Rev16ObservedRear } from './room-atari2600-rear-tracks-data.mjs';

const disclosure='Five original Rev. 16 rear copper spans are recorded. The mounted exhibit does not expose the underside.';
const source='https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg';
const hiddenReason='Opaque lower-case floor; no underside inspection mode';

export const atari2600RearEvidence=Object.freeze({source, disclosure, hiddenReason});

export function addAtari2600ObservedRearTracks({width,depth,boardBottom,parent,mat}){
  // The depth is the existing rendered laminate's underside, not a claimed
  // physical measurement. Offset only to prevent layer z-fighting.
  const offset=Math.min(width,depth)*1e-5;
  const group=new THREE.Group();
  group.name='atari2600-rev16-observed-rear-tracks';
  group.position.y=boardBottom-offset;
  group.visible=false;
  group.userData.atari2600RearEvidence=atari2600RearEvidence;
  parent.add(group);
  const metal=mat('#b88c51',{metalness:.52,roughness:.47});
  for(const {id,points,triangles} of atari2600Rev16ObservedRear){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(
      points.flatMap(([u,v])=>[(u-.5)*width,0,(v-.5)*depth]),3));
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    const trace=new THREE.Mesh(geometry,metal);
    trace.name='atari2600-rev16-rear-copper-'+id;
    trace.raycast=()=>{};
    group.add(trace);
  }
  return group;
}
