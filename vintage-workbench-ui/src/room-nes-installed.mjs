import * as THREE from './vendor/three.module.js';
import {buildNesCpu07RearView} from './room-nes-cpu07-rear.mjs';
import {buildNesAlpsRF} from './room-nes-rf-optical.mjs';

/** Installed cutaway, referenced to Nintendo's front-loader assembly and CPU-07 donor.
 * Dimensions are scene-scale, not a service jig; upper shield and cartridge tray
 * are removed to make the original solder face and cartridge contacts readable.
 */
export function buildNesInstalled({sourceView,parent,mesh,box,cylinder,mat,batch,floor}){
 const laminate=new THREE.Group();parent.add(laminate);
 const top=floor+.055;
 const thickness=sourceView?.surface?.geometry?.parameters?.options?.depth;
 if(!Number.isFinite(thickness))return null;
 const fit=buildNesCpu07RearView({sourceView,parent:laminate,mesh,mat,floor:top-thickness,mounted:true});
 if(!fit)return null;
 const {plate,width,depth}=fit;
 laminate.position.z=-.080;
 plate.userData.installedStudy=true;

 // The lower shield, separate plate mounting bosses and screws remain fixed
 // in the base. Derive each boss center from the laminate's existing holes.
 box(.56,.004,.346,-.040,floor+.007,-.024,mat('#a5a6a0',{metalness:.40,roughness:.65}),parent).name='nes-installed-lower-shield';
 const mounts=new THREE.Group();mounts.name='teardown-pcb-mounts';parent.add(mounts);
 const post=mat('#6a6964'),head=mat('#ada99e',{metalness:.59,roughness:.49});
 const stand=top-thickness-floor;
 for(const hole of plate.geometry.parameters.shapes.holes){
  const center=hole.curves[0];
  const x=center.aX,z=center.aY+laminate.position.z,r=center.xRadius;
  cylinder(r*1.24,stand,x,floor+stand/2,z,post,mounts).name='teardown-standoff';
  cylinder(r*.86,.004,x,top+.002,z,head,mounts).name='teardown-board-screw';
 }
 // The photographed black 72-pin connector crosses the rear section of the
 // original motherboard. The real connector wraps both sides of its edge.
 const cart=new THREE.Group();cart.name='nes-mounted-cartridge-connector';parent.add(cart);
 const black=mat('#1d2020',{roughness:.77}),pin=mat('#aa884b',{metalness:.49,roughness:.56});
 box(.342,.027,.057,-.075,top+.0135,-.119,black,cart);
 for(const z of [-.145,-.094])box(.344,.021,.008,-.075,top+.028,z,black,cart);
 for(const x of [-.25,.10])box(.037,.024,.074,x,top+.014,-.118,black,cart);
 const pins=new THREE.Group();cart.add(pins);
 for(const side of [-1,1])for(let i=0;i<36;i++){
  box(.0031,.0025,.010,-.075+(i-17.5)*.0089,top+.028,-.119+side*.016,pin,pins);
 }
 batch(pins);
 // Shield side is naturally mirrored by the module builder. Turn this
 // presentation in plane so its A/V jacks face right and DC/RF face rear.
 const rf=new THREE.Group();rf.name='nes-installed-rf-shield';parent.add(rf);
 rf.position.set(.276,0,-.168);rf.rotation.y=Math.PI;
 buildNesAlpsRF({parent:rf,mesh,box,mat,width:.137,depth:.149,bottom:top-.017,shieldFace:true});
 return {...fit,center:new THREE.Vector3(0,top,-.035),cameraNormal:new THREE.Vector3(.05,1,.55)};
}
