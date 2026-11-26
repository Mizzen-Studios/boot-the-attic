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
