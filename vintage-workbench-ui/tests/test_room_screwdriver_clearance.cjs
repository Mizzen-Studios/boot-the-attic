'use strict';
const test=require('node:test'),assert=require('node:assert/strict');

test('a visible, seated screwdriver opens and closes each assembly on its first press',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const machines=['gameboy','nes','dos','c64','atari','atari2600','spectrum'];
 function visible(o){for(;o;o=o.parent)if(!o.visible)return false;return true;}
 for(const [w,h] of [[360,780],[390,844],[844,390],[1440,850]]){
  let state=null;
  const e=environment(w,h,{initialMachine:'gameboy',compact:w/h<.9,onTeardown:value=>{state=value;}});
  try{
   const world=e.renderer.scene,tool=world.getObjectByName('teardown-screwdriver');
   const bundle=world.getObjectByName('teardown-tools'),canvas=e.renderer.domElement.listeners;
   const ray=new THREE.Raycaster();
   for(const id of machines){
    e.api.setMachine(id);e.step();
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
     let point=null;
     for(const x of [-.15,-.21,-.08,.05,.16,.26])
     for(const y of [.052,.073,.086]){
      if(point)break;
      const p=new THREE.Vector3(x,y,0).applyMatrix4(tool.matrixWorld).project(e.renderer.camera);
      const sx=(p.x+1)*w*.5,sy=(1-p.y)*h*.5;
      if(sx<10||sx>w-10||sy<10||sy>h-10||Math.abs(p.z)>=1)continue;
      ray.setFromCamera(new THREE.Vector2(p.x,p.y),e.renderer.camera);
      const first=ray.intersectObject(world,true).find(({object})=>object.isMesh&&visible(object)&&
        object.material?.visible&&(!object.material.transparent||object.material.opacity>=.6));
      for(let p=first?.object;p;p=p.parent)if(p===tool){point=[sx,sy];break;}
     }
     assert.ok(point,label+': the screwdriver is a directly visible solid target');
     const event={clientX:point[0],clientY:point[1],button:0,buttons:1,pointerId:3,pointerType:'touch',
      isPrimary:true,detail:1,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
     canvas.pointerdown(event);canvas.pointerup({...event,buttons:0});canvas.click({...event,buttons:0});
     assert.equal(state?.id??null,phase==='closed'?id:null,label+': first real hit toggles teardown');
     e.step();
    }
   }
  }finally{e.api.dispose();}
 }
});
