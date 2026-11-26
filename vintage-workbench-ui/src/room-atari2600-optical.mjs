import * as THREE from './vendor/three.module.js';
import { ATARI2600_REAR_RELIEF, ATARI2600_REAR_RELIEF_SIZE } from './atari2600-rev16-rear-relief-data.mjs';
import { atari2600Optical } from './atari2600-rev16-optical-data.mjs';
import { addAtari2600ObservedRearTracks } from './room-atari2600-rear-tracks.mjs';

const source='https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg';

export function decodeAtari2600Optical(face) {
 if(!Object.hasOwn(atari2600Optical.bits,face))return null;
 const [width,height]=atari2600Optical.size;
 const compressed=atob(atari2600Optical.bits[face]);
 const data=new Uint8Array(width*height*4);
 data.fill(255);
 let start=0;
 for(let index=0;index<compressed.length;){
  let word=0,shift=0,byte;
  do {
   if(index>=compressed.length||shift>21)throw new Error('Invalid Rev.16 optical silhouette');
   byte=compressed.charCodeAt(index++);
   word+=(byte&127)*2**shift;
   shift+=7;
  } while(byte&128);
  const count=word>>1,end=start+count;
  if(count<=0||end>width*height)throw new Error('Invalid Rev.16 silhouette run');
  if(!(word&1))for(let i=start;i<end;i++)data[i*4+3]=0;
  start=end;
 }
 if(start!==width*height)throw new Error('Incomplete Rev.16 optical silhouette');
 return {data,width,height};
}

/** Binary mask only, no donor photograph or claimed continuity. Geometry clips the mask at plate edges/holes. */
export function addAtari2600OpticalSurface({face,plate,width,depth,parent,mesh,mat}) {
 const proxy=plate?.geometry?.parameters;
 const thickness=proxy?.options?.depth;
 if(!Number.isFinite(thickness)||thickness<=0||![width,depth].every(n=>Number.isFinite(n)&&n>0))return null;
 const input=decodeAtari2600Optical(face);
 if(!input||!proxy.shapes?.extractPoints)return null;
 const shape=new THREE.ShapeGeometry(proxy.shapes,12);
 const {position,uv}=shape.attributes;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/width+.5,.5-position.getY(i)/depth);
 const atlas=new THREE.DataTexture(input.data,input.width,input.height,THREE.RGBAFormat);
 atlas.magFilter=atlas.minFilter=THREE.LinearFilter;
 atlas.needsUpdate=true;
 const rear=face==='rear';
 const material=mat(rear?'#9c8751':'#79a081',{map:atlas,alphaTest:.48,side:rear?THREE.BackSide:THREE.FrontSide,roughness:.67,metalness:.16});
 material.addEventListener('dispose',()=>atlas.dispose());
 const layer=mesh(shape,material,plate.position.x,plate.position.y+(rear?-.00007:thickness+.00007),plate.position.z,parent);
 layer.rotation.copy(plate.rotation);
 layer.name='atari2600-rev16-rough-optical-'+face;
 layer.userData.scope='Approximate visible donor artwork only; no continuity under parts or the shield.';
 layer.castShadow=false;
 layer.receiveShadow=false;
 layer.raycast=()=>{};
 return layer;
}

/** Approximate metal volumes at observed solder joints. Still non-interactive. */
function addAtari2600SolderRelief({parent, width, depth, mat}) {
 const [pixelWidth,pixelDepth]=ATARI2600_REAR_RELIEF_SIZE;
 const geometry=new THREE.SphereGeometry(1,10,6,0,Math.PI*2,Math.PI/2,Math.PI/2);
 const count=ATARI2600_REAR_RELIEF.reduce((sum,[,,points])=>sum+points.length,0);
 const solder=new THREE.InstancedMesh(geometry,mat('#b8b6a4',{metalness:.55,roughness:.5}),count);
 const pose=new THREE.Object3D();
 let index=0;
 for(const [,radius,points] of ATARI2600_REAR_RELIEF){
  for(const [x,z] of points){
   pose.position.set((x/pixelWidth-.5)*width,-.00045,(z/pixelDepth-.5)*depth);
   pose.scale.set(width*radius/pixelWidth,width*radius/pixelWidth*.42,depth*radius/pixelDepth*.81);
   pose.updateMatrix();
   solder.setMatrixAt(index++,pose.matrix);
  }
 }
 solder.name='atari2600-rev16-observed-solder-relief';
 solder.instanceMatrix.needsUpdate=true;
 solder.raycast=()=>{};
 parent.add(solder);
}

/** Detached turn-over study. Keep the photographed lower EMI shield opaque. */
export function buildAtari2600RearView({sourceView,parent,mesh,box,mat,floor}) {
 if(sourceView?.photo?.key!=='atari2600'||sourceView.photo.source!==source)return null;
 const {surface,width,depth}=sourceView;
 const thickness=surface?.geometry?.parameters?.options?.depth;
 if(!Number.isFinite(thickness)||thickness<=0||!Number.isFinite(floor))return null;
 parent.name='atari2600-rev16-detached-underview';
 parent.rotation.z=Math.PI;
 parent.position.y=floor+thickness;
 const plate=mesh(surface.geometry.clone(),surface.material,0,0,0,parent);
 plate.rotation.copy(surface.rotation);
 plate.name='teardown-pcb';
 plate.userData.photoAspect=width/depth;
 addAtari2600OpticalSurface({face:'rear',plate,width,depth,parent,mesh,mat});
 const paths=addAtari2600ObservedRearTracks({width,depth,boardBottom:-.0002,parent,mat});
 paths.visible=true;
 addAtari2600SolderRelief({parent,width,depth,mat});
 const shieldDepth=depth*.045;
 const shield=box(width*.406,shieldDepth,depth*.606,width*.002,-shieldDepth/2,depth*.043,mat('#a8a69c',{metalness:.40,roughness:.63}),parent);
 shield.name='atari2600-rev16-lower-emi-shield';
 shield.raycast=()=>{};
 const lip=box(width*.405,shieldDepth*.45,depth*.059,width*.002,-shieldDepth*.34,depth*.375,
  mat('#8f8b80',{metalness:.42,roughness:.65}),parent);
 lip.name='atari2600-rev16-lower-emi-shield-fold';
 lip.rotation.x=-.17;
 lip.raycast=()=>{};
 return {plate,width,depth,top:-shieldDepth};
}
