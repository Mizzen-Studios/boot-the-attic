'use strict';
const test=require('node:test'),assert=require('node:assert/strict');

test('Atari 800 caps are supported by the keyboard deck and keep their press travel',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const [w,h] of [[390,844],[1440,850]]){
  const e=environment(w,h,{initialMachine:'atari',compact:w<h});
  try{
   const keyboard=e.renderer.scene.getObjectByName('atari800-keyboard');
   for(const code of ['KeyI','KeyA','ShiftRight','Space','AtariSystemReset','F2','F3','F4']){
    let cap;
    keyboard.traverse(o=>{if(o.userData.keyCodes?.includes(code))cap=o;});
    assert.ok(cap,`${code} cap exists`);
    const guides=keyboard.getObjectByName('atari800-key-guides');
    assert.equal(guides.children.length,1,'all switch guides share a single draw mesh');
    const box=new THREE.Box3().setFromObject(cap),point=box.getCenter(new THREE.Vector3());
    point.y=box.min.y+.004;
    const ray=new THREE.Raycaster(point,new THREE.Vector3(0,-1,0));
    const support=ray.intersectObject(guides,true)[0];
    assert.ok(support&&support.distance<.012,`${w}×${h} ${code}: cap reaches its switch guide (measured ${support?.distance})`);
    const rest=cap.position.y;
    e.api.setKey(code,true);assert.ok(rest-cap.position.y>=.011,`${code} depresses`);
    e.api.setKey(code,false);assert.equal(cap.position.y,rest,`${code} returns exactly to its seat`);
   }
  }finally{e.api.dispose();}
 }
});
