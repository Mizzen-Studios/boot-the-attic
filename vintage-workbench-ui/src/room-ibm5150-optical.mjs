import * as THREE from './vendor/three.module.js';
import {ibmOpticalBits, ibmOpticalSize, ibmOpticalPixelCount} from './ibm5150-optical-data.mjs';

/** Binary artwork, not a photograph or an inferred circuit netlist. */
export function decodeIbm5150Optical(){
 const [width,height]=ibmOpticalSize,bytes=atob(ibmOpticalBits);
 const rgba=new Uint8Array(width*height*4).fill(255);
 let cursor=0,position=0,visible=0;
 while(cursor<bytes.length){
  let word=0,shift=0,byte;
  do{
   if(cursor===bytes.length||shift>21)throw Error('Invalid IBM 5150 optical artwork');
   byte=bytes.charCodeAt(cursor++);
   word+=(byte&127)*2**shift;shift+=7;
  }while(byte&128);
  const length=word>>1,end=position+length;
  if(!length||end>width*height)throw Error('Invalid IBM 5150 optical artwork run');
  if(word&1)visible+=length;
  else for(let i=position;i<end;i++)rgba[i*4+3]=0;
  position=end;
 }
 if(position!==width*height||visible!==ibmOpticalPixelCount)throw Error('Incomplete IBM 5150 optical artwork');
 return {rgba,width,height,visible};
}

export function addIbm5150Optical({width,depth,boardTop,layer,mat}){
 const {rgba,width:columns,height:rows}=decodeIbm5150Optical();
 const map=new THREE.DataTexture(rgba,columns,rows,THREE.RGBAFormat);
 map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 const geometry=new THREE.PlaneGeometry(width,depth);
 // The source is stored top row first. DataTexture has flipY disabled.
 const uv=geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
 const material=mat('#387e73',{map,alphaTest:.44,roughness:.68,metalness:.16});
 material.addEventListener('dispose',()=>map.dispose());
 const copper=new THREE.Mesh(geometry,material);
 copper.name='ibm5150-approx-optical-front';
 copper.rotation.x=-Math.PI/2;copper.position.y=boardTop+.00013;
 copper.castShadow=false;copper.receiveShadow=false;copper.raycast=()=>{};
 layer.add(copper);
 return copper;
}
