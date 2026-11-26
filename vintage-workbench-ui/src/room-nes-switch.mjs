import * as THREE from './vendor/three.module.js';
import { addNesSwitchPopulation } from './room-nes-switch-fitted.mjs';
import { packed, ringLengths, ringsPerIsland, traceKeys } from './nes-switch-shape.mjs';

/** Original-drill NES-SW-02 with installed component side and detached solder face. */
export function buildNesSwitchBoard({ parent, mat, mesh, box, floor, solderFace=true, mounted=false }) {
  if(mounted&&solderFace)throw Error('NES power/reset solder face is a detached study');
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
  const support=mounted?.024:.018,bottom=floor+support,top=bottom+thickness;
  const stand=mat('#25282d',{roughness:.84});
  if(!mounted)for(const x of [-width*.25,width*.25])box(.022,support,depth*.66,x,floor+support/2,0,stand,parent).name='nes-switch-display-cradle';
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
    const photoScale=Math.abs(holes[5][0]-holes[6][0])/353;
    const parts=addNesSwitchPopulation({parent,mat,mesh,box,holes,scale:photoScale,top});
    if(!mounted)return {plate,width,depth,top,parts};
    // The scene front button axes are x=-.250 and x=-.130. Align the two
    // optical switch anchors instead of moving the fitted board by eye.
    const midpoint=(a,b)=>holes[a].map((n,i)=>(n+holes[b][i])*.5);
    const [powerX,powerZ]=midpoint(11,12),[resetX,resetZ]=midpoint(9,10);
    const sx=.120/(resetX-powerX),sz=.87;
    parent.position.set(-.250-powerX*sx,0,.199);
    parent.scale.set(sx,1,sz);
    // A wide post ends at the laminate. The narrower pin runs through the
    // two original bracket holes to meet the separate metal bracket above.
    for(const [x,z] of holes.slice(5,7)){
      mesh(new THREE.CylinderGeometry(.008,.008,support,10),stand,x,floor+support/2,z,parent).name='nes-switch-mount-boss';
      const pinHeight=thickness+.010;
      mesh(new THREE.CylinderGeometry(.0018,.0018,pinHeight,8),stand,x,bottom+pinHeight/2,z,parent).name='nes-switch-mount-pin';
    }
    // Keep the approximate mechanical link below the rim, aimed at each
    // front-panel cap. Link extent is bounded by the scene's inside wall.
    const plungerTip=photoScale*(38+106*.87+11);
    const stop=(.241-parent.position.z)/sz;
    const link=mat('#673c32',{roughness:.78});
    for(const [x,z] of [[powerX,powerZ],[resetX,resetZ]]){
      const from=z+plungerTip-.002,length=stop-from;
      box(.008,.007,length,x,top+.007,from+length/2,link,parent).name='nes-switch-button-link';
    }
    plate.userData.installedSwitchBoard=true;
    return {plate,width:width*sx,depth:depth*sz,top,parts};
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
