import * as THREE from './vendor/three.module.js';
import { packed, ringLengths, ringsPerIsland, traceKeys } from './nes-switch-shape.mjs';

/** Optical preview of the detached NES-SW-02 board, with its solder face up. */
export function buildNesSwitchBoard({ parent, mat, mesh, box, floor }) {
  const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
  const data = new DataView(bytes.buffer);
  let offset = 0;
  const rings = ringLengths.map(length => Array.from({ length }, () => {
    const x = data.getInt16(offset, true), y = data.getInt16(offset + 2, true);
    offset += 4;
    return [x, y];
  }));
  if (offset !== bytes.length) throw Error('Incomplete NES switch reference');
  const width = .22;
  const [maxX,maxY] = rings[0].reduce(([w,h],[x,y])=>[Math.max(w,x),Math.max(h,y)],[0,0]);
  const scale = width/maxX,depth = maxY*scale,thickness=320*scale;
  // Turn the actual back copper toward the viewer. CAD X and Z are in the
  // component-face frame; the viewing orientation mirrors CAD X.
  const path = (points, target) => {
    points.forEach(([x,y],i)=>target[i?'lineTo':'moveTo']((maxX/2-x)*scale,(maxY/2-y)*scale));
    target.closePath();
    return target;
  };
  const shape = (first, count) => {
    const value = path(rings[first],new THREE.Shape());
    for(let i=1;i<count;i++)value.holes.push(path(rings[first+i],new THREE.Path()));
    return value;
  };
  // These are an exhibit cradle on the case floor, not claimed factory mounts.
  const support=.018,bottom=floor+support,top=bottom+thickness;
  const stand=mat('#25282d',{roughness:.84});
  for(const x of [-width*.25,width*.25])box(.022,support,depth*.66,x,floor+support/2,0,stand,parent).name='nes-switch-display-cradle';
  const plate=mesh(new THREE.ExtrudeGeometry(shape(0,16),{depth:thickness,bevelEnabled:false}),mat('#89612e',{roughness:.74}),0,bottom,0,parent);
  plate.rotation.x=-Math.PI/2;
  plate.name='teardown-pcb';
  plate.userData.photoAspect=width/depth;
  plate.userData.referenceDrills=15;

  const material=mat('#cab776',{roughness:.47,metalness:.36,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const highlighted=mat('#ffe192',{emissive:'#8b4f0c',emissiveIntensity:.6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const traces=new Map();
  if(traceKeys.length!==ringsPerIsland.length||new Set(traceKeys).size!==traceKeys.length)throw Error('Incomplete NES trace labels');
  let first=16;
  for(const [index,count] of ringsPerIsland.entries()){
    const key=traceKeys[index];
    const island=mesh(new THREE.ShapeGeometry(shape(first,count)),material,0,top+.00015,0,parent);
    island.rotation.x=-Math.PI/2;
    island.castShadow=false;
    island.name='nes-switch-rear-copper';
    island.userData.teardownChip=key;
    const backing=mesh(island.geometry,highlighted,0,top+.00030,0,parent);
    backing.rotation.x=island.rotation.x;backing.visible=false;
    backing.castShadow=false;backing.receiveShadow=false;backing.raycast=()=>{};
    traces.set(key,{body:island,backing});
    first+=count;
  }
  return {plate,width,depth,top,traces};
}
