import * as THREE from './vendor/three.module.js';
import { addNesSwitchPopulation } from './room-nes-switch-fitted.mjs';
import { packed, ringLengths, ringsPerIsland, traceKeys } from './nes-switch-shape.mjs';

/** Detached NES-SW-02 exhibit with selectable component and solder faces. */
export function buildNesSwitchBoard({ parent, mat, mesh, box, floor, solderFace=true }) {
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
  // Solder face mirrors X. The component face is rotated 180° in its
  // plane so the front-panel mechanisms face the visitor.
  const transform = (x,y) => [(maxX/2-x)*scale,(maxY/2-y)*scale*(solderFace?1:-1)];
  const path = (points, target) => {
    points.forEach(([x,y],i)=>target[i?'lineTo':'moveTo'](...transform(x,y)));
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
  const plate=mesh(new THREE.ExtrudeGeometry(shape(0,16),{depth:thickness,bevelEnabled:false}),mat(solderFace?'#346445':'#89612e',{roughness:.74}),0,bottom,0,parent);
  plate.rotation.x=-Math.PI/2;
  plate.name='teardown-pcb';
  plate.userData.photoAspect=width/depth;
  plate.userData.referenceDrills=15;

  if(!solderFace){
    const holes=rings.slice(1,16).map(ring=>{
      const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
      const [x,y]=transform((Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2);
      return [x,-y];
    });
    const parts=addNesSwitchPopulation({parent,mat,mesh,box,holes,scale:Math.abs(holes[5][0]-holes[6][0])/353,top});
    return {plate,width,depth,top,parts};
  }
  const material=mat('#cab776',{roughness:.47,metalness:.36,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  if(traceKeys.length!==ringsPerIsland.length||new Set(traceKeys).size!==traceKeys.length)throw Error('Incomplete NES trace labels');
  let first=16;
  for(const [index,count] of ringsPerIsland.entries()){
    const island=mesh(new THREE.ShapeGeometry(shape(first,count)),material,0,top+.00015,0,parent);
    island.rotation.x=-Math.PI/2;
    island.castShadow=false;
    island.name='nes-switch-rear-copper';
    island.userData.copperRegion=traceKeys[index];
    island.raycast=()=>{};
    first+=count;
  }
  return {plate,width,depth,top,parts:new Map()};
}
