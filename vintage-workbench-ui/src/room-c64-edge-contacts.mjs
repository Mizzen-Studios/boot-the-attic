// The WG A 47284 donor's independently checked contact interiors. This is a
// visual surface offset, not a claim about plating thickness or composition.
import * as THREE from './vendor/three.module.js';
import { c64ObservedTopContacts } from './room-c64-edge-contacts-data.mjs';

const SURFACE_OFFSET = 0.00012;

export function addC64ObservedTopContacts({width, depth, boardTop, mesh, materials, parent}) {
 const result = [];
 for (const [row, finish, contacts] of c64ObservedTopContacts) {
  const position=[], indices=[];
  for (const [, outline] of contacts) {
   const index = position.length / 3;
   for (const [u,v] of outline) position.push((u-.5)*width, 0, (v-.5)*depth);
   indices.push(index,index+2,index+1,index,index+3,index+2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const object = mesh(geometry, materials[finish], 0, boardTop+SURFACE_OFFSET, 0, parent);
  object.name = 'teardown-c64-observed-top-'+row.toLowerCase();
  object.userData.observedTopContactCount = contacts.length;
  object.castShadow = object.receiveShadow = false;
  // Keep original learning hit areas unchanged.
  object.raycast = () => {};
  result.push(object);
 }
 return result;
}
