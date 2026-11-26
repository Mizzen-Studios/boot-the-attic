import * as THREE from './vendor/three.module.js';
import { NES_RF_OPTICAL as evidence } from './nes-rf-optical-data.mjs';

const pointsOf=ring=>ring.map(([x,y])=>new THREE.Vector2((x-426)/572,(479-y)/663));
const name='nes-alps-rf-';
const keys=[name+'face',name+'io',name+'cap'];
export const NES_RF_CHIPS=[
  [keys[0],'RF solder face','ALPS RF and power board','Combines composite video and sound into an RF output. The same module rectifies the AC adapter input and regulates the console’s supply.'],
  [keys[1],'Rear-panel connections','A/V, RF and power sockets','Separate composite video and audio connections sit alongside the channel selector, modulated RF output and the power input.'],
  [keys[2],'Reservoir capacitor','Power-supply filter','Stores energy between peaks of the rectified AC waveform, reducing ripple before the regulator. The original photograph shows its aluminium top through the shield.'],
];

function geometryFor(groups){
  const data=[];
  for(const [outer,...holes] of groups){
    const shape=new THREE.Shape(pointsOf(outer));shape.holes=holes.map(ring=>new THREE.Path(pointsOf(ring)));
    const g=new THREE.ShapeGeometry(shape);
    for(let i=0;i<g.index.count;i++){
      const idx=g.index.getX(i),p=g.attributes.position;
      data.push(p.getX(idx),p.getY(idx),0);
    }
    g.dispose();
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(data,3));
  g.computeVertexNormals();
  return g;
}
function instance({parent,geometry,material,rows,colors,shapeName}){
  const n=new THREE.InstancedMesh(geometry,material,rows.length),o=new THREE.Object3D();
  rows.forEach(([x,y,z,w,h,d,angle=0,color],i)=>{
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,angle,0);o.updateMatrix();
    n.setMatrixAt(i,o.matrix);
    if(colors)n.setColorAt(i,colors[color]);
  });
  n.instanceMatrix.needsUpdate=true;
  n.name=name+shapeName;n.raycast=()=>{};n.castShadow=false;n.receiveShadow=true;
  n.computeBoundingSphere();
  parent.add(n);return n;
}

