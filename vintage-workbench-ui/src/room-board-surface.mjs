import * as THREE from './vendor/three.module.js';

// Selected unobstructed runs and passive footprints digitized in the same
// normalized image coordinates as the outlines. Runs stop at occlusions;
// they describe visible artwork, and do not assert a complete net or value.
// A bundle stores [count, uPitch, vPitch, points] only for visibly parallel runs.
/** @type {Record<string, Array<[number, number, number, Array<[number, number]>]>>} */
const copper={
 nes:[
  [9,.0064,0,[[.072,.475],[.072,.490],[.062,.508],[.062,.595],[.080,.619]]],
  [9,.0068,0,[[.177,.602],[.177,.632],[.163,.651]]],
  [8,.0061,0,[[.325,.491],[.331,.506],[.331,.650]]],
  [7,.0066,0,[[.426,.614],[.426,.64],[.407,.665]]],
 ],
 gameboy:[
  [8,.016,0,[[.335,.271],[.335,.285],[.316,.299],[.316,.347],[.331,.355]]],
  [6,.009,0,[[.489,.270],[.515,.289],[.515,.305],[.587,.348]]],
  [4,.014,0,[[.332,.139],[.342,.126],[.378,.126],[.398,.104],[.442,.104],[.463,.125]]],
 ],
 c64:[
  [4,0,.008,[[.509,.267],[.531,.267],[.552,.242]]],
  [4,0,.011,[[.811,.347],[.811,.32],[.815,.31],[.872,.31]]],
  [4,0,.010,[[.767,.239],[.742,.239],[.722,.217],[.706,.217]]],
 ],
 spectrum:[
  [4,0,.008,[[.414,.451],[.434,.486],[.59,.486],[.615,.464]]],
  [5,0,.009,[[.108,.598],[.16,.598],[.183,.573],[.206,.573]]],
  [5,.008,0,[[.372,.656],[.372,.677],[.387,.699]]],
 ],
 dos:[
  [26,.0084,0,[[.093,.526],[.093,.545],[.086,.559],[.086,.596]]],
  [24,.009,0,[[.096,.636],[.096,.665],[.104,.682],[.104,.707]]],
  [24,.009,0,[[.091,.753],[.091,.799]]],
  [6,.010,0,[[.708,.785],[.708,.825],[.698,.842],[.698,.877]]],
 ],
 atari:[
  [28,.014,0,[[.176,.787],[.193,.792],[.210,.818],[.210,.827]]],
  [8,.015,0,[[.177,.849],[.192,.853],[.206,.874]]],
 ],
 atari2600:[
  [6,.0070,0,[[.380,.733],[.380,.748],[.365,.764]]],
  [12,.0076,0,[[.383,.601],[.383,.616],[.397,.637]]],
  [3,0,.022,[[.741,.548],[.836,.548],[.856,.506],[.919,.506],[.919,.244]]],
 ],
};
// [kind, center U, center V, length in image widths, angle in degrees].
// Axial parts are shown by body family; stripe codes/values aren't inferred.
/** @type {Record<string, Array<['axial'|'disc'|'blue'|'smd', number, number, number, number]>>} */
const passive={
 nes:[['axial',.089,.149,.028,90],['axial',.089,.195,.025,90],['axial',.108,.191,.024,90],['axial',.154,.194,.028,90],['axial',.274,.307,.029,0],['axial',.274,.322,.028,0],['axial',.274,.337,.027,0],['disc',.095,.274,.034,0],['axial',.746,.320,.025,90],['axial',.748,.341,.024,90],['axial',.072,.546,.031,90],['axial',.090,.547,.028,90]],
 gameboy:[['disc',.479,.067,.032,0],['disc',.66,.066,.035,0],['smd',.534,.075,.022,90],['smd',.202,.139,.032,0],['smd',.202,.135,.030,0],['smd',.602,.215,.024,90],['smd',.615,.232,.025,0],['smd',.599,.279,.025,90],['smd',.263,.315,.027,0],['smd',.264,.330,.026,0],['smd',.439,.360,.023,90]],
 'gameboy-lcd':[['smd',.350,.338,.020,90],['smd',.352,.365,.021,90],['smd',.555,.444,.022,90],['smd',.556,.482,.021,90]],
 spectrum:[['axial',.234,.350,.029,0],['axial',.234,.370,.029,0],['axial',.234,.397,.029,0],['axial',.234,.459,.029,0],['axial',.234,.482,.029,0],['axial',.234,.503,.029,0],['axial',.138,.449,.028,0],['axial',.138,.472,.028,0],['axial',.138,.496,.028,0],['axial',.138,.521,.028,0],['axial',.138,.546,.028,0],['axial',.431,.528,.030,0],['axial',.431,.553,.030,0],['axial',.431,.578,.030,0],['axial',.492,.550,.031,0]],
 c64:[['disc',.095,.136,.022,0],['disc',.137,.128,.022,0],['disc',.174,.140,.022,0],['disc',.351,.134,.023,0],['disc',.268,.214,.022,0],['disc',.309,.221,.020,0],['disc',.091,.490,.022,0],['disc',.124,.499,.022,0],['disc',.170,.462,.022,0],['disc',.185,.483,.022,0],['disc',.221,.475,.022,0],['disc',.500,.625,.021,0],['disc',.816,.647,.021,0],['axial',.062,.478,.027,0],['axial',.062,.503,.027,0],['axial',.062,.526,.027,0]],
 dos:[['blue',.118,.102,.014,0],['blue',.131,.085,.018,0],['blue',.105,.086,.017,0],['blue',.111,.146,.023,0],['blue',.138,.150,.024,0],['blue',.346,.457,.015,0],['blue',.496,.632,.015,0],['blue',.650,.915,.015,0],['blue',.686,.922,.015,0],['blue',.771,.922,.015,0],['blue',.819,.922,.015,0],['blue',.856,.924,.015,0],['blue',.936,.925,.015,0]],
 atari:[['axial',.659,.571,.048,0],['axial',.654,.597,.045,0],['axial',.655,.618,.045,0],['axial',.652,.642,.045,0],['axial',.652,.658,.043,0],['axial',.601,.703,.048,0]],
 atari2600:[['axial',.245,.224,.050,0],['axial',.247,.252,.050,0],['axial',.248,.279,.050,0],['axial',.245,.304,.050,0],['axial',.413,.216,.050,0],['axial',.414,.238,.048,0],['axial',.735,.236,.051,0],['axial',.736,.263,.051,0],['axial',.737,.288,.050,0],['axial',.740,.312,.048,0],['axial',.743,.524,.052,0],['axial',.743,.552,.052,0],['axial',.275,.586,.042,90]],
};

