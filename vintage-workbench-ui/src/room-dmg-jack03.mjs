import * as THREE from './vendor/three.module.js';
import { packed, rearNets } from './dmg-jack03-exhibit-data.mjs';

const TYPES = {5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
let decoded;
function decodeExhibit(){
 if(decoded)return decoded;
 const raw=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
 const view=new DataView(raw.buffer);
 const length=view.getUint32(12,true),start=20+length;
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==raw.length||
    view.getUint32(16,true)!==0x4e4f534a||view.getUint32(start+4,true)!==0x004e4942)throw Error('Invalid embedded JACK03');
 const gltf=JSON.parse(new TextDecoder().decode(raw.subarray(20,start)));
 function field(accessor,components){
  const a=gltf.accessors[accessor], b=gltf.bufferViews[a.bufferView], T=TYPES[a.componentType];
  const offset=(b.byteOffset||0)+(a.byteOffset||0);
  if(!T||b.buffer!==0||b.byteStride||offset+T.BYTES_PER_ELEMENT*a.count*components>raw.length-start-8)
   throw Error('Unexpected embedded JACK03 geometry');
  return new THREE.BufferAttribute(new T(raw.buffer,start+8+offset,a.count*components),components);
 }
 // Only POSITION, NORMAL and triangle indices exist in this fixed, untextured
 // study format. Verify all nodes are independent rigid meshes, no scene graph
 // or unsupported glTF extension can be silently applied.
 const meshes=gltf.nodes.map(n=>{
  if(n.children||n.matrix)throw Error('Unexpected JACK03 node hierarchy');
  const m=gltf.meshes[n.mesh];
  if(m.primitives.length!==1)throw Error('Unexpected JACK03 material layout');
  const primitive=m.primitives[0];
  if(primitive.mode!==undefined&&primitive.mode!==4)throw Error('Expected triangles');
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',field(primitive.attributes.POSITION,3));
  geometry.setAttribute('normal',field(primitive.attributes.NORMAL,3));
  geometry.setIndex(field(primitive.indices,1));
  geometry.computeBoundingBox();
  return {n,geometry,pbr:gltf.materials[primitive.material].pbrMetallicRoughness};
 });
 if(!meshes.some(m=>m.n.name==='body')||!meshes.some(m=>m.n.name==='backCopper')||
    meshes.filter(m=>m.n.extras?.pin).length!==14)throw Error('Incomplete JACK03 mesh');
 return decoded=meshes;
}
export const JACK03_CHIPS=[
 ['dmg-jack-socket','3.5 mm stereo socket','Headphone connector','Carries left and right audio. Its switch tells the Game Boy whether headphones are plugged in. The unseen contact shapes are not modelled.'],
 ['dmg-jack-l1','L1 · 3.3 µH','Left audio choke','Filters high-frequency noise from the left audio channel before the coupling capacitor.'],
 ['dmg-jack-l2','L2 · 3.3 µH','Right audio choke','Filters high-frequency noise from the right audio channel before the coupling capacitor.'],
 ['dmg-jack-l3','L3 · 3.3 µH','Return choke','Connects the headphone return to the board ground through a choke.'],
 ['dmg-jack-c1','C1 · 100 µF / 6.3 V','Left coupling capacitor','Passes the audio signal while blocking the DC bias from the left headphone contact.'],
 ['dmg-jack-c2','C2 · 100 µF / 6.3 V','Right coupling capacitor','Passes the audio signal while blocking the DC bias from the right headphone contact.'],
 ['dmg-jack-j1','J1 · 4-wire harness','Mainboard connection','The white lead carries switch detect. The black leads carry ground, right audio and left audio, in that order from the white lead. The full cable route is omitted.'],
];
const partFor=n=>{
 if(n.name.startsWith('18400 small jack')||n.name.includes('jack nose (study)'))return 'dmg-jack-socket';
 if(n.extras?.reference==='J1')return 'dmg-jack-j1';
 const known=n.name.match(/^([LC][123])(?: |[.])/);
 return known?'dmg-jack-'+known[1].toLowerCase():null;
};