export function buildNesAlpsRF({parent,mesh,box,mat,width,depth,bottom,detached=false,shieldFace=false}){
  const group=new THREE.Group();group.name=name+'assembly';parent.add(group);
  const scaleX=width/572,scaleZ=depth/663,s=Math.min(width,depth);
  const x=px=>(px-426)*scaleX,z=py=>(py-479)*scaleZ;
  const thickness=s*.014,canHeight=s*.21;
  const top=bottom+canHeight;
  const floorSupport=detached?s*.08:0;
  group.position.y=floorSupport;
  const mountedTop=top+floorSupport;
  const parts=new Map();
  const steel=mat('#a3a7a4',{roughness:.56,metalness:.61});
  const frame=mat('#919487',{roughness:.51,metalness:.55});
  const silver=mat('#c0c1ad',{roughness:.53,metalness:.57});
  const black=mat('#202522',{roughness:.81});
  const shell=mat('#578251',{roughness:.83});
  const chroma=mat('#ffffff',{roughness:.71});
  const colors=Object.fromEntries(Object.entries({
    'axial-rust':'#ab5f44','axial-blue':'#335a7c','axial-cream':'#b7b296','axial-tan':'#af8b4e',
    'rect-tan':'#877340','rect-cream':'#c2b886','rect-black':'#343733',
  }).map(([k,v])=>[k,new THREE.Color(v)]));
  function bind(key,body,g,cx,cy,cz,r){
    if(!detached)return;
    const id=keys[key];
    g.userData.teardownChip=body.userData.teardownChip=id;
    if(body.name!=="teardown-pcb")body.name="teardown-chip-"+id;
    const ring=Array.from({length:24},(_,i)=>new THREE.Vector3(cx+r*Math.cos(i*Math.PI/12),cy,cz+r*Math.sin(i*Math.PI/12)));
    const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ring),new THREE.LineBasicMaterial({color:'#ffc35c'}));
    backing.visible=false;backing.raycast=()=>{};group.add(backing);parts.set(id,{body,backing});
  }
  if(detached){
    const stand=mat('#3b3530',{roughness:.88});
    for(const side of [-1,1])box(width*.18,floorSupport,depth*.78,side*width*.32,bottom-floorSupport/2,0,stand,group);
  }

  const enclosure=new THREE.Group();enclosure.name=name+'frame';group.add(enclosure);
  // Thinner metal slab under the bare optical board, with a central notch
  // matching the original jog. Parts underneath are not inferred or included.
  box(width*.997,s*.018,depth*.863,0,bottom+s*.009,z(523),frame,enclosure);
  for(const cx of [141,709])box(s*.018,canHeight,depth*.861,x(cx),bottom+canHeight/2,z(523),steel,enclosure);
  for(const cz of [240,807])box(width*.993,canHeight,s*.020,0,bottom+canHeight/2,z(cz),steel,enclosure);
  for(const [px,py,lw,ld] of [[72,725,95,163],[669,182,86,106]]){
    const lug=box(lw*scaleX,s*.019,ld*scaleZ,x(px),top-s*.021,z(py),steel,enclosure);
    lug.name=name+'mounting-lug';
  }
  const io=new THREE.Group();io.name=name+'socket-bank';group.add(io);
  function socket(px,py,rotation=0,large=false){
    const g=new THREE.Group();g.position.set(x(px),bottom+canHeight*.50,z(py));g.rotation.y=rotation;io.add(g);
    const radius=s*(large?.067:.057);
    const sleeve=mesh(new THREE.CylinderGeometry(radius,radius,s*.107,16),steel,0,0,0,g);
    sleeve.rotation.z=Math.PI/2;
    const bezel=mesh(new THREE.TorusGeometry(radius*.83,radius*.16,8,18),silver,s*.055,0,0,g);
    bezel.rotation.y=Math.PI/2;
    const inner=mesh(new THREE.CircleGeometry(radius*.73,18),black,s*.057,0,0,g);
    inner.rotation.y=Math.PI/2;
    const contact=mesh(new THREE.CylinderGeometry(radius*.22,radius*.22,s*.012,12),silver,s*.059,0,0,g);contact.rotation.z=Math.PI/2;
    return sleeve;
  }
  const outputs=socket(746,308);socket(746,469);socket(219,849,-Math.PI/2,true);
  box(width*.25,s*.080,depth*.058,x(568),bottom+canHeight*.47,z(820),black,io);
  box(width*.043,s*.040,depth*.089,x(398),bottom+canHeight*.41,z(828),black,io);
  if(!shieldFace)bind(1,outputs,io,x(748),top+s*.018,z(390),s*.12);

  const capX=x(576),capZ=z(383),radius=s*.144,h=s*.060;
  let outline;
  if(shieldFace){
    // Component-side lid is punched, not a plate with a capacitor glued above it.
    outline=new THREE.Shape(pointsOf([[142,240],[710,240],[710,808],[142,808]]));
    const opening=new THREE.Path();
    opening.absellipse(capX/width,-capZ/depth,radius*1.13/width,radius*1.13/depth,0,Math.PI*2,true);
    outline.holes.push(opening);
    for(const [[x0,y0],[x1,y1]] of [[[223,667],[345,738]],[[411,692],[486,723]]]){
      outline.holes.push(new THREE.Path(pointsOf([[x0,y0],[x0,y1],[x1,y1],[x1,y0]])));
    }
  }else outline=new THREE.Shape(pointsOf(evidence.outline));
  const plate=mesh(new THREE.ExtrudeGeometry(outline,{depth:thickness,bevelEnabled:false}),shieldFace?steel:shell,0,top,0,group);
  plate.scale.set(width,depth,1);plate.rotation.x=-Math.PI/2;
  plate.name=detached?'teardown-pcb':name+'board';
  plate.userData.photoAspect=width/depth;
  plate.userData.referencePlane=shieldFace?'shield survey':'exposed solder face';
  plate.userData.donorSha256=evidence.sourceSha256;
  if(shieldFace){
    group.scale.x=-1;
    plate.userData.shieldOpenings=outline.holes.length;
    const capGroup=new THREE.Group();group.add(capGroup);
    // After mirroring, position agrees with the matched shield-side photograph.
    const buck=mesh(new THREE.CylinderGeometry(radius,radius,h,24),black,capX,top+thickness+h*.20,capZ,capGroup);
    mesh(new THREE.CylinderGeometry(radius*.77,radius*.77,s*.004,24),silver,capX,top+thickness+h*.71,capZ,capGroup);
    for(const [w,d] of [[radius*1.48,.002],[.002,radius*1.48]])box(w,s*.0018,d,capX,top+thickness+h*.77,capZ,frame,capGroup);
    bind(2,buck,capGroup,capX,top+thickness+h*.97,capZ,radius*1.15);
    return {plate,width,depth,top:mountedTop+thickness,parts};
  }
  const surfaceGroup=new THREE.Group();group.add(surfaceGroup);
  plate.userData.teardownChip=detached?keys[0]:undefined;
  bind(0,plate,surfaceGroup,0,top+thickness+s*.042,0,s*.28);
  const groove=mesh(geometryFor(evidence.grooves),mat('#23352b',{roughness:.89}),0,top+thickness+.00012,0,group);
  groove.scale.set(width,depth,1);groove.rotation.x=-Math.PI/2;groove.name=name+'original-isolation';
  groove.raycast=()=>{};groove.castShadow=false;
  groove.userData.opticalGroupCount=evidence.grooves.length;
  const fillets=evidence.pads.map(([px,py,rx,rz,area])=>[
    x(px),top+thickness+.00035,z(py), Math.min(23,rx)*scaleX*1.1,
    Math.min(s*.015,Math.sqrt(area)*scaleX*.55),Math.min(28,rz)*scaleZ*1.1,
  ]);
  instance({parent:group,geometry:new THREE.SphereGeometry(.8,7,5,0,2*Math.PI,0,Math.PI/2),
    material:silver,rows:fillets,shapeName:'optical-fillets'});
  const axial=[],rect=[],ends=[];
  for(const [family,px,py,lw,ld,deg] of evidence.fitted){
    const theta=deg*Math.PI/180,dy=s*(family.startsWith('axial')?.014:.013);
    const w=lw*scaleX,d=ld*scaleZ;
    (family.startsWith('axial')?axial:rect).push([x(px),top+thickness+dy*.6,z(py),w,dy,d,-theta,family]);
    for(const side of [-1,1]){
      ends.push([x(px)+side*w*.44*Math.cos(theta),top+thickness+dy*.38,z(py)+side*w*.44*Math.sin(theta),w*.35,dy*.73,d*.76,-theta]);
    }
  }
  const axialGeometry=new THREE.CylinderGeometry(.5,.5,1,9);axialGeometry.rotateZ(Math.PI/2);
  instance({parent:group,geometry:axialGeometry,material:chroma,rows:axial,shapeName:'optical-axial-packages',colors});
  instance({parent:group,geometry:new THREE.BoxGeometry(1,1,1),material:chroma,rows:rect,shapeName:'optical-block-packages',colors});
  instance({parent:group,geometry:new THREE.BoxGeometry(1,1,1),material:silver,rows:ends,shapeName:'optical-leads'});
  return {plate,width,depth,top:mountedTop+thickness,parts};
}