export function buildBoardSurface({key,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch}){
 const layer=new THREE.Group();layer.name='teardown-board-surface';parent.add(layer);
 // Normalized photo-space U/V maps to X/Z at the actual photo aspect.
 const x=u=>(u-.5)*width,z=v=>(v-.5)*depth,y=boardTop+.00125;
 const vertices=[],normal=[];
 for(const [count,du,dv,points] of copper[key]||[]){
  for(let i=0;i<count;i++)for(let j=1;j<points.length;j++){
   const [a,b]=points[j-1],[c,d]=points[j];
   const ax=x(a+i*du),az=z(b+i*dv),bx=x(c+i*du),bz=z(d+i*dv);
   const length=Math.hypot(bx-ax,bz-az),radius=width*.00074;
   const nx=(bz-az)*radius/length,nz=(ax-bx)*radius/length;
   vertices.push(ax+nx,y,az+nz,bx+nx,y,bz+nz,bx-nx,y,bz-nz, ax+nx,y,az+nz,bx-nx,y,bz-nz,ax-nx,y,az-nz);
   for(let v=0;v<6;v++)normal.push(0,1,0);
  }
 }
 if(vertices.length){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  const artwork=mesh(geometry,mat(key==='atari2600'?'#127464':'#63815b',{side:THREE.DoubleSide,roughness:.68}),0,0,0,layer);
  artwork.name='teardown-visible-traces';artwork.castShadow=false;artwork.raycast=()=>{};
 }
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
