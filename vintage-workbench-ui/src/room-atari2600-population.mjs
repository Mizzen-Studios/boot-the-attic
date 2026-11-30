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
// Plain-language names for the population `kind` values already used above.
// They describe the rendered package only; no value or part number is implied.
const discreteKindLabels=Object.freeze({
  'cap-axial':'axial capacitor','pink-axial':'axial component (pink body)','amber-axial':'axial component (amber body)',
  resistor:'resistor',film:'axial film component',bead:'axial bead component',diode:'diode',
  'large-axial':'large axial component','glass-cap':'glass axial capacitor','film-coil':'axial film coil',
  de9:'controller socket (9 pin)','power-jack':'power jack','rf-jack':'RF phono jack','rf-box':'RF modulator can',
  slide:'slide switch',toggle:'toggle switch',dip8:'8-pin DIP',to220:'TO-220 regulator','small-board':'RF carrier board',
  trimmer:'trimmer',electrolytic:'electrolytic capacitor',to92:'TO-92 package',crystal:'crystal',coil:'coil',
});
// What each package kind does in general. No value, part number or net is implied.
const discreteKindTeach=Object.freeze({
  'cap-axial':'An axial-lead capacitor: it stores charge to smooth a supply or pass signals between stages.',
  'pink-axial':'An axial-lead part with a pink body. Axial parts are usually resistors, capacitors or diodes, and body color alone does not say which.',
  'amber-axial':'An axial-lead part with an amber body. Axial parts are usually resistors, capacitors or diodes, and body color alone does not say which.',
  resistor:'A resistor: it limits current or sets a voltage by resisting current flow.',
  film:'An axial film-type part, commonly a capacitor that stores charge to smooth a supply or pass signals.',
  bead:'An axial bead-style part, commonly used to damp high-frequency noise or to smooth a supply.',
  diode:'A diode: it lets current flow in one direction only.',
  'large-axial':'A large axial-lead part, typically one that handles more current or stores more charge than a small resistor or capacitor.',
  'glass-cap':'A glass-bodied axial capacitor: it stores charge to smooth a supply or pass signals.',
  'film-coil':'An axial coil: it resists fast changes in current, which filters noise or tunes a circuit.',
  de9:'A nine-pin controller socket: it carries joystick direction and button lines, or paddle lines, from a plugged-in controller to the console.',
  'power-jack':'A power jack: it accepts the plug from the external power supply and brings that power onto the board.',
  'rf-jack':'An RF phono jack: it sends the console modulated video and audio out to the TV.',
  'rf-box':'An RF modulator can: a metal shield around the circuit that turns the console video and audio into a signal a TV can tune to.',
  slide:'A slide switch: it opens or closes a circuit when the user moves its lever.',
  toggle:'A toggle switch: it opens or closes a circuit, or picks between two settings, when the user flips its lever.',
  dip8:'An 8-pin integrated circuit in a dual in-line package: one chip that combines several circuit functions.',
  to220:'A TO-220 power package, typically a voltage regulator or power transistor, bolted to a metal tab so it can shed heat.',
  'small-board':'A small carrier board holding parts for the RF output stage.',
  trimmer:'A trimmer: an adjustable part whose setting is tuned once, at assembly or service.',
  electrolytic:'An electrolytic capacitor: it stores a large amount of charge to steady a supply or couple low-frequency signals.',
  to92:'A TO-92 package: a small three-lead part, typically a transistor or small regulator.',
  crystal:'A crystal: a quartz element that vibrates at one fixed frequency to time a circuit.',
  coil:'A coil: it resists fast changes in current, which filters noise or tunes a circuit.',
});
// Refs whose role is stated by the Rev. 16 silkscreen and the service manual
// below. Only the device's function is claimed, not a pin or net.
const partGuide=Object.freeze({
  A203:{title:'voltage regulator (TO-220)',
    does:'Converts the higher, unfiltered voltage from the power jack into the steady supply the logic chips need. The service manual lists this part as the 5 V regulator; the voltage and pin use are not checked against this photo.'},
});
const serviceSource='Family context: Atari VCS domestic field service manual (atarimania.com/2600/files/vcs_domestic_field_service_manual.pdf).';

