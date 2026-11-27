'use strict';
const test=require('node:test'),assert=require('node:assert/strict');

test('a visible, seated tool pot opens and closes each assembly on its first press',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const solidTarget=require('./fixtures/room-solid-target.cjs');
 const machines=['gameboy','nes','dos','c64','atari','atari2600','spectrum'];
 for(const [w,h] of [[360,780],[390,844],[844,390],[1440,850]]){
  let state=null;
  const e=environment(w,h,{initialMachine:'gameboy',compact:w/h<.9,onTeardown:value=>{state=value;}});
  try{
   const world=e.renderer.scene,tool=world.getObjectByName('teardown-tool-pot');
   const bundle=world.getObjectByName('teardown-tools'),canvas=e.renderer.domElement.listeners;
   const seat=bundle.position.toArray();
   for(const id of machines){
    e.api.setMachine(id);e.step();
    assert.deepEqual(bundle.position.toArray(),seat,'selecting '+id+' must not move the closed tool target');
    for(const phase of ['closed','open']){
     const label=`${w}×${h} ${id} ${phase}`;
     const tabletop=w/h<.9?new THREE.Box3().setFromObject(world.getObjectByName('portrait-vintage-tabletop')):
       new THREE.Box3(new THREE.Vector3(-3.75,.85,-1.46),new THREE.Vector3(3.75,.995,1.50));
     bundle.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.material?.visible)return;
      const b=new THREE.Box3().setFromObject(mesh);
      assert.ok(b.min.x>=tabletop.min.x-.01&&b.max.x<=tabletop.max.x+.01&&
         b.min.z>=tabletop.min.z-.01&&b.max.z<=tabletop.max.z+.01,
       label+': screwdriver and screws stay within the tabletop');
      assert.ok(Math.abs(bundle.position.y-tabletop.max.y)<.03,label+': tools are seated');
     });
     const point=solidTarget(THREE,world,e.renderer.camera,tool,w,h);
     // A detail-first camera may intentionally crop the pot in these three
     // teardown views. Closed views must still admit the very first pot tap.
     if(!point&&phase==='open'){
      const event={clientX:6,clientY:6,button:0,buttons:1,pointerId:3,pointerType:'touch',isPrimary:true,detail:1,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
      canvas.pointerdown(event);canvas.pointerup({...event,buttons:0});canvas.click({...event,buttons:0});
      assert.equal(state,null,label+': background can dismiss a shot that excludes the pot');
      e.step();continue;
     }
     assert.ok(point,label+': pot or a handle is a directly visible solid target');
     const event={clientX:point.x,clientY:point.y,button:0,buttons:1,pointerId:3,pointerType:'touch',
      isPrimary:true,detail:1,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
     canvas.pointerdown(event);canvas.pointerup({...event,buttons:0});canvas.click({...event,buttons:0});
     assert.equal(state?.id??null,phase==='closed'?id:null,label+': first real hit toggles teardown');
     e.step();
    }
   }
  }finally{e.api.dispose();}
 }
});
