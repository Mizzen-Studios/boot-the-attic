import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {NES_RF_OPTICAL as source} from '../src/nes-rf-optical-data.mjs';
import {buildNesAlpsRF,NES_RF_CHIPS} from '../src/room-nes-rf-optical.mjs';

function model(detached,shieldFace){
 const parent=new THREE.Group();
 const width=.22,depth=.22*663/572,bottom=.01;
 const mat=(color,extras)=>new THREE.MeshStandardMaterial({color,...extras});
 function mesh(geometry,material,x,y,z,group){
   const node=new THREE.Mesh(geometry,material);node.position.set(x,y,z);group.add(node);return node;
 }
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const result=buildNesAlpsRF({parent,mesh,box,mat,width,depth,bottom,detached,shieldFace});
 parent.updateMatrixWorld(true);
 return {...result,parent};
}

test('CPU-07 RF solder side renders the recorded optical inventory as static geometry',()=>{
 const {parent,parts,plate,top}=model(true,false);
 assert.equal(plate.material.map,null);
 assert.equal(plate.userData.referencePlane,'exposed solder face');
 assert.equal(plate.userData.donorSha256,source.sourceSha256);
 assert.deepEqual([...parts.keys()].sort(),NES_RF_CHIPS.slice(0,2).map(x=>x[0]).sort());
 const part=(key)=>parent.getObjectByName('nes-alps-rf-'+key);
 const traces=part('original-isolation');
 assert.equal(traces.userData.opticalGroupCount,180);
 assert.ok(traces.geometry.attributes.position.count>5000);
 assert.equal(traces.raycast(),undefined);
 assert.equal(traces.userData.teardownChip,undefined);
 assert.equal(part('optical-fillets').count,185);
 assert.equal(part('optical-axial-packages').count+part('optical-block-packages').count,42);
 assert.equal(part('optical-leads').count,84);
 const g=new THREE.Box3().setFromObject(plate);
 assert.ok(g.max.y-g.min.y>0&&Math.abs(g.max.y-top)<1e-7);
 for(const key of ['optical-axial-packages','optical-block-packages','optical-fillets']){
   const bounds=new THREE.Box3().setFromObject(part(key));
   assert.ok(bounds.max.y>top);
 }
});

test('the matched shield view turns the sockets, retaining a visible capacitor without inventing the hidden board',()=>{
 const front=model(true,false),shield=model(true,true),installed=model(false,false);
 assert.equal(shield.plate.userData.referencePlane,'shield survey');
 assert.equal(shield.plate.userData.shieldOpenings,3);
 assert.equal(shield.plate.geometry.parameters.shapes.holes.length,3);
 assert.equal(shield.parent.getObjectByName('nes-alps-rf-original-isolation'),undefined);
 assert.equal(shield.parts.get('nes-alps-rf-cap').body.geometry.type,'CylinderGeometry');
 assert.deepEqual([...shield.parts.keys()].sort(),['nes-alps-rf-cap']);
 const sockets=(m)=>m.parent.getObjectByName('nes-alps-rf-socket-bank').children[0];
 assert.ok(sockets(shield).getWorldPosition(new THREE.Vector3()).x<0);
 assert.ok(sockets(front).getWorldPosition(new THREE.Vector3()).x>0);
 assert.equal(installed.parts.size,0);
 assert.notEqual(installed.plate.name,'teardown-pcb','mainboard geometry is the only active board surface');
});