// Bounds of a part group in that group's own frame. Run before batch(root):
// batching may merge and remove the individual meshes.
function localPartBounds(node){
  node.updateWorldMatrix(true,true);
  const inverse=node.matrixWorld.clone().invert(),toLocal=new THREE.Matrix4();
  const bounds=new THREE.Box3(),part=new THREE.Box3();
  node.traverse(o=>{
    if(!o.isMesh||!o.geometry)return;
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    part.copy(o.geometry.boundingBox).applyMatrix4(toLocal.multiplyMatrices(inverse,o.matrixWorld));
    bounds.union(part);
  });
  return bounds;
}

// Counterclockwise X/Y perimeter opening, narrowed on the lower edge. The
// rear of the machine is negative Z in the component-side optical frame.
function addRearRecess({parent,outline,opening,depth,faceZ,material,name}){
  const path=(Contour,points)=>{
    const contour=new Contour();
    points.forEach(([x,y],i)=>contour[i?'lineTo':'moveTo'](x,y));
    contour.closePath();
    return contour;
  };
  const perimeter=path(THREE.Shape,outline);
  perimeter.holes.push(path(THREE.Path,[...opening].reverse()));
  const shell=new THREE.Mesh(new THREE.ExtrudeGeometry(perimeter,{depth,bevelEnabled:false}),material);
  shell.name=name;
  shell.position.z=faceZ;
  parent.add(shell);
}

function drawControllerSocket({n,w,h,d,dark,contact,block,stack}){
  const socketWidth=w*.595, centre=h*.52, faceZ=-d*.5, recess=d*.24;
  const trap=(halfWidth,halfHeight)=>[
    [-halfWidth*.74,centre-halfHeight],[halfWidth*.74,centre-halfHeight],
    [halfWidth,centre+halfHeight],[-halfWidth,centre+halfHeight],
  ];
  block(w*.94,h*.70,d*.75,0,h*.35,d*.115,dark,n);
  addRearRecess({parent:n,outline:trap(socketWidth*.5,h*.43),opening:trap(socketWidth*.423,h*.31),
    depth:recess,faceZ,material:dark,name:'atari2600-controller-mouth'});
  // Nine metal pins, viewed from the outside: five over four. No guessed
  // pin labels or nets. Tips stop just behind the socket mouth.
  for(const [count,row] of [[5,1],[4,-1]])for(let j=0;j<count;j++){
    const pin=stack(socketWidth*.023,recess*.82,(j-(count-1)/2)*socketWidth*.144,
      centre+row*h*.143,faceZ+recess*.575,contact,n);
    pin.rotation.x=Math.PI/2;
    pin.name='atari2600-controller-contact';
  }
}

function drawPowerJack({n,w,h,d,dark,steel,contact,block,stack}){
  block(w,h*.78,d*.78,0,h*.39,d*.11,dark,n);
  // The original rear jack has a projecting metal bushing around the plug
  // opening. Keep it open rather than capping it with a solid cylinder.
  const radius=w*.33,depth=d*.46,faceZ=-d*.63;
  const circle=r=>Array.from({length:24},(_,i)=>{
    const a=i*Math.PI/12;
    return [r*Math.cos(a),h*.48+r*Math.sin(a)];
  });
  addRearRecess({parent:n,outline:circle(radius),opening:circle(radius*.60),
    depth,faceZ,material:steel,name:'atari2600-power-jack-bushing'});
  const recessContact=stack(radius*.50,depth*.075,0,h*.48,faceZ+depth*.86,contact,n);
  recessContact.rotation.x=Math.PI/2;
  recessContact.name='atari2600-power-jack-recess-contact';
}

