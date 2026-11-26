import * as THREE from './vendor/three.module.js';

// Representative standard logic assembly, from Tandon drawing 180010 Rev K,
// printed B-3. Reference coordinates are the 950-wide component-side
// survey; rotate it 180° so the drive's front panel is at positive Z.
// Small package/lead dimensions are scene approximations, not a CAD footprint.
const outline=[[8,7],[941,7],[941,535],[925,535],[925,616],[941,616],
 [941,1016],[729,1016],[729,956],[359,956],[359,889],[325,889],
 [325,950],[310,958],[31,958],[22,950],[22,892],[8,892],[8,615],[24,615],[24,536],[8,536]];
const dipRows=[
 ['3A',418,130,116,16],['4A',688,130,119,16],
 ['2B',316,305,115,16],['3B',454,305,116,16],['4B',622,305,116,16],['5B',775,305,63,8],
 ['2C',305,429,66,8],['3C',464,429,133,18],['4C',621,429,117,16],['5C',789,429,115,16],
 ['3D',461,553,116,16],['4D',663,553,67,8],['5D',780,553,120,16],
 ['1E',149,683,129,14],['2E',314,683,118,16],['3E',454,683,115,16],
 ['4E2',689,683,64,8],['5E',806,683,130,18],
 ['1F',142,807,115,16],['2F',325,807,132,18],['4F',632,810,116,16],
];
// Discrete placement observations. The broad inventory does not infer
// fitted types/values through the variant table where a mark is ambiguous.
const axialBank=[
 [91,129],[108,129],[125,129],[142,129],[159,129],[176,129],[193,129],[210,129],[227,129],[245,129],[263,129],
 [285,80],[303,80],[323,80],[341,80],[588,74],[611,74],[797,81],[799,193],
 [89,231],[108,231],[125,231],[144,231],[197,250],[217,250],[236,250],
 [285,185],[305,185],[324,185],[344,185],[582,183],
 [46,339],[65,339],[84,339],[104,339],[124,339],[144,339],
 [179,360],[198,360],[215,360],[235,360],[65,487],[83,487],[62,591],[83,591],
 ...Array.from({length:9},(_,i)=>[165,463+i*21]),
 ...Array.from({length:6},(_,i)=>[516,752+i*25]),
 [303,384],[475,353],[302,478],[301,503],[463,505],[572,480],[571,501],[571,520],
 [711,477],[780,601],[823,478],[520,726],[494,747],[304,755],[671,729],[667,752],[767,730],[833,761],[814,855],[629,863],
];
const cans=[[868,188,19],[728,249,16],[823,380,18],[420,601,21],[489,619,20],
 [666,631,22],[772,784,23],[840,784,22]];
const small=[['L2',463,50,67],['L3',693,50,64],['L1',466,212,74],['L4',849,278,32],
 [null,368,193,34],[null,553,130,24],[null,535,91,21],[null,775,98,25],
 [null,640,191,23],[null,679,191,22],[null,520,170,23]];

