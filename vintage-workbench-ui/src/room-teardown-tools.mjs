import * as THREE from './vendor/three.module.js';

export function buildTeardownTools({box,cylinder,mat,parent,batch}) {
  const group=new THREE.Group();group.name='teardown-tools';parent.add(group);
  const tool=new THREE.Group();tool.name='teardown-screwdriver';group.add(tool);
  const grip=mat('#ba6b27',{roughness:.38}), rubber=mat('#61341e'), steel=mat('#a8b9b8',{metalness:.72,roughness:.32}), slot=mat('#465048');
  const shaft=(r,l,x,material)=>{const item=cylinder(r,l,x,.052,0,material,tool);item.rotation.z=Math.PI/2;};
  shaft(.055,.26,-.15,grip);shaft(.044,.03,-.292,rubber);shaft(.038,.065,.012,rubber);shaft(.015,.26,.162,steel);
  box(.054,.016,.022,.305,.052,0,steel,tool);
  for(let i=0;i<4;i++)shaft(.057,.013,-.247+i*.051,rubber);
  for(const [x,z,turn] of [[.16,.16,.35],[.26,.13,1.12],[.33,.23,2.4]]){
    const screw=new THREE.Group();screw.name='teardown-screw';screw.userData.staticBatch=true;screw.position.set(x,0,z);screw.rotation.y=turn;group.add(screw);
    cylinder(.027,.014,0,.020,0,steel,screw);box(.043,.002,.005,0,.028,0,slot,screw);box(.005,.002,.043,0,.028,0,slot,screw);
  }
  tool.rotation.y=-.26;
  // Preserve the real tool as a picking ancestor while batching visible geometry.
  batch(tool);tool.userData.staticBatch=true;tool.userData.keepUnbatched=true;
  batch(group);group.userData.staticBatch=true;
  const hit=new THREE.Mesh(new THREE.BoxGeometry(.73,.13,.17),mat('#000000',{visible:false}));
  hit.position.y=.052;hit.name='teardown-tool-hit';tool.add(hit); // padded raycast target, not a rendered object
  return {group,tool,hit};
}
