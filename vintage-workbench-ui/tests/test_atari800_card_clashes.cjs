'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const keys=['atari-cpu','atari-ram-rear','atari-ram-middle','atari-ram','atari-os'];
test('all five actual fitted Atari 800 card assemblies remain separate in portrait and landscape',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const [width,height] of [[390,844],[844,390]]){
  const e=environment(width,height,{initialMachine:'atari'});
  try{
   e.api.setTeardown(true);e.step();
   const root=e.renderer.scene.getObjectByName('teardown-atari');
   const assemblies=keys.map(key=>root.getObjectByName('atari-mounted-station-'+key));
   assert.ok(assemblies.every(g=>g?.visible));
   const bounds=assemblies.map(g=>{
    const extent=new THREE.Box3();
    g.traverseVisible(o=>{
     if(o.isMesh&&o.material.visible&&o.material.opacity>=.5){
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      extent.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
     }
    });
    return extent;
   });
   for(let i=1;i<bounds.length;i++){
    assert.ok(!bounds[i-1].intersectsBox(bounds[i]),keys[i-1]+' fitted assembly must not intersect '+keys[i]);
   }
   for(const key of keys){
    e.api.selectTeardownView(key);e.step();
    assert.ok(assemblies.every(g=>g.visible),'focus must not remove neighboring hardware');
   }
  }finally{e.api.dispose();}
 }
});
