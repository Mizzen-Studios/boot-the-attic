'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
test('portrait NES and Atari 2600 cases leave room for the screwdriver and controls',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const [w,h] of [[360,780],[390,844],[768,1024],[1440,850]]){
  const portrait=w/h<.90, e=environment(w,h,{initialMachine:'nes',compact:portrait});
  try{
   const root=e.renderer.scene;
   for(const id of ['nes','atari2600']){
    e.api.setMachine(id);e.step(2);
    const area=root.getObjectByName('teardown-tools');
    const atari=root.getObjectByName('atari2600-console-and-joystick');
    const casing=id==='nes'?root.getObjectByName('nes-console'):atari.children[0];
    const controls=id==='nes'?root.getObjectByName('nes-controller'):atari.children[1];
    const box=o=>new THREE.Box3().setFromObject(o);
    const c=box(casing),t=box(area),aux=box(controls);
    if(portrait){
     assert.ok(t.min.z-c.max.z>=.03,`${w}×${h} ${id}: screwdriver/case gap ${t.min.z-c.max.z}`);
     assert.ok(c.min.x-aux.max.x>=.025,`${w}×${h} ${id}: actual controls clear the case`);
     const desk=box(root.getObjectByName('portrait-vintage-tabletop'));
     for(const part of [c,t,aux]){
      assert.ok(part.min.z>=desk.min.z&&part.max.z<=desk.max.z,'hardware stays within table depth');
      assert.ok(part.min.x>=desk.min.x&&part.max.x<=desk.max.x,'hardware stays within table width');
     }
    }else{
     assert.equal(area.position.y,.99,'desktop tools remain seated');
     assert.deepEqual(casing.position.toArray(),id==='nes'?[2.65,1,.37]:[2.54,1,.60]);
    }
   }
  }finally{e.api.dispose();}
 }
});