export function buildIbmTandonLogic({parent,width,depth,boardTop,mesh,box,cylinder,mat,batch,keyPrefix='tandon-logic'}){
 const x=u=>(.5-u/950)*width,z=v=>(.5-v/1017)*depth;
 const boardColor=mat('#36594a',{roughness:.78}),tin=mat('#afa895',{metalness:.53,roughness:.50});
 const gold=mat('#b29852',{metalness:.53,roughness:.50}),black=mat('#272520',{roughness:.69});
 const darkBlue=mat('#344047',{roughness:.63}),body=mat('#8f805b',{roughness:.63});
 const oil=mat('#765a42',{roughness:.61}),ivory=mat('#c9b99d',{roughness:.7});
 const shape=new THREE.Shape();
 outline.forEach(([u,v],i)=>shape[i?'lineTo':'moveTo'](x(u),-z(v)));shape.closePath();
 const thick=Math.min(width,depth)*.023;
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false}),boardColor,0,boardTop-thick,0,parent);
 plate.name='ibm-tandon-logic-pcb';plate.rotation.x=-Math.PI/2;plate.userData.installedStudy=true;
 plate.userData.photoAspect=width/depth;plate.userData.source='Tandon 180010 Rev K, component side; representative standard logic population';
 const sy=Math.min(width/950,depth/1017);
 const details=new THREE.Group();details.name='ibm-tandon-logic-fitted-parts';parent.add(details);
 const parts=new Map();
 const block=(u,v,w,d,h,y,m,owner=details)=>box(w*width/950,h*sy,d*depth/1017,x(u),boardTop+y*sy,z(v),m,owner);
 const disc=(u,v,r,h,y,m,owner=details)=>cylinder(r*sy,h*sy,x(u),boardTop+y*sy,z(v),m,owner);
 function mark(key,obj,u,v,w,d,y){
  obj.name='teardown-chip-'+key;obj.userData.teardownChip=key;
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
   [[u-w/2,v-d/2],[u+w/2,v-d/2],[u+w/2,v+d/2],[u-w/2,v+d/2]].map(([a,b])=>new THREE.Vector3(x(a),boardTop+y*sy,z(b)))),
   new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false}));
  backing.visible=false;backing.raycast=()=>{};parent.add(backing);
  parts.set(key,{backing,body:obj});
 }
 for(const [ref,u,v,w,pins] of dipRows){
  const isShunt=ref==='1E',packageBody=block(u,v,w,31,13,7,isShunt?ivory:black,isShunt?parent:details);
  if(isShunt)mark(`${keyPrefix}-shunt`,packageBody,u,v,w,46,15);
  for(let i=0;i<pins/2;i++)for(const sign of [-1,1]){
   const uc=u+((i+.5)/(pins/2)-.5)*w*.95;
   block(uc,v+sign*20,3.8,13,2.4,2,tin);
  }
  if(isShunt)for(let i=0;i<7;i++)block(u+((i+.5)/7-.5)*w*.87,v,4,16,1.3,13.7,body);
 }
 // Some footprints vary with suffix. These discrete bodies are a
 // representative study population, not a verified early-drive BOM.
 for(const [i,[u,v]] of axialBank.entries()){
  const vertical=i<43,span=i<43?31:35;
  const o=disc(u,v,4.9,span,6,i<11?oil:i%11===0?darkBlue:body);
  o.rotation[vertical?'x':'z']=Math.PI/2;
  for(const sign of [-1,1]){
   const uu=u+(vertical?0:sign*(span/2+3)),vv=v+(vertical?sign*(span/2+3):0);
   block(uu,vv,vertical?2.5:9,vertical?9:2.5,2,4,tin);
   disc(uu,vv,2.3,3,1.5,tin);
  }
 }
 for(const [u,v,r] of cans){
  disc(u,v,r*.87,25,13,darkBlue);
  disc(u,v,r*.76,1.8,25.8,tin);
 }
 for(const [,u,v,w] of small)block(u,v,w,18,13,7,oil);
 // Scene-scale rear edge contacts on both faces; J1 remains separate from
 // the cable so the lands can be inspected. No pin numbers are implied.
 const edge=block(173,923,311,66,3.2,-1.6,boardColor,parent);
 mark(`${keyPrefix}-j1`,edge,173,923,295,65,4);
 for(const face of [-1,1])for(let i=0;i<17;i++){
  const terminal=block(43+i*16.35,926,8.2,52,1.5,face>0?.7:-thick/sy-.5,gold);
  terminal.name='ibm-tandon-logic-j1-land';
 }
 const connector=new THREE.Shape();
 const half=62*width/950;
 [[-half,0],[half,0],[half,15*sy],[half-6*sy,23*sy],[-half+6*sy,23*sy],[-half,15*sy]]
  .forEach(([a,b],i)=>connector[i?'lineTo':'moveTo'](a,b));
 connector.closePath();
 for(let i=0;i<4;i++){
  const px=x(810+i*29)-x(855);
  const chamber=new THREE.Path();chamber.absarc(px,11.5*sy,6.8*sy,0,Math.PI*2,true);
  connector.holes.push(chamber);
  const contact=disc(810+i*29,972,3.2,11,11.5,tin);
  contact.rotation.x=Math.PI/2;contact.name='ibm-tandon-logic-j2-contact';
 }
 const power=mesh(new THREE.ExtrudeGeometry(connector,{depth:32*depth/1017,bevelEnabled:false,curveSegments:7}),
  ivory,x(855),boardTop,z(998),parent);
 mark(`${keyPrefix}-j2`,power,855,982,126,38,24);
 // Manual distinguishes the single fitted head plug 6 from the empty plug 5.
 block(478,925,54,21,15,8,ivory).name='ibm-tandon-logic-head-6';
 const headLeads=new THREE.Group();headLeads.name='ibm-tandon-logic-head-6-wires';parent.add(headLeads);
 for(let i=0;i<4;i++){
  const u=460+i*10;
  const path=new THREE.CatmullRomCurve3([[x(u),boardTop+13*sy,z(925)],[x(u+8),boardTop+19*sy,z(910)],[x(u+20),boardTop+12*sy,z(897)],[x(u+32),boardTop-thick,z(883)]].map(p=>new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(path,9,sy*2,5,false),i===0?oil:black,0,0,0,headLeads).raycast=()=>{};
 }
 details.userData.fittedPackageCount=dipRows.length+axialBank.length+cans.length+small.length;
 details.userData.j1Lands=34;
 batch(details);details.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return {plate,parts};
}
