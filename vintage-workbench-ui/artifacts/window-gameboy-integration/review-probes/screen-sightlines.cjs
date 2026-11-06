const fs=require('node:fs');let code=fs.readFileSync('tests/test_room_scene.cjs','utf8');code=code.slice(0,code.indexOf('  const startup=environment')).replace("const root = path.resolve(__dirname, '..');", "const root = process.cwd();");code+=String.raw`
let rays=0,time=0;const failures=[];
const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
for(const [w,h] of [[320,565],[390,844],[430,932],[844,390],[900,500],[1440,900]]){
 const e=environment(w,h);e.api.triggerDecoration('mug');e.api.triggerDecoration('ghost');
 const meshes=[];e.renderer.scene.traverse(o=>{if(o.isMesh)meshes.push(o);});
 const editor=e.renderer.scene.getObjectByName('interactive-laptop-screen');
 const ids={dos:[640,400],gameboy:[160,144],nes:[256,240],c64:[392,272],atari2600:[160,192],spectrum:[320,240],atari:[384,240]};
 for(const [id,[width,height]] of Object.entries(ids)){
  e.api.setMachine(id);
  const surface=meshes.find(o=>o.userData.action&&o.material.map?.image.width===width&&o.material.map?.image.height===height);
  for(const view of ['room','overview','laptop','machine']) {
   e.api.focusScreen(view==='laptop'||view==='machine'?view:null);if(view==='overview')e.api.setOverview(true);e.step(time+=16);
   for(const s of (view==='laptop'?[editor]:view==='machine'?[surface]:[editor,surface]))for(const u of [.02,.26,.5,.74,.98])for(const v of [.02,.26,.5,.74,.98]) {
    const p=new THREE.Vector3((u-.5)*s.geometry.parameters.width,(.5-v)*s.geometry.parameters.height,0).applyMatrix4(s.matrixWorld).project(e.renderer.camera);
    const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(p.x,p.y),e.renderer.camera);
    const first=ray.intersectObjects(e.renderer.scene.children,true).find(hit=>visible(hit.object)&&(!hit.object.material.transparent||hit.object.material.opacity>.5));rays++;
    if(first?.object!==s)failures.push({w,h,id,view,surface:s===editor?'editor':'machine',u,v,block:first?.object.name||first?.object.parent?.name});
   }
  }
 }
 e.api.dispose();
}
console.log(JSON.stringify({screenSightlineRays:rays,totalFailures:failures.length,failures:failures.slice(0,15)}));if(failures.length)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});`;eval(code);
