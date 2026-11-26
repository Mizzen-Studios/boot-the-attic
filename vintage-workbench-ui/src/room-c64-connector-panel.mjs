import * as THREE from './vendor/three.module.js';
import { c64ReplicaPlacements } from './room-c64-replica-data.mjs';

const openings=[
 ['CN7',.11,.206,'round'],
 ['SW1',.215,.267,'rect'],
 ['CN8',.29,.393,'rect'],
 ['CN9',.437,.54,'rect'],
];
const joystickTopScrews=[.301,.402,.415,.566];
// Approximate board-frame normalization of the visible brass/silver heads
// at the rear right of the installed WG A 47284 reference.
const retainingScrews=[.963,.983];

export function addC64ConnectorPanel({width,depth,boardTop,parent,mesh,box,cylinder,mat}){
 const panel=new THREE.Group();
 panel.name='c64-connector-panel-251095-01';
 panel.position.y=boardTop;
 parent.add(panel);
 const x=u=>(u-.5)*width,z=v=>(v-.5)*depth;
 const dark=mat('#343536',{metalness:.37,roughness:.68});
 const dull=mat('#a6a597',{metalness:.62,roughness:.52});
 const brass=mat('#9e8a50',{metalness:.68,roughness:.48});
 const slot=mat('#4a4436',{roughness:.77});
 const height=.036, thickness=width*.0034;
 const shape=new THREE.Shape();
 shape.moveTo(z(.039),0);shape.lineTo(z(.623),0);shape.lineTo(z(.623),height);
 shape.lineTo(z(.039),height);shape.closePath();
 for(const [ref,front,back,kind] of openings){
  const hole=new THREE.Path();
  const fitted=c64ReplicaPlacements.find(([name])=>name===ref);
  const centre=z(fitted[5][1]);
  const openingHeight=ref==='SW1'?.011:.019;
  if(kind==='round'){
   hole.absellipse(centre,.017,(z(back)-z(front))/2,openingHeight/2,0,2*Math.PI,true);
  }else{
   const y0=.017-openingHeight/2,y1=.017+openingHeight/2;
   hole.moveTo(z(front),y0);hole.lineTo(z(front),y1);hole.lineTo(z(back),y1);
   hole.lineTo(z(back),y0);hole.closePath();
  }
  shape.holes.push(hole);
 }
 const flange=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:12}),
  dark,x(.991),0,0,panel);
 flange.rotation.y=-Math.PI/2;
 flange.name='c64-panel-open-flange';
 // Folded base visible behind the two mounting heads near the rear edge.
 box(width*.055,.002,depth*.051,x(.97),.001,z(.049),dull,panel).name='c64-panel-rear-fold';
 const screw=(name,u,v,y,metal,r)=>{
  const s=new THREE.Group();s.name=name;s.position.set(x(u),y,z(v));panel.add(s);
  cylinder(r,r*.35,0,0,0,metal,s);
  for(let i=0;i<2;i++){
   const cross=box(r*1.26,.00022,r*.18,0,r*.19,0,slot,s);
   cross.rotation.y=i*Math.PI/2+.28;
  }
 };
 retainingScrews.forEach((u,i)=>screw('c64-panel-retainer-'+(i+1),u,.055,.0026,i?dull:brass,width*.0049));
 joystickTopScrews.forEach((v,i)=>screw('c64-DE9-upper-fastener-'+(i+1),.973,v,.027,brass,width*.00345));
 panel.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return panel;
}
