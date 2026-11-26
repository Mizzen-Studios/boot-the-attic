import * as THREE from './vendor/three.module.js';
import {ATARI_J106} from './room-atari-keyboard.mjs';
import {a8BoardCopper,a8BoardParts,a8BoardPixels,a8BoardSize} from './atari800-mainboard-optical-data.mjs';
export function addAtariMainboardOptical({plate,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch}){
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
 const group=new THREE.Group();group.name='atari-mainboard-fitted-parts';parent.add(group);
 group.userData.scope={bodies:a8BoardParts.length,apparentCopperPixels:lit};
 const finish={};for(const [k,c] of Object.entries({
  red:'#b77d68',yellow:'#c8a74a',brown:'#aa7c49',green:'#4c6a32',blue:'#5e9295',
  cream:'#c5b88a',white:'#d6cda7',silver:'#9c9b94',black:'#242524',adjuster:'#842d27',
  port:'#191a18',connector:'#7c432d',wire:'#acac9a',stripe:'#3d3528',inset:'#0d100e'
 })) finish[k]=mat(c,{roughness:.68,metalness:['silver','wire'].includes(k)?.42:.06});
 const s=width/w;
 for(const [kind,px,py,len,span,axis] of a8BoardParts){
  const n=new THREE.Group();n.position.set((px/w-.5)*width,boardTop,(py/h-.5)*depth);
  n.rotation.y=axis==='v'?Math.PI/2:0;
  group.add(n);
  const d=span*s,l=len*s,f=finish[kind];
  const tube=(r,t,x,y,colour,z=0)=>{const o=cylinder(r,t,x,y,z,colour,n);o.rotation.z=Math.PI/2;return o;};
  if(kind==='port'){
   box(l*.97,34*s,d*.78,0,17*s,0,f,n);
   box(l*.68,28*s,d*.26,0,17*s,d*.49,f,n);
   box(l*.55,13*s,d*.04,0,16*s,d*.63,finish.inset,n);
   for(const [rows,y] of [[5,18],[4,13.5]])for(let i=0;i<rows;i++)box(3*s,1.5*s,s,(i-(rows-1)/2)*l*.09,y*s,d*.653,finish.wire,n);
  }else if(kind==='connector'){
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
 batch(group);group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return {group,layer};
}
