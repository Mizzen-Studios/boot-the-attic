import * as THREE from './vendor/three.module.js';
import {buildSpectrumKeyboardMembrane} from './room-spectrum-keyboard-membrane.mjs';

// Case seams in the room models' local coordinates. The cavities are visual
// reconstructions, not dimensional drawings or hardware disassembly guides.
const cases={
  nes:{w:.76,d:.54,r:.012,floor:.018,rim:.155,lip:.026,color:'#5d6060',lidBottom:.155},
  gameboy:{w:.70,d:1.16,r:.037,corner:.155,floor:-.114,rim:-.005,lip:.036,color:'#c4c3b7',lidBottom:-.01},
  spectrum:{w:.92,d:.56,r:.022,floor:.013,rim:.043,lip:.028,color:'#222329',lidBottom:.051},
  c64:{w:1.48,d:.62,r:.075,floor:.018,rim:.067,lip:.038,color:'#877b63',lidBottom:.065},
  dos:{w:1.21,d:.73,r:.023,floor:.014,rim:.192,lip:.024,color:'#858888',lidBottom:0},
  atari:{w:1.48,d:.76,r:.043,floor:.023,rim:.115,lip:.038,color:'#c8b58f',lidBottom:.113},
  atari2600:{w:.92,d:.53,r:.012,floor:.021,rim:.108,lip:.026,color:'#262626',lidBottom:.105},
};

const contour=(w,d,r,corner=r)=>{
  const x=w/2,z=d/2,points=[];
  for(const [a,b,t,rad] of [[x,z,0,corner],[-x,z,90,r],[-x,-z,180,r],[x,-z,270,r]]){
    for(let i=0;i<=5;i++){
      const angle=(t+18*i)*Math.PI/180;
      points.push([a-Math.sign(a)*rad+rad*Math.cos(angle),b-Math.sign(b)*rad+rad*Math.sin(angle)]);
    }
  }
  return points;
};
function path(target,points){
  points.forEach(([x,z],i)=>i?target.lineTo(x,-z):target.moveTo(x,-z));
  target.closePath();
}
export function buildTeardownCase({id,parent,box,mesh,mat}){
  const c=cases[id],{w,d,r,floor,rim,lip}=c;
  const group=new THREE.Group();group.name='teardown-lower-case';parent.add(group);
  const color=mat(c.color,{roughness:.61}),inside=mat(id==='dos'?'#696e6b':c.color,{roughness:.81});
  const outer=contour(w,d,r,c.corner);
  const inner=contour(w-2*lip,d-2*lip,Math.max(.008,r-lip),c.corner?c.corner-lip:undefined);
  function extrusion(name,y,height,material,outline,clearance=null){
    const shape=new THREE.Shape();path(shape,outline);
    if(clearance){const hole=new THREE.Path();path(hole,clearance.slice().reverse());shape.holes.push(hole);}
    const solid=mesh(new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}),material,0,y,0,group);
    solid.rotation.x=-Math.PI/2;solid.name=name;
  }
  extrusion('teardown-case-floor',floor-.015,.015,inside,outer);
  // The PC has a steel chassis beneath its removable steel U-cover. The
  // low side rails leave the planar and the rear I/O area visible.
  if(id==='gameboy'){
    // Rear housing has a thinner pocket near the JACK 03 laminate and an open
    // mouth at the case seam for the socket. Width/profile are scene scale only.
    const recess=[[.15,.544],[.125,.571],[-.25,.571],[-.274,.544]];
    const cavity=[...inner.slice(0,6),...recess,...inner.slice(6)];
    const low=-.034,high=.024,web=.005;
    const opening=[[low,d/2],...outer.slice(6),...outer.slice(0,6),[high,d/2],
      [high,.571],...cavity.slice(0,8).reverse(),...cavity.slice(8).reverse(),[low,.571]];
    extrusion('teardown-case-walls',floor,web,color,outer,cavity);
    extrusion('teardown-gameboy-wall-and-jack-aperture',floor+web,rim-floor-web,color,opening);
  }else extrusion('teardown-case-walls',floor,id==='dos'?.046:rim-floor,color,outer,inner);
  if(id==='dos'){
    const steel=mat('#aaa9a0',{metalness:.32,roughness:.55});
    const power=box(.27,.131,.32,.422,.081,-.181,steel,group);
    power.name='teardown-power-supply';
    for(let i=0;i<8;i++)box(.013,.002,.10,.332+i*.026,.147,-.252,inside,group);
    box(1.16,.132,.021,0,.08,.352,color,group).name='teardown-front-chassis';
  }else if(id==='atari2600'){
    box(.917,.079,.021,0,.066,.270,mat('#705038'),group).name='teardown-wood-front';
  }else if(id==='nes'){
    const port=mat('#1f2325');
    for(const x of [.185,.277])box(.07,.034,.019,x,.052,.276,port,group);
    for(const x of [-.25,-.13])box(.08,.025,.019,x,.055,.277,port,group);
  }
  return c;
}

