import * as THREE from './vendor/three.module.js';
import { ATARI2600_POPULATION, ATARI2600_POPULATION_SOURCE, ATARI2600_VISIBLE_COPPER } from './room-atari2600-population-data.mjs';

const axialFinishes = Object.freeze({
  'cap-axial':['#c7b56d','#777963','#a52f32','#2b251c'],
  'pink-axial':['#b88883','#8a3d33','#4f3631','#2c2e2d'],
  'amber-axial':['#bf9144'],
  resistor:['#b68d62','#864b34','#aa4736','#2f2e26'],
  film:['#335e46'],
  bead:['#353833'],
  diode:['#9f604c','#242622'],
  'large-axial':['#292a29','#858982'],
  'glass-cap':['#a4a7a2','#95968e'],
  'film-coil':['#599378','#35443a','#98614e','#2a3431'],
});
const proxyHeight = Object.freeze({
  de9:38,'power-jack':28,'rf-jack':20,slide:22,toggle:23,
  'rf-box':70,dip8:12,'small-board':11,to220:12,trimmer:35,electrolytic:34,to92:16,crystal:18,coil:25,
});

/** Build one static, batched set of photo-located rough packages.
 * No named study component or original copper layer is rebuilt here.
 */
export function addAtari2600Population({width,depth,boardTop,parent,box,cylinder,mat,batch}){
  const root=new THREE.Group();root.name='atari2600-rev16-fitted-population';parent.add(root);
  const [imageWidth,imageHeight]=ATARI2600_POPULATION_SOURCE.documentedPhotoPlane;
  const sx=width/imageWidth,sz=depth/imageHeight,sy=Math.min(sx,sz);
  const finish = (color,opts={})=>mat(color,{roughness:.55,...opts});
  const tin=finish('#afa99e',{metalness:.61}),steel=finish('#909184',{metalness:.69,roughness:.41});
  const dark=finish('#262725'),rubber=finish('#464846');
  const board=finish('#387655'),fr4=finish('#a28650'),red=finish('#9c3d33');
  const tone=new Map();
  const colored=hex=>{
    if(!tone.has(hex))tone.set(hex,finish(hex));
    return tone.get(hex);
  };
  root.userData.population=ATARI2600_POPULATION;
  root.userData.scope='Photo and Rev. 16 service-silkscreen placement; package and lead heights are visual proxies.';
  const stack=(r,h,x,y,z,m,p)=>cylinder(r,h,x,y,z,m,p);
  const hor=(r,l,x,y,z,m,p)=>{const o=stack(r,l,x,y,z,m,p);o.rotation.z=Math.PI/2;return o;};
  const block=(w,h,d,x,y,z,m,p)=>box(w,h,d,x,y,z,m,p);

  for(const [ref,kind,px,py,length,widthPx,angle,pitch] of ATARI2600_POPULATION){
    const n=new THREE.Group();n.name='atari2600-rev16-fitted-'+ref;
    n.userData.photoPlacement={ref,kind,centerPx:[px,py]};
    n.position.set(px*sx-width/2,boardTop,py*sz-depth/2);
    // Room photo frame has near square pixels. Preserve the optical body axis
    // even where source aspect and displayed aspect differ slightly.
    const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const w=length*Math.hypot(c*sx,s*sz),d=widthPx*Math.hypot(s*sx,c*sz);
    n.rotation.y=-Math.atan2(s*sz,c*sx);
    root.add(n);
    if(Object.hasOwn(axialFinishes,kind)){
      const colors=axialFinishes[kind];
      const r=d*.48,y=r+sy*1.3;
      hor(r,w,0,y,0,colored(colors[0]),n);
      for(const [i,stripe] of colors.slice(1).entries())
        hor(r*1.006,w*.073,(-.32+i*.22)*w,y,0,colored(stripe),n);
      const fullPitch=pitch*Math.hypot(c*sx,s*sz);
      const extension=(fullPitch-w)/2;
      if(extension>0){
        for(const sign of [-1,1]){
          hor(Math.min(sy*2,r*.23),extension,sign*(w/2+extension/2),y,0,tin,n);
          stack(Math.min(sy*2,r*.23),y,sign*fullPitch/2,y/2,0,tin,n);
          stack(sy*3.1,sy*.9,sign*fullPitch/2,sy*.55,0,tin,n);
        }
      }
      continue;
    }
    const h=proxyHeight[kind]*sy;
    if(kind==='toggle'){
      block(w*.96,h*.61,d*.94,0,h*.305,0,steel,n);
      stack(Math.min(w,d)*.46,h*.58,0,h*.79,0,rubber,n);
      stack(Math.min(w,d)*.138,h*1.27,0,h*1.42,0,tin,n);
    }else if(kind==='slide'){
      block(w,h*.49,d,0,h*.245,0,dark,n);
      block(w*.25,h*.65,d*.54,0,h*.78,-d*.15,rubber,n);
    }else if(kind==='de9'){
      block(w,h*.55,d*.59,0,h*.275,-d*.20,dark,n);
      block(w*.58,h*.86,d*.63,0,h*.43,d*.13,rubber,n);
    }else if(kind==='dip8'){
      block(w*.88,h,d,0,h/2,0,dark,n);
      for(const side of [-1,1])for(let j=0;j<4;j++)
        block(w*.09,h*.36,d*.32,(-.33+j*.22)*w,h*.31,side*d*.59,tin,n);
    }else if(kind==='rf-box'){
      block(w,h,d,0,h/2,0,steel,n);
      block(w*.98,h*.072,d*.98,0,h*.994,0,tin,n);
    }else if(kind==='power-jack'){
      block(w,h*.78,d,0,h*.39,0,dark,n);
      const collar=stack(w*.35,d*.34,0,h*.55,-d*.54,steel,n);collar.rotation.x=Math.PI/2;
    }else if(kind==='rf-jack'||kind==='trimmer'||kind==='coil'||kind==='electrolytic'){
      const radius=Math.min(w,d)*.49;
      if(kind==='trimmer')block(w,h*.40,d,0,h*.2,0,fr4,n);
      const skin=kind==='trimmer'?colored('#dedccc'):kind==='coil'?red:kind==='electrolytic'?colored('#304857'):steel;
      stack(radius,h,0,h/2,0,skin,n);
      stack(radius*.72,h*.075,0,h*1.008,0,kind==='electrolytic'?tin:dark,n);
    }else if(kind==='to220'){
      block(w,h*.21,d,0,h*.105,0,steel,n);
      block(w*.63,h,d*.94,-w*.15,h*.5,0,dark,n);
      stack(h*.51,h*.27,w*.32,h*.345,0,tin,n);
      for(let j=-1;j<=1;j++)block(w*.32,h*.20,d*.13,-w*.59,h*.23,j*d*.29,tin,n);
    }else if(kind==='to92'){
      stack(Math.min(w,d)*.47,h,0,h/2,0,dark,n);
    }else if(kind==='crystal'){
      block(w,h,d,0,h*.5,0,tin,n);
      block(w*.92,h*.07,d*.89,0,h*1.02,0,steel,n);
    }else if(kind==='small-board'){
      block(w,h*.36,d,0,h*.84,0,fr4,n);
      block(w,h*.12,d,0,h*1.04,0,board,n);
      for(const sign of [-1,1])block(w*.09,h,d*.08,sign*w*.37,h*.50,-d*.25,tin,n);
    }
  }
  batch(root);
  root.traverse(n=>{if(n.isMesh){n.raycast=()=>{};}});
  return root;
}

/** Optically visible top windows, separate from the three earlier measured fragments. */
export function addAtari2600BroadCopper({width,depth,boardTop,layer,mat}){
  const m=mat('#168278',{roughness:.59,metalness:.16,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const [imageWidth,imageHeight]=ATARI2600_POPULATION_SOURCE.documentedPhotoPlane;
  for(const [id,pixels] of ATARI2600_VISIBLE_COPPER){
    const shape=new THREE.Shape();
    pixels.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](
      (x/imageWidth-.5)*width,(.5-y/imageHeight)*depth));
    shape.closePath();
    const o=new THREE.Mesh(new THREE.ShapeGeometry(shape),m);
    o.name='atari2600-rev16-visible-copper-'+id;
    o.rotation.x=-Math.PI/2;o.position.y=boardTop+.00025;
    o.userData.scope='Observed masked top surface; approximate optical shape; no net identity.';
    o.raycast=()=>{};
    layer.add(o);
  }
}