// The upright V01 view in the exact C015519 Rev. 16 donor shows five
// tinned terminals in a row, with two coated bodies overhanging the near edge.
// The bodies are evidence of population, not identified part numbers or nets.
function drawObservedRfCarrier({n,w,h,d,tin,fr4,board,colored,block,stack}){
  const carrierY=h*2.7;
  block(w,h*.30,d,0,carrierY,0,fr4,n).name='atari2600-rf-carrier-laminate';
  block(w,h*.08,d,0,carrierY+h*.18,0,board,n);
  for(const x of [-.39,-.25,-.11,.035,.18]){
    stack(w*.021,h*.20,w*x,carrierY+h*.29,-d*.52,tin,n);
    stack(w*.010,h*.75,w*x,carrierY+h*.65,-d*.52,tin,n).name='atari2600-rf-carrier-terminal';
  }
  // Approximate projection and elevation: the axial donor image does not
  // resolve the nominal dimensions, lead lengths, or attachment points.
  for(const [x,z,r,y,color] of [[-.115,.535,.177,1.30,'#87866c'],[.155,.523,.134,1.38,'#a4a087']]){
    const body=stack(w*r,d*.19,w*x,h*y,d*z,colored(color),n);
    body.rotation.x=Math.PI/2;
    body.scale.z=.69;
    body.name='atari2600-rf-carrier-coated-body';
    for(const side of [-1,1])
      stack(w*.013,h*1.30,w*(x+side*r*.40),h*2.04,d*.466,tin,n);
  }
}

// Exposed shield landing, 1250 px field of the original C015519 Rev. 16
// populated donor. This is thin observed surface metal, not the removed
// shield lid, a continuity map, or licensed donor imagery.
const shieldLandingOutline=[[359,185],[879,188],[880,684],[359,687]];
const shieldLandingWindow=[[388,215],[851,217],[851,662],[389,664]];
const visibleShieldTabs=[[698,205,18,8],[375,438,8,18],[866,439,8,17],[617,678,17,7]];
const landingPits=[[397,206,2.3],[419,206,2.4],[490,205,2.4],[544,205,2.4],
 [767,205,2.8],[820,205,2.6],[866,209,2.2],[373,261,2.8],[864,262,2.1],
 [373,526,2.3],[866,575,2.2],[864,636,2.3],[869,665,3.0],[517,673,2.2],[467,675,2.2]];

function addExposedShieldLanding({parent,box,mat,sx,sz,width,depth,boardTop}){
 const root=new THREE.Group();root.name='atari2600-rev16-shield-landing';parent.add(root);
 const x=p=>p*sx-width/2,z=p=>p*sz-depth/2;
 const path=(Contour,points)=>{
  const p=new Contour();
  points.forEach(([u,v],i)=>p[i?'lineTo':'moveTo'](x(u),-z(v)));
  p.closePath();return p;
 };
 const shape=path(THREE.Shape,shieldLandingOutline);
 shape.holes.push(path(THREE.Path,shieldLandingWindow));
 // Small dark discontinuities are cut only through the modeled plating;
 // the source does not establish the depth or diameter of a laminate drill.
 for(const [u,v,r] of landingPits){
  const opening=new THREE.Path();opening.absellipse(x(u),-z(v),r*sx,r*sz,0,Math.PI*2,true);
  shape.holes.push(opening);
 }
 const tin=mat('#a9a99d',{metalness:.58,roughness:.63});
 const edge=mat('#c1c2b8',{metalness:.63,roughness:.48});
 const surface=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.00038,bevelEnabled:false,curveSegments:6}),tin);
 surface.name='atari2600-rev16-shield-landing-metal';surface.rotation.x=-Math.PI/2;
 surface.position.y=boardTop+.00056;
 root.add(surface);
 for(const [u,v,a,b] of visibleShieldTabs){
  const w=a*sx,d=b*sz;
  const base=box(w*1.17,.0013,d*1.25,x(u),boardTop+.00145,z(v),tin,root);
  base.name='atari2600-visible-shield-tab-seat';
  const tab=box(w,.0021,d,x(u),boardTop+.0027,z(v),edge,root);
  tab.name='atari2600-observed-shield-tab';tab.rotation.y=.045;
 }
 root.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return root;
}

/** Build one static, batched set of photo-located rough packages.
 * No named study component or original copper layer is rebuilt here.
 *
 * Optional `discreteParts` (true, or a function called as `(id,record)`) adds one
 * non-batched pick proxy and one hidden outline per fitted part. The visible
 * meshes stay batched. Records are `{body,backing,label,info,ref,kind}`, keyed by
 * `body.userData.teardownChip`, and are available on `root.userData.discreteParts`
 * (a Map). The proxies live in `root.userData.discretePartGroup`, a sibling of
 * `root` under `parent`. The return value is still `root`.
 */