// Copy the actual room-model exterior details, not a generic substitute lid.
// Strip actions on the detached copy; the room's original controls are restored
// untouched when the exhibit closes.
export function buildRemovedCover({id,spec,c,original,parent,roundBox,mat,box,mesh}){
  const lid=new THREE.Group();lid.name='teardown-lifted-shell';parent.add(lid);
  const removed=new THREE.Group();lid.add(removed);
  if(spec.vertical){removed.rotation.x=-Math.PI/2;removed.position.z=c.d/2;}
  const shell=mat(spec.shell);
  if(id==='gameboy'){
    const shapes=original.getObjectByName('gameboy-case-body').geometry.parameters.shapes;
    // Keep the same outline and front-face plane as the closed handheld. The
    // back of the front shell is solid here; the LCD is shown unpowered.
    const front=mesh(new THREE.ExtrudeGeometry(shapes,{depth:.049,bevelEnabled:true,bevelSize:.006,bevelThickness:.005,bevelSegments:2,curveSegments:8}),shell,0,0,.069,removed);
    front.name='gameboy-removed-front';
    // Clone the assembly root after static batching, including its bezel,
    // printed legends, mounts and keys, not inferred coordinates on its meshes.
    const copy=original.getObjectByName('gameboy-front-assembly').clone(true);
    const glass=copy.getObjectByName('gameboy-lcd-glass');
    glass.material=mat('#879071',{roughness:.6});
    copy.traverse(object=>{object.userData={};});removed.add(copy);
    return lid;
  }else if(id==='dos'){
    roundBox(c.w,.025,c.d,0,.198,0,shell,lid,.009);
    for(const side of [-1,1])box(.022,.186,c.d,side*.595,.098,0,shell,lid);
  }else if(id==='c64'){
    roundBox(c.w,.083,c.d,0,.106,0,shell,lid,.058);
  }else if(id==='atari2600'){
    roundBox(c.w,.063,c.d,0,.155,0,mat('#393934'),lid,.016);
  }else if(id==='atari'){
    roundBox(c.w,.034,c.d,0,.128,0,shell,lid,.036);
  }
  for(const child of original.children){
    if(id==='dos'||
       !spec.vertical&&child.position.y<c.lidBottom||
       id==='c64'&&child.name==='breadbin-rounded-shell'||
       id==='atari2600'&&child.position.y<=.105)continue;
    const copy=child.clone(false);
    const populate=(target,source)=>{
      target.userData={};target.name='';
      for(const item of source.children){
        const duplicate=item.clone(false);target.add(duplicate);populate(duplicate,item);
      }
    };
    populate(copy,child);removed.add(copy);
  }
  if(id==='spectrum')buildSpectrumKeyboardMembrane({lid:removed,mesh,box,mat});
  return lid;
}
