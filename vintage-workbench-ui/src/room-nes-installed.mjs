import * as THREE from './vendor/three.module.js';
import {buildNesCpu07RearView} from './room-nes-cpu07-rear.mjs';
import {buildNesLowerShield} from './room-nes-lower-shield.mjs';
import {buildNesAlpsRF} from './room-nes-rf-optical.mjs';

/** Installed cutaway, referenced to Nintendo's front-loader assembly and CPU-07 donor.
 * Dimensions are scene-scale, not a service jig; upper shield and cartridge tray
 * are removed to make the original solder face and cartridge contacts readable.
 */
export function buildNesInstalled({sourceView,parent,mesh,box,cylinder,mat,floor}){
 const laminate=new THREE.Group();parent.add(laminate);
 const top=floor+.055;
 const thickness=sourceView?.surface?.geometry?.parameters?.options?.depth;
 if(!Number.isFinite(thickness))return null;
 const fit=buildNesCpu07RearView({sourceView,parent:laminate,mesh,mat,floor:top-thickness,mounted:true});
 if(!fit)return null;
 const {plate}=fit;
 laminate.position.z=-.080;
 plate.userData.installedStudy=true;

 // The lower shield, separate plate mounting bosses and screws remain fixed
 // in the base. Derive each boss center from the laminate's existing holes.
 buildNesLowerShield({parent,mesh,box,mat,width:fit.width,depth:fit.depth,offsetZ:laminate.position.z,floor});
 const mounts=new THREE.Group();mounts.name='teardown-pcb-mounts';parent.add(mounts);
 const post=mat('#6a6964'),head=mat('#ada99e',{metalness:.59,roughness:.49});
 const stand=top-thickness-floor;
 for(const hole of plate.geometry.parameters.shapes.holes){
  const center=hole.curves[0];
  const x=center.aX,z=center.aY+laminate.position.z,r=center.xRadius;
  cylinder(r*1.24,stand,x,floor+stand/2,z,post,mounts).name='teardown-standoff';
  cylinder(r*.86,.004,x,top+.002,z,head,mounts).name='teardown-board-screw';
 }
 buildNesCartridgeSocket({parent,box,mat,top});
 // Shield side is naturally mirrored by the module builder. Turn this
 // presentation in plane so its A/V jacks face right and DC/RF face rear.
 const rf=new THREE.Group();rf.name='nes-installed-rf-shield';parent.add(rf);
 rf.position.set(.276,0,-.168);rf.rotation.y=Math.PI;
 buildNesAlpsRF({parent:rf,mesh,box,mat,width:.137,depth:.149,bottom:top-.017,shieldFace:true});
 return {...fit,center:new THREE.Vector3(0,top,-.035),cameraNormal:new THREE.Vector3(.05,1,.55)};
}

/**
 * Original front-loader socket, fitted with the cartridge tray removed.
 * The slot faces into the console (toward the front, +Z). Visible spring
 * contacts follow two opposing rows of 36; their concealed tails are omitted.
 */
export function buildNesCartridgeSocket({parent,box,mat,top}){
 const socket=new THREE.Group();
 socket.name='nes-mounted-cartridge-connector';
 socket.position.set(-.075,top+.021,-.119);
 parent.add(socket);

 const shell=mat('#1d2020',{roughness:.77});
 const contact=mat('#a9a59a',{metalness:.57,roughness:.47});
 const halfWidth=.172, pitch=.0089;
 box(2*halfWidth,.036,.011,0,0,-.023,shell,socket).name='nes-cartridge-back';
 const bank=new THREE.Group();bank.name='nes-cartridge-spring-contacts';socket.add(bank);
 const contacts=new THREE.InstancedMesh(new THREE.BoxGeometry(.0031,.0013,.020),contact,72);
 bank.add(contacts);
 const pose=new THREE.Object3D();
 let index=0;
 for(const side of [-1,1]){
  // Opposing lips leave a physical opening, not a slot painted on a solid box.
  box(2*halfWidth,.009,.052,0,side*.012,-.002,shell,socket).name='nes-cartridge-slot-lip';
  for(let n=0;n<36;n++){
   const x=(n-17.5)*pitch;
   pose.position.set(x,side*.0058,.009);
   pose.rotation.x=side*.10;
   pose.updateMatrix();
   contacts.setMatrixAt(index++,pose.matrix);
  }
 }
 for(const side of [-1,1]){
  box(.014,.034,.052,side*.166,0,-.002,shell,socket).name='nes-cartridge-slot-cheek';
 }
 contacts.instanceMatrix.needsUpdate=true;
 // It is part of the fitted assembly, not an electrical hotspot.
 socket.traverse(object=>{if(object.isMesh)object.raycast=()=>{};});
 return socket;
}
