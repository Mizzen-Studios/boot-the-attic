import * as THREE from './vendor/three.module.js';
import {ibmIsaSlots,ibmIsaWidthPx,ibmIsaContactSpan,ibmIsaHeight} from './room-ibm5150-fittings.mjs';

// IBM Product Announcement (1981), print p.11, fig.1: slots seen from the
// front, with the display in 2 and diskette drive adapter in 5. This is a
// representative early option configuration, not a single-unit donor scan.
export const ibmInstalledAdapterSlots={'ibm-mda':2,'ibm-fdc':5};
export function mountIbm5150Planar(group){
 group.rotation.y=-Math.PI/2;
 group.position.set(-.24,0,-.041);
}
export function mountIbm5150Adapter({key,card,group,planar,chassis}){
 const slot=ibmInstalledAdapterSlots[key];
 const [u,v]=ibmIsaSlots[ibmIsaSlots.length-slot];
 const {width,depth,group:planarGroup}=planar;
 const boardTop=.054;
 const isaHeight=Math.min(width,depth)*ibmIsaHeight;
 const slotCenter=new THREE.Vector3((u/960-.5)*width,boardTop,(v/687-.5)*depth)
  .applyAxisAngle(new THREE.Vector3(0,1,0),planarGroup.rotation.y).add(planarGroup.position);
 const span=width*ibmIsaWidthPx/960*ibmIsaContactSpan;
 const {first,last,edgeTip,edgeShoulder,bracket,pcbTop}=card.anchors;
 const spanScale=span/(last-first);
 const heightScale=key==='ibm-mda'?.47:.41;
 const faceThicknessScale=.52;
 const mouthY=boardTop+isaHeight;
 // Adapter +x runs toward the rear and its long edge (+z) points down.
 // Align both outer fingers with the socket contacts, not the plate centre.
 // Small height compression accommodates the deliberately shallow scene case.
 group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0,0,-1),new THREE.Vector3(1,0,0),new THREE.Vector3(0,-1,0)));
 group.scale.set(spanScale,faceThicknessScale,heightScale);
 group.position.set(slotCenter.x-pcbTop*faceThicknessScale,
  mouthY+edgeShoulder*heightScale-.001,slotCenter.z+(first+last)*.5*spanScale);
 const rearWall=-chassis.d/2+chassis.lip*.75;
 // Rear ports and bracket are independently registered to the chassis, not
 // stretched with the image inset between the bracket and the board laminate.
 card.rear.position.x=(group.position.z-rearWall)/spanScale-bracket;
 const datums=new THREE.Group();datums.name='ibm-isa-contact-datums';group.add(datums);
 for(const x of [first,(first+last)/2,last]){
  const datum=new THREE.Object3D();
  datum.position.set(x,pcbTop,edgeTip);datums.add(datum);
 }
 group.userData.ibmIsaSlot={slot,contactSpan:span,mouthY,rearWall,edgeInsertion:(edgeTip-edgeShoulder)*heightScale+.001};
 return {
  center:card.center,cameraNormal:new THREE.Vector3(-.22,1,-.66),
  frameWidth:card.width*spanScale,frameDepth:Math.max(.16,card.depth*heightScale),
 };
}