export function addAtari2600Population({width,depth,boardTop,parent,box,cylinder,mat,batch,discreteParts}){
  const root=new THREE.Group();root.name='atari2600-rev16-fitted-population';parent.add(root);
  const [imageWidth,imageHeight]=ATARI2600_POPULATION_SOURCE.documentedPhotoPlane;
  const sx=width/imageWidth,sz=depth/imageHeight,sy=Math.min(sx,sz);
  addExposedShieldLanding({parent,box,mat,sx,sz,width,depth,boardTop});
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

  const discrete=discreteParts?new Map():null;
  let proxies=null,hitMaterial=null,outlineMaterial=null;
  if(discrete){
    proxies=new THREE.Group();proxies.name='atari2600-rev16-discrete-pick-proxies';
    hitMaterial=mat('#000000',{visible:false});
    outlineMaterial=new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false});
    proxies.userData.ownedMaterials=[outlineMaterial];
    parent.add(proxies);
    root.userData.discreteParts=discrete;root.userData.discretePartGroup=proxies;
  }
  const registerDiscrete=(n,ref,kind)=>{
    if(!discrete)return;
    const bounds=localPartBounds(n);
    if(bounds.isEmpty())return;
    const base='atari2600-rev16-part-'+String(ref).toLowerCase().replace(/[^a-z0-9]+/g,'-');
    let id=base;
    for(let i=2;discrete.has(id);i++)id=base+'-'+i;
    const size=bounds.getSize(new THREE.Vector3()),centre=bounds.getCenter(new THREE.Vector3());
    const holder=new THREE.Group();holder.name=id;
    holder.position.copy(n.position);holder.rotation.copy(n.rotation);
    const body=new THREE.Mesh(new THREE.BoxGeometry(size.x,size.y,size.z),hitMaterial);
    body.name='teardown-region-'+id;body.userData.teardownChip=id;
    body.position.copy(centre);body.castShadow=body.receiveShadow=false;
    const pad=sy*2,lift=bounds.max.y+sy;
    const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
      [-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>new THREE.Vector3(
        centre.x+a*(size.x/2+pad),lift,centre.z+b*(size.z/2+pad)))),outlineMaterial);
    backing.visible=false;backing.raycast=()=>{};
    holder.add(body,backing);proxies.add(holder);
    const guide=Object.hasOwn(partGuide,ref)?partGuide[ref]:null;
    const label=ref+' '+(guide?guide.title:discreteKindLabels[kind]||kind);
    const teach=guide?guide.does:discreteKindTeach[kind]||'A fitted part.';
    const record={body,backing,label,
      info:teach+' Its circuit, value, part number and nets are not identified. Placed from the Rev. 16 photo and service silkscreen; package and lead heights are visual proxies. '+serviceSource,
      ref,kind};
    discrete.set(id,record);
    if(typeof discreteParts==='function')discreteParts(id,record);
  };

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
      registerDiscrete(n,ref,kind);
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
      drawControllerSocket({n,w,h,d,dark,contact:tin,block,stack});
    }else if(kind==='dip8'){
      block(w*.88,h,d,0,h/2,0,dark,n);
      for(const side of [-1,1])for(let j=0;j<4;j++)
        block(w*.09,h*.36,d*.32,(-.33+j*.22)*w,h*.31,side*d*.59,tin,n);
    }else if(kind==='rf-box'){
      block(w,h*.92,d,0,h*.46,0,steel,n).name='atari2600-a204-can-body';
      block(w*.98,h*.074,d*.90,0,h*.954,d*.035,tin,n).name='atari2600-a204-lid';
      // The donor shows five narrow fold tabs where the cover turns down.
      const seam=block(w*.95,h*.09,d*.12,0,h*.948,-d*.422,steel,n);
      seam.name='atari2600-a204-folded-seam';seam.rotation.x=.21;
      for(let i=0;i<5;i++){
        const tab=block(w*.165,h*.05,d*.064,w*(i-2)*.19,h*.996,-d*.466,tin,n);
        tab.name='atari2600-a204-visible-fold-tab';tab.rotation.x=.14;
      }
    }else if(kind==='power-jack'){
      drawPowerJack({n,w,h,d,dark,steel,contact:tin,block,stack});
    }else if(kind==='rf-jack'){
      // Concentric metal/insulator walls give the upward-facing phono jack
      // a genuine entrance. Only the terminal relief visible beside it is
      // represented; the hidden contact profile remains unspecified.
      const radius=Math.min(w,d)*.46;
      block(w*.79,h*.58,d*.71,0,h*.29,0,steel,n).name='atari2600-j204-jack-base';
      const sleeve=(inner,outer,height,y,material,name)=>{
        const profile=new THREE.Shape();profile.absarc(0,0,outer,0,Math.PI*2,false);
        const hole=new THREE.Path();hole.absarc(0,0,inner,0,Math.PI*2,true);profile.holes.push(hole);
        const shell=new THREE.Mesh(new THREE.ExtrudeGeometry(profile,{depth:height,bevelEnabled:false,curveSegments:12}),material);
        shell.rotation.x=-Math.PI/2;shell.position.y=y;shell.name=name;n.add(shell);
      };
      sleeve(radius*.74,radius,h*.54,h*.46,tin,'atari2600-j204-metal-mouth');
      sleeve(radius*.48,radius*.75,h*.28,h*.49,colored('#503830'),'atari2600-j204-insulator');
      for(const side of [-1,1]){
        stack(radius*.37,h*.13,side*w*.40,h*.08,0,tin,n).name='atari2600-j204-side-terminal';
      }
    }else if(kind==='trimmer'||kind==='coil'||kind==='electrolytic'){
      const radius=Math.min(w,d)*.49;
      if(kind==='trimmer')block(w,h*.40,d,0,h*.2,0,fr4,n);
      const skin=kind==='trimmer'?colored('#dedccc'):kind==='coil'?red:kind==='electrolytic'?colored('#304857'):steel;
      stack(radius,h,0,h/2,0,skin,n);
      stack(radius*.72,h*.075,0,h*1.008,0,kind==='electrolytic'?tin:dark,n);
    }else if(kind==='to220'){
      // A203 lies flat on the donor's tinned heat-spreading land. Use the
      // original photo's package/plate overlap and the three exposed leads.
      const land=block(118*sx,.0007,111*sz,39*sx,.00035,3.5*sz,steel,n);
      land.name='atari2600-a203-fitted-heat-land';
      const flag=block(36*sx,3.4*sy,53*sz,41*sx,2.5*sy,3.5*sz,tin,n);
      flag.name='atari2600-a203-metal-tab';
      block(44*sx,12*sy,46*sz,3.5*sx,6*sy,3.5*sz,dark,n).name='atari2600-a203-regulator-body';
      stack(15*sy,3*sy,42*sx,4.8*sy,3.4*sz,tin,n).name='atari2600-a203-fastener-seat';
      const head=stack(13.6*sy,4.8*sy,42*sx,8.0*sy,3.4*sz,tin,n);
      head.name='atari2600-a203-fastener-head';
      for(let i=0;i<2;i++){
        const recess=block(18*sy,.0003,3*sy,42*sx,10.41*sy,3.4*sz,dark,n);
        recess.rotation.y=i*Math.PI/2+.72;
      }
      for(const z of [-10.5,2,14]){
        const lead=block(19*sx,2.8*sy,6.5*sz,-26*sx,3.7*sy,z*sz,tin,n);
        lead.name='atari2600-a203-exposed-lead';
        stack(5.6*sy,1.2*sy,-37*sx,.65*sy,z*sz,tin,n).name='atari2600-a203-lead-relief';
      }
    }else if(kind==='to92'){
      stack(Math.min(w,d)*.47,h,0,h/2,0,dark,n);
    }else if(kind==='crystal'){
      block(w,h,d,0,h*.5,0,tin,n);
      block(w*.92,h*.07,d*.89,0,h*1.02,0,steel,n);
    }else if(kind==='small-board'){
      drawObservedRfCarrier({n,w,h,d,tin,fr4,board,colored,block,stack});
    }
    registerDiscrete(n,ref,kind);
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
