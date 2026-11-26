import * as THREE from './vendor/three.module.js';
import { nesCpu07MaskSize,nesCpu07OpticalBits } from './nes-cpu07-optical-surface-data.mjs';

/** Decodes the bit-only optical artwork. It contains no RGB photograph. */
export function decodeNesCpu07OpticalSurface(face){
 if(!Object.hasOwn(nesCpu07OpticalBits,face))return null;
 const [w,h]=nesCpu07MaskSize;
 const map=atob(nesCpu07OpticalBits[face]),rgba=new Uint8Array(w*h*4);
 rgba.fill(255);
 let pixel=0;
 for(let i=0;i<map.length;){
  let word=0,shift=0,byte;
  do{
   if(i===map.length||shift>21)throw Error('Truncated NES optical artwork');
   byte=map.charCodeAt(i++);word+=(byte&127)*2**shift;shift+=7;
  }while(byte&128);
  const n=word>>1,stop=pixel+n;
  if(n<=0||stop>w*h)throw Error('Invalid NES optical artwork run');
  if(!(word&1))for(let j=pixel;j<stop;j++)rgba[j*4+3]=0;
  pixel=stop;
 }
 if(pixel!==w*h)throw Error('Incomplete NES optical artwork');
 return {data:rgba,width:w,height:h};
}

/** Apply appearance-only traces on the existing solid PCB proxy.
 * Approximate traced-looking surface geometry: no named/inferred nets.
 * ShapeGeometry trims the one-bit mask at every edge and through-hole.
 * The two faces use the component UV frame; the existing rear view flip
 * handles actual solder-side handedness without a second UV reflection.
 */
export function addNesCpu07OpticalSurface({face,plate,width,depth,parent,mesh,mat}){
 const input=decodeNesCpu07OpticalSurface(face);
 if(!input||!plate?.geometry?.parameters?.shapes?.extractPoints)return null;
 if(![width,depth].every(n=>Number.isFinite(n)&&n>0))return null;
 const geometry=new THREE.ShapeGeometry(plate.geometry.parameters.shapes,12);
 const position=geometry.attributes.position,uv=geometry.attributes.uv;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/width+.5,.5-position.getY(i)/depth);
 const map=new THREE.DataTexture(input.data,input.width,input.height,THREE.RGBAFormat);
 map.magFilter=THREE.LinearFilter;
 map.minFilter=THREE.LinearFilter;
 map.needsUpdate=true;
 const rear=face==='rear',dy=rear?-.00005:plate.geometry.parameters.options.depth+.00005;
 const material=mat('#9c8643',{map,alphaTest:.47,side:rear?THREE.BackSide:THREE.FrontSide,roughness:.71,metalness:.08});
 material.addEventListener("dispose",()=>map.dispose());
 const layer=mesh(geometry,material,plate.position.x,plate.position.y+dy,plate.position.z,parent);
 layer.rotation.copy(plate.rotation);
 layer.castShadow=false;layer.receiveShadow=false;layer.raycast=()=>{};
 layer.name='nes-cpu07-approx-optical-'+face;
 layer.userData.scope='Appearance mask traced from original donor; no inferred continuity.';
 return layer;
}