export const JACK03_INSTALLED_CHIP=[
 'dmg-jack-installed-socket','3.5 mm socket · JACK 03','Headphone connector',
 'The board sits solder-side up in the opened rear housing. The socket projects through the lower edge; the chokes and capacitors are on the hidden component side.'
];

/**
 * Seat the photographic JACK03 reconstruction in the approximate scene shell.
 * This is the registered plan pose, not physical clearance certification:
 * depth is chosen to keep the fitted component/harness envelope within the
 * procedural shell and is intentionally distinct from the detached exhibit.
 */
export function buildDmgJack03Installed({parent,mat,mesh,box,cylinder,floor,w,d}){
 const model=new THREE.Group();model.name='dmg-jack03-installed';parent.add(model);
 const copperY=floor+.059;
 const local=(x,z)=>new THREE.Vector3(w*(x/90-.5),copperY,d*(z/148-.5));
 const origin=local(17.803877,145.971517);
 const sx=w*1000/90,sz=d*1000/148;
 model.matrix.set(-1.060974176*sx,0,.001971891*sx,origin.x,
   0,-sx,0,copperY,
   .015355838*sz,0,1.079478217*sz,origin.z,
   0,0,0,1);
 model.matrixAutoUpdate=false;
 let plate,socket;
 for(const {n,geometry,pbr={}} of decodeExhibit()){
  const [r,g,b]=pbr.baseColorFactor||[.5,.5,.5];
  const color='#'+new THREE.Color().setRGB(r,g,b).getHexString();
  const material=mat(color,{metalness:pbr.metallicFactor??0,roughness:pbr.roughnessFactor??.62});
  const o=mesh(geometry,material,0,0,0,model);o.name='dmg-jack-installed-'+n.name;
  if(n.translation)o.position.fromArray(n.translation);
  if(n.rotation)o.quaternion.fromArray(n.rotation);
  if(n.scale)o.scale.fromArray(n.scale);
  if(n.name==='body'){plate=o;plate.name='dmg-jack-installed-pcb';plate.userData.installedStudy=true;}
  if(n.name==='backCopper'){
   o.name='dmg-jack-installed-rear-copper';o.userData.copperRegions=[...rearNets];
   o.raycast=()=>{};o.castShadow=false;
  }
  if(n.extras?.pin)o.userData.jack03Pin={ref:n.extras.reference,pin:n.extras.pin,group:n.extras.sourceCopperGroup};
  if(partFor(n)==='dmg-jack-socket'){
   if(n.name.includes('jack nose (study)')){
    socket=o;socket.name='teardown-chip-'+JACK03_INSTALLED_CHIP[0];socket.userData.teardownChip=JACK03_INSTALLED_CHIP[0];
   }
  }
 }
 const boss=mat('#b3b1a0',{roughness:.74}), screw=mat('#9e9c89',{metalness:.55,roughness:.53});
 const pins=[[36.098,141.240],[53.208,141.084]];
 for(const [pinX,pinZ] of pins){
  const {x,z}=local(pinX,pinZ);
  const lower=cylinder(w*.0205,copperY-floor-.012,x,(floor+copperY-.012)*.5,z,boss,parent);
  lower.name='dmg-jack-installed-boss';
  const head=cylinder(w*.012,.005,x,copperY+.005,z,screw,parent);
  head.name='dmg-jack-installed-screw';
 }
 // 4-wire harness: the source-backed stubs remain unmodified. Extend toward
 // the adjacent CPU-board region along its wrap route, not through the shell.
 const wireMats=[mat('#c9c8af'),mat('#373a35')];
 for(let i=0;i<4;i++){
  const {x,z}=local(37+i*2.8,130.6);
  const bends=[[x,copperY-.042,z],[x,copperY-.040,z-.014],[x+.024,copperY-.037,z-.054],
   [x+.043,copperY-.016,z-.110],[x+.063,copperY-.008,z-.164]];
  const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bends.map(p=>new THREE.Vector3(...p))),20,w*.0018,5);
  mesh(g,wireMats[i?1:0],0,0,0,parent).name='dmg-jack-installed-harness-'+(i+1);
 }
 const center=local(40,138);center.y+=.018;
 const visibleHit=box(w*.055,.003,d*.028,local(44.5,148).x,copperY-.004,local(44.5,148).z,mat('#000',{visible:false}),parent);
 visibleHit.name='teardown-region-'+JACK03_INSTALLED_CHIP[0];visibleHit.userData.teardownChip=JACK03_INSTALLED_CHIP[0];
 visibleHit.castShadow=visibleHit.receiveShadow=false;
 const points=[[40,144],[49,144],[49,150],[40,150]].map(([x,z])=>local(x,z).add(new THREE.Vector3(0,.012,0)));
 const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#ffd77d',toneMapped:false,depthTest:false}));
 backing.visible=false;backing.raycast=()=>{};parent.add(backing);
 return {plate,width:w*.58,depth:d*.31,center,parts:new Map([[JACK03_INSTALLED_CHIP[0],{body:socket,backing}]])};
}

