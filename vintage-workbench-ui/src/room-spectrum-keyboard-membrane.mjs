import * as THREE from './vendor/three.module.js';

// Approximate rubber-key 48K membrane hardware. These are 3D tails, not PCB
// nets; their attachment to the lid stays rigid through the cover animation.
const tails = [
 {id:'kb1', contacts:5, width:.045, path:[[-.223,.071,.011],[-.223,.058,.019],[-.216,.035,.032],[-.210,.026,.040],[-.203,.022,.052]]},
 {id:'kb2', contacts:8, width:.070, path:[[.208,.071,.060],[.207,.056,.071],[.216,.037,.083],[.225,.026,.096],[.232,.022,.110]]},
];

function ribbonGeometry(points,width,offset=0,start=0,end=1){
 const steps=16, vertices=[],index=[];
 for(let i=0;i<=steps;i++){
  const point=points.getPoint(start+(end-start)*i/steps);
  for(const side of [-1,1])vertices.push(point.x+offset+side*width/2,point.y,point.z);
  if(i){
   const j=i*2;index.push(j-2,j-1,j,j-1,j+1,j);
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setIndex(index);
 geometry.computeVertexNormals();
 return geometry;
}

export function buildSpectrumKeyboardMembrane({lid,mesh,box,mat}){
 const group=new THREE.Group();group.name='spectrum-keyboard-membrane';lid.add(group);
 group.userData.coverSideOnly=true;
 const support=mat('#2d2d31',{roughness:.82}), polymer=mat('#6e6453',{side:THREE.DoubleSide,roughness:.68});
 const silver=mat('#b1a999',{side:THREE.DoubleSide,metalness:.35,roughness:.54});
 box(.798,.004,.343,0,.071,-.009,support,group).name='spectrum-membrane-backing';
 for(const {id,contacts,width,path} of tails){
  const tail=new THREE.Group();tail.name='spectrum-keyboard-membrane-'+id;
  tail.userData.contactCount=contacts;
  tail.userData.socket='spectrum-fitted-'+id;
  tail.userData.isDetached=true;
  group.add(tail);
  const makeCurve=dy=>new THREE.CatmullRomCurve3(path.map(([x,y,z])=>new THREE.Vector3(x,y+dy,z)));
  mesh(ribbonGeometry(makeCurve(0),width),polymer,0,0,0,tail).name='spectrum-flex-substrate';
  mesh(ribbonGeometry(makeCurve(.00065),width),polymer,0,0,0,tail);
  const contactFace=makeCurve(-.0005);
  for(let i=0;i<contacts;i++){
   const offset=((i+.5)/contacts-.5)*width*.83;
   mesh(ribbonGeometry(contactFace,width*.42/contacts,offset,.72,1),silver,0,0,0,tail).name='spectrum-flex-contact';
  }
 }
 group.traverse(object=>{if(object.isMesh){object.raycast=()=>{};object.castShadow=false;}});
 return group;
}
