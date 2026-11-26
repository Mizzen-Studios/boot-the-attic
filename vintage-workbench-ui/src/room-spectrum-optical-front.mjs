import * as THREE from './vendor/three.module.js';
import { spectrumIssue4bOpticalFront } from './spectrum-issue4b-optical-front-data.mjs';

export function decodeSpectrumOpticalFront(study = spectrumIssue4bOpticalFront) {
 const { width, height, rle } = study;
 if (!Number.isInteger(width) || !Number.isInteger(height) ||
     width < 1 || height < 1 || width > 2048 || height > 2048) throw new Error('Invalid Spectrum optical size');
 const rgba = new Uint8Array(width * height * 4);
 rgba.fill(255);
 const bytes = atob(rle);
 let start = 0;
 for (let i = 0; i < bytes.length;) {
  let byte, word = 0, shift = 0;
  do {
   if (i === bytes.length || shift > 21) throw new Error('Truncated Spectrum optical run');
   byte = bytes.charCodeAt(i++);
   word |= (byte & 127) << shift;
   shift += 7;
  } while (byte & 128);
  const n = word >>> 1, stop = start + n;
  if (!n || stop > width * height) throw new Error('Invalid Spectrum optical run');
  if (!(word & 1)) for (let pixel = start; pixel < stop; pixel++) rgba[pixel * 4 + 3] = 0;
  start = stop;
 }
 if (start !== width * height) throw new Error('Incomplete Spectrum optical map');
 return { width, height, rgba };
}

/** Apparent track silhouettes, registered to the same photo frame as the 3D fitted bodies. */
export function addSpectrumOpticalFront({ width, depth, plate, parent, mesh, mat }) {
 const shape = plate?.geometry?.parameters?.shapes;
 if (!shape?.extractPoints || ![width, depth].every(n => Number.isFinite(n) && n > 0)) return null;
 const g = new THREE.ShapeGeometry(shape, 12);
 const p = g.attributes.position, uv = g.attributes.uv;
 for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / width + .5, .5 - p.getY(i) / depth);
 const data = decodeSpectrumOpticalFront();
 const map = new THREE.DataTexture(data.rgba, data.width, data.height);
 map.magFilter = map.minFilter = THREE.LinearFilter;
 map.needsUpdate = true;
 const material = mat('#8d9273', { map, alphaTest: .43, roughness: .76, metalness: .06 });
 material.addEventListener('dispose', () => map.dispose());
 // Below separately reviewed geometry, but above the plate.
 const layer = mesh(g, material, plate.position.x,
   plate.position.y + plate.geometry.parameters.options.depth + .00006, plate.position.z, parent);
 layer.rotation.copy(plate.rotation);
 layer.name = 'teardown-spectrum-front-optical';
 layer.castShadow = layer.receiveShadow = false;
 layer.raycast = () => {};
 layer.userData = { apparentRegions: spectrumIssue4bOpticalFront.regions, noVerifiedNetlist: true };
 return layer;
}
