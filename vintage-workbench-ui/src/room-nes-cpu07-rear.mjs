import * as THREE from './vendor/three.module.js';
import {addNesCpu07SolderJoints} from './room-nes-cpu07-solder-joints.mjs';
import { addNesCpu07OpticalSurface } from './room-nes-cpu07-optical-surface.mjs';
import { packedRings, uvScale, componentSha256, solderSha256 } from './nes-cpu07-rear-paths.mjs';

const COMPONENT_SOURCE='https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg';
const COPPER_OFFSET=.00015;
const eps=1e-12;

const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function onSegment(a,b,p){
  return Math.abs(cross(a,b,p))<=eps
    && p.x>=Math.min(a.x,b.x)-eps && p.x<=Math.max(a.x,b.x)+eps
    && p.y>=Math.min(a.y,b.y)-eps && p.y<=Math.max(a.y,b.y)+eps;
}
function edges(ring){
  return ring.map((a,i)=>[a,ring[(i+1)%ring.length]]);
}
function intersects([a,b],[c,d]){
  const p=cross(a,b,c),q=cross(a,b,d),r=cross(c,d,a),s=cross(c,d,b);
  if(((p>eps&&q< -eps)||(p< -eps&&q>eps))&&((r>eps&&s< -eps)||(r< -eps&&s>eps)))return true;
  return onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b);
}
// Returns -1 on the boundary, 0 outside, 1 strictly inside.
function location(p,segments){
  let inside=false;
  for(const [a,b] of segments){
    if(onSegment(a,b,p))return -1;
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside?1:0;
}
function unsplit(ring){
  // Three sometimes returns a duplicated closing vertex from Shape.getPoints.
  return ring.at(-1)?.equals(ring[0])?ring.slice(0,-1):ring;
}

/** Build the traces in exactly the same plane as the existing proxy geometry.
 * Out of bounds, crossing an edge/hole, invalid, or unexpected route -> no view.
 */
export function fitNesCpu07RearGeometry({shape,width,depth,rings=packedRings}){
  if(!shape?.extractPoints||![width,depth].every(v=>Number.isFinite(v)&&v>0))return null;
  const {shape:outer,holes}=shape.extractPoints(12);
  const outerEdges=edges(unsplit(outer)),holeEdges=holes.map(h=>edges(unsplit(h))),boundary=[...outerEdges,...holeEdges.flat()];
  const ids=['A','B','C','D','E','F','G','H','N1','N2','N3','N4','E1','E2','E3'];
  if(Object.keys(rings??{}).length!==ids.length)return null;
  const xyz=[],idx=[],coverage=[],prepared=[];
  for(const id of ids){
    const encoded=rings[id];
    if(!Array.isArray(encoded)||encoded.length<3||encoded.length>128
       ||!encoded.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isSafeInteger(v)&&v>0&&v<uvScale)))return null;
    const ring=encoded.map(([x,y])=>new THREE.Vector2((x/uvScale-.5)*width,(.5-y/uvScale)*depth));
    const segments=edges(ring);
    if(ring.some(p=>location(p,outerEdges)!==1||holeEdges.some(h=>location(p,h)!==0))
       ||segments.some(e=>boundary.some(f=>intersects(e,f)))
       // Also exclude a hole wholly covered by a polygon with no edge crossing.
       ||holes.some(h=>location(h[0],segments)!==0)
       ||segments.some((edge,i)=>edge[0].equals(edge[1])||segments.some((other,j)=>
         j>i+1&&!(i===0&&j===segments.length-1)&&intersects(edge,other)))
       ||prepared.some(({points,lines})=>location(points[0],segments)!==0||location(ring[0],lines)!==0
          ||segments.some(e=>lines.some(f=>intersects(e,f)))))return null;
    const triangles=THREE.ShapeUtils.triangulateShape(ring,[]);
    if(triangles.length===0)return null;
    let renderedArea=0;
    const base=xyz.length/3,firstIndex=idx.length;
    for(const p of ring)xyz.push(p.x,p.y,0);
    for(const triangle of triangles){
      const [a,b,c]=triangle;
      const signed=cross(ring[a],ring[b],ring[c]);
      renderedArea+=Math.abs(signed)/2;
      idx.push(base+a,base+(signed>0?b:c),base+(signed>0?c:b));
    }
    const polygonArea=Math.abs(THREE.ShapeUtils.area(ring));
    if(!(polygonArea>eps)||Math.abs(renderedArea-polygonArea)>Math.max(eps,polygonArea*1e-8))return null;
    prepared.push({points:ring,lines:segments});
    coverage.push({id,firstIndex,indexCount:idx.length-firstIndex});
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  geometry.userData.observedCopperSpans=coverage;
  return geometry;
}

/** Turn over a copy of the display laminate, not the in-case hardware.
 * No second face is invented. Photo UVs are already reflected into the front
 * coordinates; rotating about board Z turns FRONT down without reversing Z.
 */
export function buildNesCpu07RearView({sourceView,parent,mesh,mat,floor,mounted=false}){
  if(sourceView?.photo?.key!=='nes'||sourceView.photo.source!==COMPONENT_SOURCE)return null;
  const {surface,width,depth}=sourceView;
  const proxy=surface?.geometry?.parameters;
  const thickness=proxy?.options?.depth;
  if(!Number.isFinite(thickness)||thickness<=0||!Number.isFinite(floor))return null;
  const geometry=fitNesCpu07RearGeometry({shape:proxy.shapes,width,depth});
  if(!geometry)return null;
  parent.name=mounted?'nes-cpu07-mounted-laminate':'nes-cpu07-rear-display';
  // A detached local turn flips X. The installed donor instead flips Z:
  // the cartridge socket and RF can stay at the back and on the right.
  if(mounted)parent.rotation.x=Math.PI;
  else parent.rotation.z=Math.PI;
  parent.position.y=floor+thickness;
  const plate=mesh(surface.geometry.clone(),surface.material,0,0,0,parent);
  plate.rotation.copy(surface.rotation);
  plate.name='teardown-pcb';
  plate.userData.photoAspect=width/depth;
  plate.userData.displayLaminate=mounted?'Scene-scale installed CPU-07, solder face up':'Existing proxy, turned over; not mounted orientation';
  addNesCpu07OpticalSurface({face:'rear',plate,width,depth,parent,mesh,mat});
  addNesCpu07SolderJoints({parent,mat,width,depth});
  const copper=mesh(geometry,mat('#c9a25f',{roughness:.52,metalness:.31,side:THREE.BackSide}),0,-COPPER_OFFSET,0,parent);
  copper.rotation.copy(plate.rotation);
  copper.castShadow=false;
  copper.name='nes-cpu07-observed-rear-copper';
  copper.userData.componentSha256=componentSha256;
  copper.userData.solderSha256=solderSha256;
  copper.raycast=()=>{};
  return {plate,width,depth,top:-COPPER_OFFSET};
}
