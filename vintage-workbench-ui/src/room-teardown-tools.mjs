import * as THREE from './vendor/three.module.js';

/**
 * A pencil pot of screwdrivers standing on the bench. The group origin is the
 * table surface directly under the pot's axis; every part lies inside the pot's
 * footprint or is held by it. `tool` is the single pick ancestor for the pot and
 * every tool in it. There is deliberately no invisible pick mesh. The scene picks
 * the nearest visible solid surface, and for a room tap it also accepts a padded
 * screen-space area around the pot body, described by `body` (tool-local metres,
 * origin on the table under the pot's axis). Occluders still win in the scene.
 */
export function buildTeardownTools({box,mat,parent,batch}) {
  const group=new THREE.Group();group.name='teardown-tools';parent.add(group);
  const tool=new THREE.Group();tool.name='teardown-tool-pot';group.add(tool);
  const part=(geometry,material,x,y,z,owner)=>{
    const item=new THREE.Mesh(geometry,material);item.position.set(x,y,z);item.castShadow=item.receiveShadow=true;owner.add(item);return item;
  };
  // The pot is small on screen: reserve higher tessellation for its
  // silhouette and use low-sided profiles for the slender implements.
  const tube=(r,h,x,y,z,material,owner,bottom=r,segments=10,open=false)=>
    part(new THREE.CylinderGeometry(r,bottom,h,segments,1,open),material,x,y,z,owner);
  const steel=mat('#a8b9b8',{metalness:.72,roughness:.32}), dark=mat('#2f332f',{roughness:.5});
  const glaze=mat('#4f6560',{roughness:.42,side:THREE.DoubleSide}), rimGlaze=mat('#6f857d',{roughness:.38}), band=mat('#c29a4c',{roughness:.45});
  // Pot geometry: floor top at FLOOR, open rim at RIM, wall radius widening upward.
  const FLOOR=.05, RIM=.30;
  part(new THREE.CylinderGeometry(.125,.115,RIM,24,1,true),glaze,0,RIM/2,0,tool).name='pot-wall';
  tube(.121,.03,0,.012,0,glaze,tool,.121,24).name='pot-foot';
  tube(.116,.012,0,FLOOR-.006,0,glaze,tool,.116,24).name='pot-floor';
  const rim=part(new THREE.TorusGeometry(.125,.008,5,24),rimGlaze,0,RIM,0,tool);rim.rotation.x=Math.PI/2;rim.name='pot-rim';
  tube(.1233,.05,0,.15,0,band,tool,.1217,24,true).name='pot-band';

  // Each driver is built along +y from the point it touches the pot floor.
  // Handle-up drivers rest their tips on the floor; the precision driver stands handle-down.
  const driver=({azimuth,lean,radius,handle,handleRadius,handleLength,shaft,shaftRadius,flat,inverted=false})=>{
    const item=new THREE.Group();item.name='teardown-screwdriver';tool.add(item);
    const handleMaterial=mat(handle,{roughness:.38}), grip=mat('#25201c',{roughness:.7});
    const stack=inverted?['handle','ferrule','shaft','tip']:['tip','shaft','ferrule','handle'];
    const ferruleLength=.025;let y=0;
    for(const kind of stack){
      if(kind==='tip'){
        // Flat drivers end in a thin steel blade; the others in a dark fluted point.
        const h=.018;
        if(flat)box(shaftRadius*2.4,h,shaftRadius*.7,0,y+h/2,0,steel,item);
        else tube(shaftRadius*1.15,h,0,y+h/2,0,dark,item);
        y+=h;
      }else if(kind==='shaft'){
        tube(shaftRadius,shaft,0,y+shaft/2,0,steel,item);y+=shaft;
      }else if(kind==='ferrule'){
        tube(handleRadius*.72,ferruleLength,0,y+ferruleLength/2,0,steel,item);y+=ferruleLength;
      }else{
        tube(handleRadius,handleLength,0,y+handleLength/2,0,handleMaterial,item);
        for(let i=0;i<3;i++)tube(handleRadius*1.04,.008,0,y+handleLength*(.30+i*.22),0,grip,item);
        tube(handleRadius*.9,.012,0,inverted?y-.006:y+handleLength+.006,0,handleMaterial,item);
        y+=handleLength;
      }
    }
    item.position.set(Math.cos(azimuth)*radius,FLOOR,Math.sin(azimuth)*radius);
    const direction=new THREE.Vector3(Math.sin(lean)*Math.cos(azimuth),Math.cos(lean),Math.sin(lean)*Math.sin(azimuth));
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);
    return item;
  };
  driver({azimuth:.4,lean:.13,radius:.040,handle:'#ba6b27',handleRadius:.028,handleLength:.15,shaft:.25,shaftRadius:.009,flat:true});
  driver({azimuth:1.65,lean:.15,radius:.040,handle:'#b23a32',handleRadius:.026,handleLength:.14,shaft:.29,shaftRadius:.008,flat:false});
  driver({azimuth:2.9,lean:.12,radius:.038,handle:'#2f5f86',handleRadius:.027,handleLength:.16,shaft:.27,shaftRadius:.009,flat:true});
  driver({azimuth:4.15,lean:.14,radius:.040,handle:'#d8c24a',handleRadius:.025,handleLength:.13,shaft:.31,shaftRadius:.0075,flat:false});
  driver({azimuth:5.35,lean:.10,radius:.030,handle:'#3b3d3a',handleRadius:.018,handleLength:.15,shaft:.17,shaftRadius:.005,flat:true,inverted:true});

  // Preserve the pot as the picking ancestor while batching its visible geometry.
  batch(tool);tool.userData.staticBatch=true;tool.userData.keepUnbatched=true;
  batch(group);group.userData.staticBatch=true;
  // Widest wall radius is at the rim; the foot sits on the table at y=0.
  const body=Object.freeze({radius:.125,height:RIM});
  tool.userData.potBody=body;
  return {group,tool,body};
}
