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

export function addC64ConnectorPanel({width,depth,boardTop,parent,mesh,box,cylinder,mat,teardownChip}){
 const panel=new THREE.Group();
 panel.name='c64-connector-panel-251095-01';
 panel.position.y=boardTop;
 parent.add(panel);
 // Optional registry (Map id -> {body,backing,label,info}). CN7/SW1/CN8/CN9
 // are not registered here; they come from c64ReplicaPlacements.
 const pending=[];
 const register=(id,body,backing,label,info)=>{
  if(!teardownChip||teardownChip.has(id))return;
  for(const entry of teardownChip.values())if(entry?.body===body)return;
  pending.push({id,body,backing,label,info});
 };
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
 const bracket=new THREE.Group();
 bracket.name='c64-panel-bracket';
 panel.add(bracket);
 const flange=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:12}),
  dark,x(.991),0,0,bracket);
 flange.rotation.y=-Math.PI/2;
 flange.name='c64-panel-open-flange';
 // Folded base visible behind the two mounting heads near the rear edge.
 box(width*.055,.002,depth*.051,x(.97),.001,z(.049),dull,bracket).name='c64-panel-rear-fold';
 register('c64-panel-251095-01-bracket',bracket,flange,'Connector panel bracket 251095-01',
  'Sheet-metal flange with the CN7, SW1, CN8 and CN9 openings and a rear fold.');
 const screw=(id,name,u,v,y,metal,r,label,info)=>{
  const s=new THREE.Group();s.name=name;s.position.set(x(u),y,z(v));panel.add(s);
  const head=cylinder(r,r*.35,0,0,0,metal,s);
  for(let i=0;i<2;i++){
   const cross=box(r*1.26,.00022,r*.18,0,r*.19,0,slot,s);
   cross.rotation.y=i*Math.PI/2+.28;
  }
  register(id,s,head,label,info);
 };
 retainingScrews.forEach((u,i)=>screw('c64-panel-retainer-'+(i+1),'c64-panel-retainer-'+(i+1),u,.055,.0026,i?dull:brass,width*.0049,
  'Panel retaining screw '+(i+1),'Slotted screw head at the rear right of the connector panel.'));
 joystickTopScrews.forEach((v,i)=>screw('c64-DE9-upper-fastener-'+(i+1),'c64-DE9-upper-fastener-'+(i+1),.973,v,.027,brass,width*.00345,
  'DE9 upper fastener '+(i+1),'Brass fastener head on the upper edge of the panel beside the joystick openings.'));
 panel.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 // Restore exactly one raycast surface per registered part.
 for(const {id,body,backing,label,info} of pending){
  backing.raycast=Object.getPrototypeOf(backing).raycast;
  if(!backing.userData.teardownChip)backing.userData.teardownChip=id;
  // The real body is tagged only when it is a distinct Object3D used by no other registered part.
  const refs=[...pending,...teardownChip.values()].filter(e=>e&&(e.body===body||e.backing===body)).length;
  if(body!==backing&&body.isObject3D&&!body.userData.teardownChip&&refs===1)body.userData.teardownChip=id;
  teardownChip.set(id,{body,backing,label,info});
 }
 return panel;
}
