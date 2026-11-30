import * as THREE from './vendor/three.module.js';

// Component-side landmarks in the same 960 × 578 frame as the other Issue 4B parts.
const heatSink = [
 [300,29],[456,28],[456,43],[458,51],[463,56],[472,59],[481,56],[487,50],[488,28],
 [662,27],[662,32],[789,31],[789,121],[659,121],[659,164],[488,165],
 [488,158],[457,158],[457,165],[299,165],
];

// Resolve the single picking surface for a registered part: the mesh with the
// largest bounding volume under `body` (after batching has run).
function largestMesh(body){
 let best=null,bestVolume=-1;
 const size=new THREE.Vector3();
 body.traverse(o=>{
  if(!o.isMesh)return;
  new THREE.Box3().setFromObject(o).getSize(size);
  const volume=size.x*size.y*size.z;
  if(volume>bestVolume){best=o;bestVolume=volume;}
 });
 return best;
}

export function addSpectrumFittedHardware({width,depth,boardTop,parent,box,cylinder,mesh,mat,batch,teardownChip}) {
 const group = new THREE.Group();
 group.name='spectrum-issue4b-fitted-hardware';
 parent.add(group);
 // Optional registry (Map id -> {body,backing,label,info}). Entries are
 // resolved after batching; absent registry leaves behaviour unchanged.
 const pending=[];
 const register=(id,body,label,info,backing=null)=>{
  if(!teardownChip||teardownChip.has(id))return;
  for(const entry of teardownChip.values())if(entry?.body===body)return;
  pending.push({id,body,backing,label,info});
 };
 const unit=Math.min(width,depth), w=n=>n/960*width, d=n=>n/578*depth;
 const x=n=>w(n-480), z=n=>d(n-289);
 const metal=mat('#bfc1bf',{metalness:.49,roughness:.49});
 const contacts=mat('#aaa79b',{metalness:.48,roughness:.41});
 const plastic=mat('#1c1d1b',{roughness:.69});
 const grille=mat('#383835',{roughness:.85});
 const sink=new THREE.Group();
 sink.name='spectrum-fitted-heatsink';
 group.add(sink);
 const localBox=(px,pz,bw,bd,height,lift,material)=>box(w(bw),height,d(bd),x(px),boardTop+lift+height/2,z(pz),material,sink);
 const localCylinder=(u,v,r,h,lift,m)=>cylinder(w(r),h,x(u),boardTop+lift+h/2,z(v),m,sink);

 const shape = new THREE.Shape();
 heatSink.forEach(([u,v],i)=>shape[i?'lineTo':'moveTo'](x(u),-z(v)));
 shape.closePath();
 const metalY=unit*.062, gauge=unit*.0045;
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:gauge,bevelEnabled:false}),metal,0,boardTop+metalY,0,sink);
 plate.rotation.x=-Math.PI/2;
 plate.name='spectrum-fitted-heatsink-outline';
 register('spectrum-fitted-heatsink',sink,'Regulator heatsink',
  'A heatsink is a metal plate that draws heat out of the part it is fastened to and gives it a larger surface to shed that heat into the air. On this Issue 4B donor it is a folded plate with one visible screw at the regulator end. Fins and underside are not modelled.',plate);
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
  register('spectrum-fitted-'+id,slot,id.toUpperCase()+' keyboard membrane connector',
   'Socket that takes a tail of the keyboard membrane, so the board can read which keys are pressed in the key matrix. Issue 4B donor board; moulded socket with '+pins+' contacts. Signal assignment per contact is not modelled.');
 }

 // Only the exposed portion of the cassette socket is visible beside the RF can.
 const cassette = new THREE.Group();
 cassette.name='spectrum-fitted-cassette-socket';
 group.add(cassette);
 // Only the visible cassette socket is registered: closed internal
 // contact geometry and the obscured companion socket are not invented.
 const rimHeight=unit*.026;
 const bezelShape=new THREE.Shape();
 bezelShape.absarc(0,0,w(12),0,Math.PI*2,false);
 const bore=new THREE.Path();
 bore.absarc(0,0,w(8),0,Math.PI*2,true);
 bezelShape.holes.push(bore);
 const bezel=mesh(new THREE.ExtrudeGeometry(bezelShape,{depth:d(16),bevelEnabled:false,curveSegments:16}),
  plastic,x(289),boardTop+rimHeight,z(25),cassette);
 bezel.name='spectrum-cassette-open-mouth';
 box(w(26),unit*.020,d(39),x(288),boardTop+unit*.010,z(53),plastic,cassette).name='spectrum-cassette-visible-housing';
 for(const v of [53,68]){
  const clipContour=[[273,v-4],[294,v-4],[299,v-1.5],[299,v+2],[292,v+4],[273,v+4],[272,v+2],[272,v-2]];
  const clip=new THREE.Shape();
  clipContour.forEach(([u,zp],i)=>clip[i?'lineTo':'moveTo'](x(u),-z(zp)));
  clip.closePath();
  const slot=new THREE.Path();
  slot.absellipse(x(291),-z(v),w(6.5),d(1.45),0,2*Math.PI,true);
  clip.holes.push(slot);
  const part=mesh(new THREE.ExtrudeGeometry(clip,{depth:unit*.004,bevelEnabled:false}),
   contacts,0,boardTop+unit*.028,0,cassette);
  part.name='spectrum-cassette-visible-slotted-tab';part.rotation.x=-Math.PI/2;
 }
 batch(cassette);
 register('spectrum-fitted-cassette-socket',cassette,'Cassette jack',
  'Audio jack that carries program data as sound to or from a tape recorder. Only the exposed part beside the RF can is modelled, and the companion socket is not shown.');

 // Four distinct RF-adjacent axial bodies are visible side-by-side in
 // the donor. Do not merge the two narrow tan resistors or infer values.
 const row=new THREE.Group();row.name='spectrum-rf-adjacent-axial-row';group.add(row);
 const bandMat=mat('#383733'), tan=mat('#9a7545'), ceramic=mat('#c59140'), rose=mat('#bc716f');
 let rfIndex=0;
 for(const [cx,cz,span,r,pad1,pad2,finish,banded] of [
  [267,111,15,3.4,[267,92],[267,135],tan,true],
  [276,112,17,3.7,[277,88],[276,135],tan,true],
  [285,112,14,4.1,[286,89],[284,136],ceramic,false],
  [295,109,21,3.5,[295,89],[295,134],rose,true],
 ]){
  const part=new THREE.Group();part.name='spectrum-observed-rf-axial-body';row.add(part);
  const lift=w(r)*1.35;
  const body=cylinder(w(r),d(span),x(cx),boardTop+lift,z(cz),finish,part);
  body.name='spectrum-rf-axial-package';body.rotation.x=Math.PI/2;
  if(banded)for(const shift of [-.27,.14]){
   const stripe=cylinder(w(r*1.008),d(1.4),x(cx),boardTop+lift,z(cz+span*shift),bandMat,part);
   stripe.rotation.x=Math.PI/2;
  }
  for(const [j,[pu,pv]] of [pad1,pad2].entries()){
   const end=cz+(j===0?-1:1)*span/2;
   const path=new THREE.CatmullRomCurve3([
    new THREE.Vector3(x(cx),boardTop+lift,z(end)),
    new THREE.Vector3(x((cx+pu)/2),boardTop+lift*.66,z((end+pv)/2)),
    new THREE.Vector3(x(pu),boardTop,z(pv)),
   ]);
   mesh(new THREE.TubeGeometry(path,8,w(.7),6,false),contacts,0,0,0,part).name='spectrum-rf-axial-lead';
  }
  batch(part);
  rfIndex++;
  // Numbered left to right in the donor photo; no reference or value is read.
  register('spectrum-rf-axial-'+rfIndex,part,'Axial passive beside RF can '+rfIndex,
   'Passive part with a lead out of each end of its body, fitted beside the RF modulator can. The photo does not show whether it is a resistor, capacitor or diode, so its role in the RF circuit is not assigned. Reference and value are not read.');
 }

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
 register('spectrum-fitted-kb2-wire-links',wires,'KB2 wire links',
  'Wire links are bare-wire jumpers that join two points on the board by a path the printed tracks do not provide. These are two raised links beside the KB2 connector (one picking surface for the pair). The nets they join are not modelled.');

 // PWR: exposed left-side solder lugs and the unfilled input mouth.
 // Service manual §9.15 identifies a 2.1 mm coaxial socket; internal
 // spring and unobservable terminals are not included.
 const power=new THREE.Group();
 power.name='spectrum-fitted-power-jack';
 group.add(power);
 const jackRadius=w(13),jackLength=d(41),jackY=boardTop+jackRadius*.92;
 const collarShape=new THREE.Shape(),collarOpening=new THREE.Path();
 collarShape.absarc(0,0,jackRadius,0,Math.PI*2,false);
 collarOpening.absarc(0,0,jackRadius*.67,0,Math.PI*2,true);
 collarShape.holes.push(collarOpening);
 const collar=mesh(new THREE.ExtrudeGeometry(collarShape,{depth:jackLength,bevelEnabled:false,curveSegments:20}),
  plastic,x(852),jackY,z(29),power);
 collar.name='spectrum-power-open-barrel';
 const centerPin=cylinder(w(2.2),jackLength*.65,x(852),jackY,z(52),contacts,power);
 centerPin.name='spectrum-power-centre-pin';
 centerPin.rotation.x=Math.PI/2;
 for(const [u,v,length] of [[829,50,12],[826,65,14]]){
  box(w(length),unit*.004,d(6),x(u+3),boardTop+unit*.011,z(v),contacts,power).name='spectrum-power-lug';
  cylinder(w(3.6),unit*.0045,x(u-3),boardTop+unit*.0025,z(v),contacts,power).name='spectrum-power-lug-joint';
 }
 batch(power);
 register('spectrum-fitted-power-jack',power,'PWR power jack',
  'Socket that takes the plug of the external DC power supply and feeds the board\u2019s power circuits. It is a 2.1 mm coaxial socket (service manual §9.15). Exposed lugs and input mouth only.');

 // C80's two terminals emerge from opposed ends, rather than sharing
 // the same pad as the old approximation did. Leads follow the revealed
 // photo landmarks and stop at the surface, not assumed underside nets.
 const c80=new THREE.Group();
 c80.name='spectrum-fitted-c80';
 group.add(c80);
 const c80R=w(8),c80Y=boardTop+c80R*1.12;
 const c80Body=cylinder(c80R,w(56),x(714),c80Y,z(499),plastic,c80);
 c80Body.rotation.z=Math.PI/2;
 c80Body.name='spectrum-c80-body';
 for(const [end,pad,v] of [[686,673,501],[742,753,502]]){
  const path=new THREE.CatmullRomCurve3([
   new THREE.Vector3(x(end),c80Y,z(499)),
   new THREE.Vector3(x((end+pad)/2),c80Y*.70+boardTop*.30,z(v)),
   new THREE.Vector3(x(pad),boardTop+unit*.001,z(v)),
  ]);
  mesh(new THREE.TubeGeometry(path,10,w(1.35),6,false),contacts,0,0,0,c80).name='spectrum-c80-lead';
 }
 batch(c80);
 register('spectrum-fitted-c80',c80,'C80 capacitor',
  'C80 is a capacitor, a part that stores electric charge to smooth a supply, couple or filter signals. Its exact role on the Issue 4A/4B schematic is not stated here because it has not been corroborated. Axial body with leads seated on opposed pads; value is not read.');

 // Issue 4B donor converter hardware: D19 and two raised wire links
 // to the left of the coil, using independently visible pad endpoints.
 const converter=new THREE.Group();
 converter.name='spectrum-fitted-converter-coil-and-d19';
 group.add(converter);
 // Coil, D19 and the link pair are separate discrete parts, each batched alone.
 const coilGroup=new THREE.Group();coilGroup.name='spectrum-fitted-converter-coil';converter.add(coilGroup);
 const d19Group=new THREE.Group();d19Group.name='spectrum-fitted-d19';converter.add(d19Group);
 const linkGroup=new THREE.Group();linkGroup.name='spectrum-fitted-converter-links';converter.add(linkGroup);
 const route=(name,points,r,material,into)=>{
  const path=new THREE.CatmullRomCurve3(points.map(([u,v,lift])=>new THREE.Vector3(x(u),boardTop+lift,z(v))));
  const part=mesh(new THREE.TubeGeometry(path,14,w(r),6,false),material,0,0,0,into);
  part.name=name;
  return part;
 };
 for(const points of [
  [[812,140,0],[813,142,unit*.015],[819,161,unit*.015],[818,164,0]],
  [[807,154,0],[809,156,unit*.015],[814,176,unit*.015],[812,179,0]],
 ])route('spectrum-converter-raised-link',points,1.35,contacts,linkGroup);

 const spool=(name,r,h,lift,material)=>{
  const item=cylinder(w(r),h,x(856),boardTop+lift+h/2,z(152),material,coilGroup);
  item.name=name;
  return item;
 };
 box(w(45),unit*.010,d(47),x(849),boardTop+unit*.005,z(152),plastic,coilGroup).name='spectrum-converter-coil-base';
 const enamel=mat('#b8693e',{metalness:.48,roughness:.54});
 spool('spectrum-converter-coil-winding',18.1,unit*.035,unit*.010,enamel);
 spool('spectrum-converter-coil-cap',16.7,unit*.013,unit*.045,grille);
 route('spectrum-converter-coil-visible-tail',[[840,154,unit*.023],[835,161,unit*.013],[832,165,0]],.7,enamel,coilGroup);

 const diodeY=w(4.4)*1.22;
 const diode=cylinder(w(4.4),w(15),x(846.5),boardTop+diodeY,z(325),plastic,d19Group);
 diode.name='spectrum-d19-body';diode.rotation.z=Math.PI/2;
 route('spectrum-d19-lead',[[839,325,diodeY],[830,325,diodeY*.72],[823,326,0]],.9,contacts,d19Group);
 route('spectrum-d19-lead',[[854,325,diodeY],[863,324,diodeY*.75],[871,323,0]],.9,contacts,d19Group);
 for(const part of [coilGroup,d19Group,linkGroup])batch(part);
 register('spectrum-fitted-converter-coil',coilGroup,'Converter coil',
  'An inductor that stores energy in a magnetic field, here as part of the supply that makes the DRAM and display voltages from the 5 V rail (Issue 4A/4B design). It is a wound coil on a flat base with one visible enamel tail; value is not read.');
 register('spectrum-fitted-d19',d19Group,'D19 diode',
  'A diode lets current flow in one direction only. D19 is an axial diode body with two leads; its precise role and rail are not assigned because no source consulted here confirms them.');
 register('spectrum-fitted-converter-links',linkGroup,'Converter wire links',
  'Wire links are bare-wire jumpers that join two points on the board by a path the printed tracks do not provide. These are two raised links left of the coil (one picking surface for the pair). The nets they join are not modelled.');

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
 register('spectrum-fitted-speaker',speaker,'Speaker','Turns the computer\u2019s audio output into sound, including the beep. It is a round speaker with a cone and two solder terminals.');
 group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 // Restore exactly one raycast surface per registered part.
 for(const {id,body,backing,label,info} of pending){
  const surface=backing??largestMesh(body);
  if(!surface)continue;
  surface.raycast=Object.getPrototypeOf(surface).raycast;
  if(!surface.userData.teardownChip)surface.userData.teardownChip=id;
  // The real body is tagged only when it is a distinct Object3D used by no other registered part.
  const refs=[...pending,...teardownChip.values()].filter(e=>e&&(e.body===body||e.backing===body)).length;
  if(body!==surface&&body.isObject3D&&!body.userData.teardownChip&&refs===1)body.userData.teardownChip=id;
  teardownChip.set(id,{body,backing:surface,label,info});
 }
 return group;
}
