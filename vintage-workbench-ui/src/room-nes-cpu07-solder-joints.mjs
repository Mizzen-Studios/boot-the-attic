import * as THREE from './vendor/three.module.js';
import {nesCpu07SolderRows,nesCpu07SolderUvScale} from './nes-cpu07-solder-joints-data.mjs';

export function addNesCpu07SolderJoints({parent,mat,width,depth}){
 const rows=Object.values(nesCpu07SolderRows).flat();
 const geometry=new THREE.SphereGeometry(1,10,6);
 const solder=new THREE.InstancedMesh(geometry,mat('#aaaa9d',{metalness:.48,roughness:.46}),rows.reduce((total,row)=>total+row.length,0));
 solder.name='nes-cpu07-observed-solder-relief';
 solder.userData.packageCounts=Object.fromEntries(Object.entries(nesCpu07SolderRows).map(([ref,pair])=>[ref,pair.reduce((total,row)=>total+row.length,0)]));
 solder.userData.scope='Optically registered solder joint centres; visual dimensions, not drill data or pinout.';
 const pose=new THREE.Object3D(),rx=width*.0028,rz=depth*.0040;
 // Board near face is local y=0. Both uses turn it over; the half of
 // each flattened bead below that face is the part visible above board.
 pose.scale.set(rx,width*.0017,rz);
 let index=0;
 for(const row of rows)for(const [u,v] of row){
  pose.position.set(width*(u/nesCpu07SolderUvScale-.5),-.00013,depth*(v/nesCpu07SolderUvScale-.5));
  pose.updateMatrix();
  solder.setMatrixAt(index++,pose.matrix);
 }
 solder.raycast=()=>{};
 solder.instanceMatrix.needsUpdate=true;
 parent.add(solder);
 return solder;
}
