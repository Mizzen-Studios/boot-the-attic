import * as THREE from './vendor/three.module.js';
import {NES_004_ASPECT} from './room-board-metadata.mjs';

export {NES_004_ASPECT};
export const NES_004_CHIPS=[
 ['nes-004-register','4021-family shift register','Eight buttons over one wire','The controller latches the state of all eight buttons at once. Each subsequent clock pulse shifts one button’s state out on the serial data wire.'],
 ['nes-004-direction','D-pad contacts','Four independent directions','The rubber membrane bridges the two conductive halves beneath each direction. The four contact patterns share the same physical D-pad.'],
 ['nes-004-actions','A and B contacts','Two independent action buttons','Each action button presses a separate rubber contact onto the PCB. These inputs are captured along with the directional and menu controls.'],
];
// Original North American NES-004 specimen, manually surveyed on the
// photographed contact face, in raw 800×428 donor-image coordinates.
// Board mounts and tool geometry are deliberately approximate.
const outline=[[8,371],[3,352],[1,204],[7,173],[21,151],[43,135],[74,124],
 [116,118],[244,114],[245,45],[269,44],[270,54],[285,54],[286,40],
 [526,36],[535,39],[539,50],[558,50],[562,38],[771,34],[778,51],
 [789,306],[784,312],[581,328],[577,317],[556,319],[554,330],
 [301,352],[299,338],[276,340],[273,354]];
const guides=[[36,343,9],[220,145,9],[416,67,8],[475,198,10],
 [517,216,8],[399,316,8],[754,57,8],[767,286,7]];
const contactLocations=[
 ['up',127,169,46,18],['left',55,216,43,18,Math.PI/2],
 ['right',200,233,43,18,Math.PI/2],['down',130,303,48,18],
 ['select',340,270,43,17],['start',451,263,43,17],
 ['b',597,257,28,23,Math.PI/2],['a',696,249,28,23,Math.PI/2],
];
const solderRows=[
 [[382,112],[399,111],[418,111],[437,111],[456,110],[474,110],[490,110],[508,109]],
 [[386,166],[403,166],[420,166],[438,164],[457,163],[474,164],[491,162],[509,161]],
];
const harness=[[658,58,'#faf2ce'],[675,79,'#de7933'],[694,98,'#bd3b37'],
 [713,119,'#785342'],[718,165,'#ead333']];
// Visually separable route spans only. Their endpoints stop at a pad or
// where the mask/lighting prevents tracing further. No inferred netlist.
const paths=[
 [[25,203],[29,173],[56,151],[84,138],[135,132],[163,138],[205,171],[243,186],[315,183],[350,170],[370,151],[382,112]],
 [[73,211],[130,210],[164,204],[179,194],[192,182]],
 [[32,262],[24,292],[28,316],[59,342],[90,351],[196,347],[230,338],[244,324],[256,292],[275,260],[296,233],[337,213],[366,203],[384,188],[396,169]],
 [[162,309],[225,308],[246,292],[261,262],[277,236],[300,217],[354,197],[378,181],[386,166]],
 [[201,277],[227,272],[252,254],[268,230],[291,210],[330,198],[362,184]],
 [[261,327],[339,322],[375,302],[403,285],[419,280]],
 [[382,273],[416,236],[452,221],[491,219],[523,230],[550,254],[574,278],[602,293],[658,299],[695,295],[724,286],[746,261]],
 [[492,260],[527,272],[558,293],[592,305],[687,314],[728,306],[756,278],[768,236],[765,187],[747,165],[720,165]],
 [[553,232],[576,209],[607,196],[634,199],[657,216],[677,230]],
 [[624,264],[656,263],[671,273],[687,285]],
 [[708,223],[743,213],[751,194],[750,172],[737,148],[713,119]],
 [[507,110],[534,104],[558,98],[596,96],[632,102],[663,120],[695,133]],
 [[487,109],[516,98],[550,86],[592,84],[626,87],[659,102],[693,102]],
 [[475,109],[509,89],[544,75],[587,71],[639,73],[675,79]],
 [[455,110],[496,78],[539,63],[590,58],[658,58]],
 [[508,161],[533,171],[567,181],[628,180],[675,165],[694,153],[716,165]],
];
const X=(x)=>((x-395)/790)*.26;
const Z=(x,y)=>((y-200+(x-395)*.072)/320)*(.26/NES_004_ASPECT);

function polygonMesh(points,holes,thickness){
 const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(X(x),-Z(x,y))));
 for(const [x,y,r] of holes){
  const hole=new THREE.Path();
  hole.absellipse(X(x),-Z(x,y),r*.26/790,r*.26/NES_004_ASPECT/320,0,2*Math.PI,true);
  shape.holes.push(hole);
 }
 return new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:10});
}

