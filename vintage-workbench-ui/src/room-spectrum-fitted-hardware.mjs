import * as THREE from './vendor/three.module.js';

// Component-side landmarks in the same 960 × 578 frame as the other Issue 4B parts.
const heatSink = [
 [300,29],[456,28],[456,43],[458,51],[463,56],[472,59],[481,56],[487,50],[488,28],
 [662,27],[662,32],[789,31],[789,121],[659,121],[659,164],[488,165],
 [488,158],[457,158],[457,165],[299,165],
];

export function addSpectrumFittedHardware({width,depth,boardTop,parent,box,cylinder,mesh,mat,batch}) {
 const group = new THREE.Group();
 group.name='spectrum-issue4b-fitted-hardware';
 parent.add(group);
 const unit=Math.min(width,depth), w=n=>n/960*width, d=n=>n/578*depth;
 const x=n=>w(n-480), z=n=>d(n-289);
 const metal=mat('#bfc1bf',{metalness:.49,roughness:.49});
 const contacts=mat('#aaa79b',{metalness:.48,roughness:.41});
 const plastic=mat('#1c1d1b',{roughness:.69});
 const grille=mat('#383835',{roughness:.85});
 const localBox=(px,pz,bw,bd,height,lift,material)=>box(w(bw),height,d(bd),x(px),boardTop+lift+height/2,z(pz),material,group);
 const localCylinder=(u,v,r,h,lift,m)=>cylinder(w(r),h,x(u),boardTop+lift+h/2,z(v),m,group);

 const shape = new THREE.Shape();
 heatSink.forEach(([u,v],i)=>shape[i?'lineTo':'moveTo'](x(u),-z(v)));
 shape.closePath();
 const metalY=unit*.062, gauge=unit*.0045;
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:gauge,bevelEnabled:false}),metal,0,boardTop+metalY,0,group);
 plate.rotation.x=-Math.PI/2;
 plate.name='spectrum-fitted-heatsink-outline';
 // One visible folded end and screw at the regulator end; no imaginary fins/underside.
 localBox(789,76,4,89,metalY,0,metal);
 localBox(803,106,26,32,gauge,unit*.018,metal);
 localCylinder(811,108,9,unit*.005,unit*.030,contacts);
 localBox(811,108,10,1.5,unit*.0018,unit*.035,grille).rotation.y=Math.PI/3;

 for(const [id,px,pz,bw,bd,pins] of [
  ['kb1',202,316,72,16,5],
  ['kb2',750,375,105,20,8],
 ]){
  const h=unit*.029;
  const slot = new THREE.Group();
  slot.name='spectrum-fitted-'+id;
  slot.userData.contactCount=pins;
  group.add(slot);
  // Keep the recessed bottom and contacts separate from the two molded lips.
  const add=(cx,cz,ww,dd,hh,lift,m)=>box(w(ww),hh,d(dd),x(cx),boardTop+lift+hh/2,z(cz),m,slot);
  add(px,pz,bw,bd,h*.35,0,plastic);
  for(const sign of [-1,1]){
   add(px,pz+sign*bd*.38,bw,bd*.22,h,0,plastic);
   add(px+sign*bw*.47,pz,bw*.06,bd*.62,h,0,plastic);
  }
  for(let i=0;i<pins;i++){
   add(px+((i+.5)/pins-.5)*bw*.84,pz,bw*.39/pins,bd*.29,h*.15,h*.35,contacts);
  }
  batch(slot);
 }

 // Two visibly fitted stand-up links beside KB2. No names or electrical nets inferred.
 // Only the exposed portion of the cassette socket is visible beside the RF can.
 const cassette = new THREE.Group();
 cassette.name='spectrum-fitted-cassette-socket';
 group.add(cassette);
 const bezel=cylinder(w(12),d(19),x(289),boardTop+unit*.026,z(33),plastic,cassette);
 bezel.rotation.x=Math.PI/2;
 for(const v of [53,68]){
  box(w(24),unit*.006,d(9),x(286),boardTop+unit*.031,z(v),contacts,cassette);
 }
 batch(cassette);

 const wires=new THREE.Group();
 wires.name='spectrum-fitted-kb2-wire-links';
 group.add(wires);
 for(const [u,v0,v1] of [[826,398,432],[855,402,432]]){
  const r=unit*.0019;
  const path=new THREE.CurvePath();
  const pt=(v,lift)=>new THREE.Vector3(x(u),boardTop+unit*lift,z(v));
  const corners=[pt(v0,.001),pt(v0+3,.016),pt(v1-3,.016),pt(v1,.001)];
  for(let i=1;i<corners.length;i++)path.add(new THREE.LineCurve3(corners[i-1],corners[i]));
  mesh(new THREE.TubeGeometry(path,12,r,6,false),contacts,0,0,0,wires);
 }
 batch(wires);

 const speaker=new THREE.Group();
 speaker.name='spectrum-fitted-speaker';
 group.add(speaker);
 const disc=(radius,h,lift,m)=>cylinder(w(radius),unit*h,x(807),boardTop+unit*(lift+h/2),z(477),m,speaker);
 disc(50,.008,0,contacts);
 disc(47,.063,.008,plastic);
 disc(30,.007,.071,grille);
 disc(22,.003,.078,mat('#9c8851',{metalness:.21,roughness:.71}));
 for(const [u,v] of [[848,457],[854,483]]){
  cylinder(w(3.5),unit*.009,x(u),boardTop+unit*.066,z(v),contacts,speaker);
 }
 batch(speaker);
 group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return group;
}
