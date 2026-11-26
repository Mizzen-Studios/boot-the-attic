'use strict';
const solidTarget=require('./room-solid-target.cjs');

module.exports=async function teardownPoints(width,height,machines=['gameboy']){
 const {THREE,environment}=await require('./room-scene-harness.cjs')();
 const e=environment(width,height,{initialMachine:machines[0],compact:width/height<.9});
 const canvas=e.renderer.domElement.listeners;
 const root=e.renderer.scene,pot=root.getObjectByName('teardown-tool-pot');
 const out={};
 function point(world){
  const p=world.clone().project(e.renderer.camera);
  return {x:Math.round((p.x+1)*width/2),y:Math.round((1-p.y)*height/2)};
 }
 const xy=p=>p&&{x:Math.round(p.x),y:Math.round(p.y)};
 try{
  for(const id of machines){
   e.api.setMachine(id);e.step();
   const tool=xy(solidTarget(THREE,root,e.renderer.camera,pot,width,height));
   e.api.setTeardown(true);e.step();
   const inside=xy(solidTarget(THREE,root,e.renderer.camera,pot,width,height));
   const group=root.getObjectByName('teardown-'+id);
   const parts=['cpu','vram','wram','amp','pic'].map(key=>group.getObjectByName('teardown-chip-'+key)).filter(Boolean)
    .map(mesh=>point(new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3())));
   e.api.focusTeardown();e.step();
   const tab=root.getObjectByName('board-flip-tab');
   const flip=tab?.visible?xy(solidTarget(THREE,root,e.renderer.camera,tab,width,height)):null;
   out[id]={tool,inside,parts,flip};
   e.api.setTeardown(false);e.step();
  }
 }finally{e.api.dispose();}
 return out;
};
