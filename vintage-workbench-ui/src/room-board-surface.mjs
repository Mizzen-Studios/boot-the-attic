import * as THREE from './vendor/three.module.js';
import { ibmObservedPassives, ibmIsaCopper } from './room-ibm5150-population.mjs';
import { addC64ObservedCassetteTails } from './room-c64-cassette-tails.mjs';

// Visible masked copper on Evan-Amos's public-domain 6620 × 3960 front
// photograph of the C015519 Rev 16. PCB photo coordinates, not fabrication
// artwork. Open ends terminate at crop/occlusion boundaries: do not infer nets.
const rev16VisibleCopper=[
 [[435,1452],[435,993],[447,963],[968,400],[1023,400],[1028,482],[544,986],[531,1008],[531,1452]],
 [[639,1270],[639,984],[654,961],[970,607],[998,594],[1028,594],[1030,635],[1047,671],[1013,672],[729,963],[718,986],[718,1270]],
 [[6099,756],[6161,756],[6152,2726],[6155,2756],[6055,2850],[6011,2862],[5558,2859],[5558,2803],[6008,2803],[6096,2726]],
];

function addRev16Copper({width,depth,boardTop,layer,mat}){
 const material=mat('#168278',{roughness:.59,metalness:.16,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 for(const [index,points] of rev16VisibleCopper.entries()){
  const shape=new THREE.Shape();
  points.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo']((x/6620-.5)*width,(.5-y/3960)*depth));
  shape.closePath();
  const copper=new THREE.Mesh(new THREE.ShapeGeometry(shape),material);
  copper.name='atari-rev16-observed-copper';
  copper.rotation.x=-Math.PI/2;copper.position.y=boardTop+.00025;
  copper.userData.fragment=index;
  copper.raycast=()=>{};
  layer.add(copper);
 }
}

// [kind, center U, center V, length in image widths, angle in degrees].
// Axial parts are shown by body family; stripe codes/values aren't inferred.
/** @type {Record<string, Array<['axial'|'disc'|'blue'|'smd'|'tantalum', number, number, number, number]>>} */
const passive={
 nes:[['axial',.089,.149,.028,90],['axial',.089,.195,.025,90],['axial',.108,.191,.024,90],['axial',.154,.194,.028,90],['axial',.274,.307,.029,0],['axial',.274,.322,.028,0],['axial',.274,.337,.027,0],['disc',.095,.274,.034,0],['axial',.746,.320,.025,90],['axial',.748,.341,.024,90],['axial',.072,.546,.031,90],['axial',.090,.547,.028,90]],
 gameboy:[['disc',.479,.067,.032,0],['disc',.66,.066,.035,0],['smd',.534,.075,.022,90],['smd',.202,.139,.032,0],['smd',.202,.135,.030,0],['smd',.602,.215,.024,90],['smd',.615,.232,.025,0],['smd',.599,.279,.025,90],['smd',.263,.315,.027,0],['smd',.264,.330,.026,0],['smd',.439,.360,.023,90]],
 'gameboy-lcd':[['smd',.350,.338,.020,90],['smd',.352,.365,.021,90],['smd',.555,.444,.022,90],['smd',.556,.482,.021,90]],
 spectrum:[['axial',.234,.350,.029,0],['axial',.234,.370,.029,0],['axial',.234,.397,.029,0],['axial',.234,.459,.029,0],['axial',.234,.482,.029,0],['axial',.234,.503,.029,0],['axial',.138,.449,.028,0],['axial',.138,.472,.028,0],['axial',.138,.496,.028,0],['axial',.138,.521,.028,0],['axial',.138,.546,.028,0],['axial',.431,.528,.030,0],['axial',.431,.553,.030,0],['axial',.431,.578,.030,0],['axial',.492,.550,.031,0]],
 c64:[['disc',.095,.136,.022,0],['disc',.137,.128,.022,0],['disc',.174,.140,.022,0],['disc',.351,.134,.023,0],['disc',.268,.214,.022,0],['disc',.309,.221,.020,0],['disc',.091,.490,.022,0],['disc',.124,.499,.022,0],['disc',.170,.462,.022,0],['disc',.185,.483,.022,0],['disc',.221,.475,.022,0],['disc',.500,.625,.021,0],['disc',.816,.647,.021,0],['axial',.062,.478,.027,0],['axial',.062,.503,.027,0],['axial',.062,.526,.027,0]],
 dos:ibmObservedPassives,
 atari:[['axial',.659,.571,.048,0],['axial',.654,.597,.045,0],['axial',.655,.618,.045,0],['axial',.652,.642,.045,0],['axial',.652,.658,.043,0],['axial',.601,.703,.048,0]],
 atari2600:[['axial',.245,.224,.050,0],['axial',.247,.252,.050,0],['axial',.248,.279,.050,0],['axial',.245,.304,.050,0],['axial',.413,.216,.050,0],['axial',.414,.238,.048,0],['axial',.735,.236,.051,0],['axial',.736,.263,.051,0],['axial',.737,.288,.050,0],['axial',.740,.312,.048,0],['axial',.743,.524,.052,0],['axial',.743,.552,.052,0],['axial',.275,.586,.042,90]],
};

export function buildBoardSurface({key,width,depth,boardTop,parent,box,cylinder,mat,batch}){
 const layer=new THREE.Group();layer.name='teardown-board-surface';parent.add(layer);
 if(key==='atari2600')addRev16Copper({width,depth,boardTop,layer,mat});
 if(key==='c64')addC64ObservedCassetteTails({width,depth,boardTop,layer,mat});
 if(key==='dos'){
  const material=mat('#68a99b',{roughness:.52,metalness:.27});
  const shapes=ibmIsaCopper.map(ring=>{
   const shape=new THREE.Shape();
   ring.forEach(([u,v],i)=>shape[i?'lineTo':'moveTo']((u-.5)*width,(.5-v)*depth));
   shape.closePath();return shape;
  });
  const patch=new THREE.Mesh(new THREE.ShapeGeometry(shapes),material);
  patch.name='ibm5150-observed-isa-copper';patch.userData.spanCount=shapes.length;
  patch.rotation.x=-Math.PI/2;patch.position.y=boardTop+.00025;
  patch.raycast=()=>{};layer.add(patch);
 }
 // Normalized photo-space U/V maps to X/Z at the actual photo aspect.
 const x=u=>(u-.5)*width,z=v=>(v-.5)*depth,y=boardTop+.00125;
 const passives=passive[key]||[];
 if(!passives.length)return;
 const parts=new THREE.Group();parts.name='teardown-passive-components';layer.add(parts);
 const silver=mat('#b9b1a1',{metalness:.43,roughness:.46}),beige=mat('#bfa87b'),orange=mat('#af6535'),blue=mat('#2c6795'),dark=mat('#363836');
 for(const [kind,u,v,span,angle] of passives){
  const part=new THREE.Group();parts.add(part);part.position.set(x(u),y,z(v));part.rotation.y=angle*Math.PI/180;
  const size=span*width,r=size*.13;
  if(kind==='axial'){
   cylinder(r*.28,size,0,r,0,silver,part).rotation.z=Math.PI/2;
   cylinder(r,size*.62,0,r,0,beige,part).rotation.z=Math.PI/2;
   for(const sign of [-1,1])cylinder(r*.60,r*.44,sign*size*.47,.0008,0,silver,part);
  }else if(kind==='tantalum'){
   for(const sign of [-1,1])cylinder(r*.26,r*1.8,sign*r*.62,r*.7,0,silver,part);
   const body=new THREE.Mesh(new THREE.SphereGeometry(size*.49,12,8),blue);
   body.scale.set(1,.70,.86);body.position.y=size*.43;part.add(body);
  }else if(kind==='smd'){
   box(size,.002,size*.38,0,.001,0,dark,part);
   for(const sign of [-1,1])box(size*.21,.0024,size*.40,sign*size*.41,.0012,0,silver,part);
  }else{
   for(const sign of [-1,1])cylinder(r*.30,r*2,sign*r,r,0,silver,part);
   cylinder(r*1.6,r*.65,0,r*2.05,0,kind==='blue'?blue:orange,part).rotation.x=Math.PI/2;
  }
 }
 batch(parts);
 // Detail must not intercept educational chip hits.
 parts.traverse(node=>{if(node.isMesh)node.raycast=()=>{};});
}
