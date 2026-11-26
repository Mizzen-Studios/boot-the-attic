import * as THREE from './vendor/three.module.js';
import {nesCpu07Components,nesCpu07Crop,nesCpu07Donor} from './nes-cpu07-component-data.mjs';

const expansion=nesCpu07Components.find(([id])=>id==='P2');

/** Factory lower shield, with the folded spring rim that grips the expansion socket.
 * Outline and folds are scene-scale estimates from an actual NES-001 disassembly.
 * Locate the hole from the CPU-07 donor dimensions and the installed orientation.
 */
export function buildNesLowerShield({parent,mesh,box,mat,width,depth,offsetZ,floor}){
 const [, ,px,py,pw,pd]=expansion;
 const [cw,ch,vw,vh]=nesCpu07Crop,[iw,ih]=nesCpu07Donor;
 const sx=width*cw/(vw*iw),sz=depth*ch/(vh*ih);
 const x=px*sx-width/2,z=depth/2-py*sz+offsetZ;
 const halfWidth=pw*sx*.53,halfDepth=pd*sz*.64;
 const edges=[x-halfWidth,x+halfWidth,z-halfDepth,z+halfDepth];
 const outline=[[-.321,-.194],[.186,-.194],[.215,-.171],[.238,-.171],[.238,.116],
  [.214,.122],[.214,.153],[-.295,.153],[-.295,.132],[-.321,.132]];
 const shape=new THREE.Shape();
 function polygon(path,points){
  for(const [i,[a,b]] of points.entries()){if(i)path.lineTo(a,-b);else path.moveTo(a,-b);}
  path.closePath();
 }
 polygon(shape,outline);
 const [left,right,back,front]=edges;
 const hole=new THREE.Path();
 polygon(hole,[[left,back],[left,front],[right,front],[right,back]]);
 shape.holes.push(hole);
 const steel=mat('#a5a6a0',{metalness:.40,roughness:.65});
 const group=new THREE.Group();group.name='nes-installed-lower-shield';
 parent.add(group);
 // Flush SHIELD plate around a true cutout, not a recess drawn over steel.
 const sheetY=floor+.007;
 const panel=mesh(new THREE.ExtrudeGeometry(shape,{depth:.004,bevelEnabled:false}),steel,0,sheetY,0,group);
 panel.rotation.x=-Math.PI/2;
 panel.name='nes-lower-shield-sheet';
 for(const sign of [-1,1]){
  const long=box(halfWidth*2,.012,.002,x,sheetY+.008,z+sign*halfDepth,steel,group);
  long.name='nes-expansion-aperture-fold';
  const short=box(.002,.012,halfDepth*2,x+sign*halfWidth,sheetY+.008,z,steel,group);
  short.name='nes-expansion-aperture-fold';
 }
 group.traverse(node=>{if(node.isMesh)node.raycast=()=>{};});
 return group;
}
