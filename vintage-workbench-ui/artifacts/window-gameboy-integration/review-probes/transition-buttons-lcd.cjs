const fs=require('node:fs');
let code=fs.readFileSync('tests/test_room_scene.cjs','utf8');
code=code.slice(0,code.indexOf('  const startup=environment'));
code=code.replace("const root = path.resolve(__dirname, '..');", "const root = process.cwd();");
code+=String.raw`
  let rays=0,overlays=0,frames=0,time=16;
  const failures=[];
  const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
  const inside=(x,y,c)=>c.every((p,i)=>{const q=c[(i+1)%c.length];return (q.x-p.x)*(y-p.y)-(q.y-p.y)*(x-p.x)>=0;});
  for(const [w,h] of [[320,565],[390,844],[430,932],[844,390],[900,500],[1440,900]]){
    const e=environment(w,h,{initialMachine:'gameboy',reducedMotion:false});
    e.api.triggerDecoration('mug');e.api.triggerDecoration('ghost');
    for(const start of [null,'laptop']) {
      e.api.focusScreen(start);
      for(let i=0;i<160;i++)e.step(time+=16);
      e.api.focusScreen('machine');
      for(let i=0;i<120;i++) {
        e.step(time+=16);frames++;
        const layout=e.layouts.at(-1);
        for(const key of layout.gameboyControls) {
          if(key.z<=-1||key.z>=1||key.x<0||key.x>w||key.y<0||key.y>h)continue;
          const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(key.x/w*2-1,1-key.y/h*2),e.renderer.camera);
          const first=ray.intersectObjects(e.renderer.scene.children,true).find(hit=>visible(hit.object)&&(!hit.object.material.transparent||hit.object.material.opacity>.5));rays++;
          if(!first?.object.userData.keyCodes?.includes(key.code))failures.push({w,h,start,frame:i,code:key.code,block:first?.object.name||first?.object.parent?.name||first?.object.type});
          overlays++;
          if(inside(key.x,key.y,layout.machine))failures.push({w,h,start,frame:i,code:key.code,block:'native LCD overlay'});
        }
      }
    }
    e.api.dispose();
  }
  console.log(JSON.stringify({frames,keyRays:rays,nativeLCDOverlapChecks:overlays,failures:failures.slice(0,20),totalFailures:failures.length}));
  if(failures.length)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});`;
eval(code);