export function buildNes004({parent,mesh,box,mat,floor,registerFace=false}){
 const width=.26,depth=width/NES_004_ASPECT,thickness=.003,top=floor+.012;
 const parts=new Map();
 const boardMat=mat(registerFace?'#806037':'#425d23',{roughness:.91});
 const contact=mat('#86643c',{roughness:.7,metalness:.3});
 const carbon=mat('#262924',{roughness:.93});
 const copper=mat('#466e4e',{roughness:.78,metalness:.14});
 const solder=mat('#aba99b',{roughness:.63,metalness:.48});
 const chipMat=mat('#272825',{roughness:.81});
 const tray=mat('#393431',{roughness:.91});
 for(const x of [-.084,.080])box(.021,top-floor-thickness,.060,x,(top+floor-thickness)/2,.014,tray,parent);
 const plate=mesh(polygonMesh(outline,guides,thickness),boardMat,0,top-thickness,0,parent);
 plate.rotation.x=-Math.PI/2;plate.name='teardown-pcb';
 plate.userData.originalUnpopulatedGuideCount=guides.length;
 plate.userData.photoAspect=NES_004_ASPECT;
 const mappedX=x=>X(registerFace?790-x:x);
 const mappedZ=(x,y)=>Z(x,y);
 if(registerFace)plate.scale.x=-1;
 function inactive(m,name){
  m.name=name;m.raycast=()=>{};return m;
 }
 function bind(id,body,x,z,r){
  const prefix='nes-004-';
  body.userData.teardownChip=prefix+id;
  body.name='teardown-chip-'+prefix+id;
  const ring=Array.from({length:24},(_,i)=>new THREE.Vector3(x+r*Math.cos(i*Math.PI/12),top+.002,z+r*Math.sin(i*Math.PI/12)));
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ring),new THREE.LineBasicMaterial({color:'#ffc35c'}));
  backing.visible=false;backing.raycast=()=>{};parent.add(backing);
  parts.set(prefix+id,{body,backing});
 }
 const dot=new THREE.CylinderGeometry(1,1,1,14);
 function disk(x,z,w,d,y,h,material,name){
  const m=mesh(dot,material,x,y,z,parent);
  m.scale.set(w,h,d);return inactive(m,name);
 }
 if(registerFace){
  const tail=mat('#2b2927',{roughness:.84});
  const cx=mappedX(446),cz=mappedZ(446,137);
  // The proxy body sits between the donor pad rows instead of covering them.
  const body=box(.050,.006,.010,cx,top+.0034,cz,chipMat,parent);
  bind('register',body,cx,cz,.029);
  inactive(box(.050,.0004,.008,cx,top+.00655,cz,tail,parent),'nes-004-register-shoulder');
  disk(cx+.021,cz,.0023,.0023,top+.00686,.00022,carbon,'nes-004-register-notch');
  for(const row of solderRows)for(const [x,y] of row){
   const z=mappedZ(x,y),xx=mappedX(x);
   const bottom=z>cz?cz+.0045:cz-.0045;
   inactive(box(.0012,.0010,Math.abs(z-bottom)+.001,xx,top+.0015,(z+bottom)/2,solder,parent),'nes-004-register-lead');
   disk(xx,z,.0019,.0019,top+.00042,.00084,solder,'nes-004-register-pad');
  }
 }else{
  for(const [i,[key,x,y,w,h,angle=0]] of contactLocations.entries()){
   const cx=X(x),cz=Z(x,y);
   const mark=disk(cx,cz,w*.000325,h*.000325,top+.0002,.0004,contact,'nes-004-contact-'+key);
   mark.rotation.y=angle;
   for(const side of [-1,1]){
    const direction=angle;
    const gap=w*.000110*side;
    const patch=disk(cx+gap*Math.cos(direction),cz-gap*Math.sin(direction),w*.000163,h*.000281,
       top+.00046,.00035,carbon,'nes-004-carbon-'+key);
    patch.rotation.y=angle;
   }
   const field=i===0?'direction':i===7?'actions':null;
   if(field){
    const radius=i===0?.027:.033;
    const hx=i===0?X(128):X(650),hz=i===0?Z(128,225):Z(650,254);
    const proxy=mesh(new THREE.BoxGeometry(radius*2,.001,radius*1.42),mat('#242424',{visible:false}),hx,top+.0011,hz,parent);
    bind(field,proxy,hx,hz,radius);
   }
  }
  const pos=[];
  for(const path of paths)for(let i=1;i<path.length;i++){
   const [ax,ay]=path[i-1],[bx,by]=path[i];
   const x1=X(ax),x2=X(bx),z1=Z(ax,ay),z2=Z(bx,by);
   const len=Math.hypot(x2-x1,z2-z1),w=.00044,dx=(z2-z1)*w/len,dz=(x1-x2)*w/len,y=top+.00025;
   pos.push(x1+dx,y,z1+dz,x2+dx,y,z2+dz,x2-dx,y,z2-dz,x1+dx,y,z1+dz,x2-dx,y,z2-dz,x1-dx,y,z1-dz);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  const p=inactive(mesh(g,copper,0,0,0,parent),'nes-004-observed-paths');
  p.material.side=THREE.DoubleSide;p.userData.observedSpanCount=paths.length;
  for(const row of solderRows)for(const [x,y] of row)disk(X(x),Z(x,y),.0015,.0015,top+.0005,.0009,solder,'nes-004-solder-fillet');
 }
 for(const [i,[x,y,color]] of harness.entries()){
  const xx=mappedX(x),zz=mappedZ(x,y);
  disk(xx,zz,.0024,.0023,top+.00055,.0011,solder,'nes-004-harness-terminal');
  if(registerFace){
   const px=mappedX(674+(i-2)*9),pz=mappedZ(674,35);
   const path=new THREE.CatmullRomCurve3([
    new THREE.Vector3(xx,top+.001,zz),new THREE.Vector3((xx+px)/2,top+.004,(zz+pz)/2),new THREE.Vector3(px,top+.004,pz)]);
   inactive(mesh(new THREE.TubeGeometry(path,8,.0011,5,false),mat(color,{roughness:.85}),0,0,0,parent),'nes-004-harness-lead');
  }
 }
 return {plate,width,depth,top,parts};
}