/** Detached on a display plinth, deliberately not seated in the enclosure. */
export function buildDmgJack03Exhibit({parent,mat,mesh,box,floor,solderFace}){
 const model=new THREE.Group();model.name='dmg-jack03-detached';
 const bodies=new Map();
 let plate;
 for(const {n,geometry,pbr={}} of decodeExhibit()){
  const [r,g,b]=pbr.baseColorFactor||[.5,.5,.5];
  const color='#'+new THREE.Color().setRGB(r,g,b).getHexString();
  const material=mat(color,{metalness:pbr.metallicFactor??0,roughness:pbr.roughnessFactor??.62});
  const o=mesh(geometry,material,0,0,0,model);o.name='dmg-jack03-'+n.name;
  if(n.translation)o.position.fromArray(n.translation);
  if(n.rotation)o.quaternion.fromArray(n.rotation);
  if(n.scale)o.scale.fromArray(n.scale);
  if(n.name==='body'){plate=o;plate.name='teardown-pcb';plate.userData.detachedStudy=true;}
  if(n.name==='backCopper'){
   o.name='dmg-jack03-rear-copper';o.userData.copperRegions=[...rearNets];
   o.raycast=()=>{};o.castShadow=false;
  }
  if(n.extras?.pin)o.userData.jack03Pin={ref:n.extras.reference,pin:n.extras.pin,group:n.extras.sourceCopperGroup};
  const id=solderFace?null:partFor(n);
  if(id){
   o.userData.teardownChip=id;
   const list=bodies.get(id)||[];list.push(o);bodies.set(id,list);
  }
 }
 if(solderFace)model.rotation.z=Math.PI;
 model.updateMatrixWorld(true);
 const bound=new THREE.Box3().setFromObject(model),size=bound.getSize(new THREE.Vector3()),middle=bound.getCenter(new THREE.Vector3());
 const scale=.41/size.x,support=.047;
 model.scale.setScalar(scale);
 model.position.set(-middle.x*scale,floor+support-bound.min.y*scale,-middle.z*scale);
 const stand=box(.39,support,size.z*scale*.82,0,floor+support/2,0,mat('#202629',{roughness:.82}),parent);
 stand.name='dmg-jack03-display-plinth';
 model.updateMatrixWorld(true);
 const parts=new Map();
 for(const [id,objects] of bodies){
  const partBound=new THREE.Box3();
  for(const o of objects)partBound.union(new THREE.Box3().setFromObject(o));
  const {min,max}=partBound;
  const pts=[[min.x,min.z],[max.x,min.z],[max.x,max.z],[min.x,max.z]]
   .map(([x,z])=>new THREE.Vector3(x,max.y+.005,z));
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
   new THREE.LineBasicMaterial({color:'#ffd77d',toneMapped:false,depthTest:false}));
  backing.visible=false;backing.raycast=()=>{};parent.add(backing);
  objects[0].name="teardown-chip-"+id;
  parts.set(id,{body:objects[0],backing});
 }
 parent.add(model);
 const width=size.x*scale,depth=size.z*scale;
 plate.userData.photoAspect=width/depth;
 return {plate,width,depth,parts,center:new THREE.Vector3(0,floor+support+size.y*scale/2,0)};
}
