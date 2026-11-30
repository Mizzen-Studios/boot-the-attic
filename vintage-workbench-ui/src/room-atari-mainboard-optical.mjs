import * as THREE from './vendor/three.module.js';
import {atariLeftFrags} from './atari800-mainboard-left-routes.mjs';
import {addAtariMainboardJ114,addAtariMainboardJ115} from './room-atari-mainboard-connectors.mjs';
import {ATARI_J106} from './room-atari-keyboard.mjs';
import {a8BoardCopper,a8BoardParts,a8BoardPixels,a8BoardSize} from './atari800-mainboard-optical-data.mjs';
// Optional teardownChips: Map<string,{body,backing,label,info}>. When supplied,
// each discrete fitted part that is not already a named assembly (J106, J114,
// J115) gets an invisible, raycastable proxy tagged userData.teardownChip.
// Proxies live outside the batched group, so existing geometry, poses and
// batching are unchanged. Omit the map and nothing is added.
export function addAtariMainboardOptical({plate,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch,teardownChips}){
 const [w,h]=a8BoardSize,rgba=new Uint8Array(w*h*4),encoded=atob(a8BoardCopper);
 let cursor=0,lit=0;
 rgba.fill(255);
 for(let i=0;i<encoded.length;){
  let word=0,shift=0,byte;
  do{
   if(i>=encoded.length||shift>21)throw Error('Truncated Atari motherboard copper');
   byte=encoded.charCodeAt(i++);word+=(byte&127)*2**shift;shift+=7;
  }while(byte&128);
  const length=word>>1,end=cursor+length;
  if(length<=0||end>w*h)throw Error('Invalid Atari motherboard copper');
  if(word&1)lit+=length;
  else for(let j=cursor;j<end;j++)rgba[j*4+3]=0;
  cursor=end;
 }
 if(cursor!==w*h||lit!==a8BoardPixels)throw Error('Incomplete Atari motherboard copper');
 const geometry=new THREE.ShapeGeometry(plate.geometry.parameters.shapes,12);
 const position=geometry.attributes.position,uv=geometry.attributes.uv;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/width+.5,.5-position.getY(i)/depth);
 const map=new THREE.DataTexture(rgba,w,h,THREE.RGBAFormat);
 map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 const material=mat('#56a683',{map,alphaTest:.45,roughness:.63,metalness:.17});
 material.addEventListener('dispose',()=>map.dispose());
 const layer=mesh(geometry,material,0,boardTop+.000065,0,parent);
 layer.rotation.copy(plate.rotation);layer.name='atari-mainboard-apparent-front-copper';
 layer.castShadow=layer.receiveShadow=false;layer.raycast=()=>{};
 // The narrow left edge beside the card guide is outside the lower optical
 // mask. Give the seven clear donor ridges physical, non-pickable geometry.
 const renderFrags=(lines,name)=>{
 const points=[],indices=[];
 for(const line of lines){
  const base=points.length/3;
  for(let i=0;i<line.length;i++){
   const [u,v]=line[i],a=line[Math.max(0,i-1)],b=line[Math.min(i+1,line.length-1)];
   const normal=new THREE.Vector2(a[1]-b[1],b[0]-a[0]).normalize().multiplyScalar(.72);
   for(const sign of [-1,1])points.push((u/w-.5+sign*normal.x/w)*width,boardTop+.00014,(v/h-.5+sign*normal.y/h)*depth);
   if(i){const k=base+i*2;indices.push(k-2,k,k-1,k-1,k,k+1);}
  }
 }
 const routes=new THREE.BufferGeometry();
 routes.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
 routes.setIndex(indices);routes.computeVertexNormals();
 const strips=mesh(routes,mat('#6abda0',{roughness:.68,metalness:.15,side:THREE.DoubleSide}),0,0,0,parent);
 strips.name=name;strips.userData.observedFragments=lines.length;
 strips.castShadow=strips.receiveShadow=false;strips.raycast=()=>{};
 };
 renderFrags(atariLeftFrags,'atari-mainboard-left-edge-copper');
 // Cyan centerlines seen in donor rows 125–135 beneath the rear contact
 // tab; stop at the socket edge rather than follow imagined hidden foil.
 const rearTails=[
  [[315,125],[314,131],[313,135]],[[346,125],[346,129],[344,131],[338,135]],
  [[395,125],[395,135]],[[417,125],[418,135]],
  [[456,125],[456,135]],[[472,125],[472,135]],
  [[528,125],[528,135]],[[544,125],[544,135]],
  [[607,125],[606,135]],[[622,125],[622,135]],
  [[638,125],[637,135]],[[653,125],[653,135]],
  [[669,125],[669,135]],[[684,125],[684,135]],
  [[700,125],[700,135]],[[730,125],[731,135]],
 ];
 renderFrags(rearTails,'atari-mainboard-rear-edge-copper');
 const group=new THREE.Group();group.name='atari-mainboard-fitted-parts';parent.add(group);
 group.userData.scope={bodies:a8BoardParts.length,apparentCopperPixels:lit};
 const finish={};for(const [k,c] of Object.entries({
  red:'#b77d68',yellow:'#c8a74a',brown:'#aa7c49',green:'#4c6a32',blue:'#5e9295',
  cream:'#c5b88a',white:'#d6cda7',silver:'#9c9b94',black:'#242524',adjuster:'#842d27',
  port:'#191a18',connector:'#7c432d',wire:'#acac9a',stripe:'#3d3528',inset:'#0d100e'
 })) finish[k]=mat(c,{roughness:.68,metalness:['silver','wire'].includes(k)?.42:.06});
 const s=width/w,nodes=[]; // nodes[i] is the frame for a8BoardParts[i]
 for(const [kind,px,py,len,span,axis] of a8BoardParts){
  const n=new THREE.Group();n.position.set((px/w-.5)*width,boardTop,(py/h-.5)*depth);
  n.rotation.y=axis==='v'?Math.PI/2:0;
  group.add(n);nodes.push(n);
  const d=span*s,l=len*s,f=finish[kind];
  const tube=(r,t,x,y,colour,z=0)=>{const o=cylinder(r,t,x,y,z,colour,n);o.rotation.z=Math.PI/2;return o;};
  if(kind==='port'){
   box(l*.97,34*s,d*.78,0,17*s,0,f,n);
   box(l*.68,28*s,d*.26,0,17*s,d*.49,f,n);
   box(l*.55,13*s,d*.04,0,16*s,d*.63,finish.inset,n);
   for(const [rows,y] of [[5,18],[4,13.5]])for(let i=0;i<rows;i++)box(3*s,1.5*s,s,(i-(rows-1)/2)*l*.09,y*s,d*.653,finish.wire,n);
  }else if(kind==='connector'){
   if(axis==='v'&&px===854&&py===886){
    // J115 silk is beside an observed 22-contact side-facing socket.
    n.position.set((849/w-.5)*width,boardTop,(869/h-.5)*depth);
    addAtariMainboardJ115({node:n,s,box,mat,finish});
    continue;
   }
   box(l,14*s,d,0,7*s,0,f,n);
   const keyboard=axis==='h'&&px===548&&py===1146; // Visible J106 silkscreen and connector on the donor.
   const pins=keyboard?ATARI_J106.positions:Math.round(len/9);
   if(keyboard){
    n.name='atari800-mainboard-j106';
    n.userData.positionCount=pins;
    n.userData.contactPitch=l/pins;
   }
   for(let i=0;i<pins;i++){
    const x=((i+.5)/pins-.5)*l;
    if(keyboard){
     box(2*s,7*s,2*s,x,17*s,0,finish.silver,n);
     box(2*s,2*s,d*.62,x,20.5*s,-d*.22,finish.silver,n);
    }else box(2*s,2*s,d*.42,x,14*s,0,finish.inset,n);
   }
  }else if(kind==='adjuster'){
   box(l,8*s,d,0,4*s,0,f,n);
   cylinder(d*.36,9*s,0,9.5*s,0,f,n);
   box(d*.45,1.3*s,d*.06,0,14.1*s,0,finish.inset,n);
  }else if(kind==='green'&&span>28){
   box(l,17*s,d,0,8.5*s,0,f,n);
  }else if(kind==='silver'){
   cylinder(d*.46,15*s,0,7.5*s,0,f,n);
  }else{
   const radius=d*.45;
   tube(s*1.05,l*1.16,0,1.7*s,finish.wire);
   tube(radius,l*.77,0,radius+s*.45,f);
   if(['red','yellow','brown'].includes(kind))for(const v of [-.18,.13,.25])
    tube(radius*1.035,l*.05,l*v,radius+s*.45,finish.stripe);
  }
 }
 if(teardownChips){
  const pick=new THREE.Group();pick.name='atari-mainboard-teardown-pick-proxies';parent.add(pick);
  // material.visible=false skips drawing but Mesh.raycast still tests the box.
  const pickMat=mat('#000000',{visible:false,depthWrite:false,colorWrite:false});
  for(const [i,[kind,px,py,len,span,axis]] of a8BoardParts.entries()){
   const n=nodes[i];
   // Named assemblies (J106, J115) are already registered; skip them.
   if(n.name||(kind==='connector'&&axis==='v'&&px===854&&py===886))continue;
   const d=span*s,l=len*s;
   // Proxy size follows the visible body only. Titles name the part class the
   // optical data draws and the first sentence teaches what that class does.
   // No reference, value, role or pin assignment is asserted.
   let pl=l,ph=14*s,pd=d,yc,label,teach;
   if(kind==='port'){pl=l*.97;ph=34*s;pd=d*.78;label='Nine-contact port socket';
    teach='A socket that a plug seats into. It is drawn with nine contacts, five over four, the layout of an Atari controller socket, which carries joystick direction and button lines or paddle lines; whether this one is a controller port is not confirmed.';}
   else if(kind==='connector'){label='Connector housing';
    teach='A connector joins this board to another board, a cable or a card by pressing rows of contacts together.';}
   else if(kind==='adjuster'){label='Adjuster (trimmer)';
    teach='An adjustable part whose setting is tuned once, at assembly or service, to trim a timing or level; what it trims here is not identified.';}
   else if(kind==='green'&&span>28){ph=17*s;label='Green box-body component';
    teach='A rectangular-bodied part, a shape used by capacitors and similar parts that store charge or filter noise; which one this is is not identified.';}
   else if(kind==='silver'){pl=pd=d*.92;ph=15*s;label='Metal can component';
    teach='A metal-can part, a shape used by electrolytic capacitors and crystals; which one this is is not identified.';}
   else{const radius=d*.45;pl=l*.77;ph=pd=radius*2;yc=radius+s*.45;label='Axial-lead component';
    teach='A two-lead part that is usually a resistor (limits current), a diode (passes current one way) or a capacitor (stores charge); the drawn color stripes are appearance only.';}
   const base=`atari-mainboard-${kind}-${px}-${py}`;
   let id=base;for(let k=2;teardownChips.has(id);k++)id=`${base}-${k}`;
   const proxy=box(pl,ph,pd,n.position.x,boardTop+(yc??ph/2),n.position.z,pickMat,pick);
   proxy.rotation.y=n.rotation.y;proxy.name='atari-mainboard-pick-'+id;
   proxy.castShadow=proxy.receiveShadow=false;proxy.userData.teardownChip=id;
   teardownChips.set(id,{body:proxy,backing:n,label,info:
    `${teach} Drawn as a ${kind}-class part from the photographed Atari 800 motherboard parts list. Reference, value and pin assignments are not asserted. Family context: Atari 400/800 Field Service Manual, June 1982 (retrotechwiki.com/Atari_400_800_Field_Service_Manual_June_82).`});
  }
 }
 addAtariMainboardJ114({parent,width,depth,boardTop,mesh,box,mat});
 // Leave the named contact assembly intact for inspection and tests.
 const j115=group.getObjectByName('atari800-mainboard-j115');
 group.remove(j115);parent.add(j115);
 j115.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 batch(group);group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return {group,layer};
}
