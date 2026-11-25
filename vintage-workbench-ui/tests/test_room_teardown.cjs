'use strict';
// Actual Three geometry and scene routing; fake RAF, canvas and WebGL renderer.
const assert=require('node:assert/strict');
(async()=>{
 const {BOARD_PHOTOS,regionPolygon}=await import('../src/room-board-photos.mjs');
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const machineIds=['nes','gameboy','c64','spectrum','dos','atari','atari2600'];
 const shells=['nes-console','desk-gameboy','c64-breadbin','spectrum-48k-keyboard','pc-system-unit','atari800-keyboard',null];
 let scenarios=0,parts=0;
 for(const [width,height] of [[1280,800],[390,844],[844,390]]){
  const changes=[];
  const e=environment(width,height,{onTeardown:state=>changes.push(state)});
  const canvas=e.renderer.domElement, room=e.renderer.scene;
  function eventFor(object,worldPoint=null,pointerType='mouse'){
   const p=(worldPoint?.clone()||object.getWorldPosition(new THREE.Vector3())).project(e.renderer.camera);
   assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,
    `${width}×${height}: ${object.name} is in frame: ${p.toArray()}`);
   return {clientX:(p.x+1)*width/2,clientY:(1-p.y)*height/2,pointerType,detail:1,button:0,pointerId:1,buttons:0,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
  }
  const click=(object,point)=>canvas.listeners.click(eventFor(object,point,'touch'));
  const area=room.getObjectByName('teardown-tools');
  assert.equal(area.children.filter(n=>n.name==='teardown-screw').length,3);
  const screwdriver=area.getObjectByName('teardown-screwdriver');
  for(const [i,id] of machineIds.entries()){
   e.api.setMachine(id);e.step();
   click(screwdriver,room.getObjectByName('teardown-tool-hit').getWorldPosition(new THREE.Vector3()));
   assert.equal(changes.at(-1)?.id,id,`${width}×${height}: screwdriver opens ${id}`);
   assert.equal(changes.at(-1).level,'open');
   e.step();
   const opened=room.getObjectByName('teardown-'+id), board=opened.getObjectByName('teardown-board'),pcb=board.getObjectByName('teardown-pcb');
   const shell=shells[i]?room.getObjectByName(shells[i]):room.getObjectByName('teardown-atari2600').parent.children.find(o=>o!==opened&&o.position.x>1&&o.userData.action&&!o.userData.physicalJoystick&&Math.abs(o.position.z-opened.position.z)<.01);
   assert.ok(opened.visible);
   if(shell)assert.equal(shell.visible,false);
   assert.equal(e.layouts.at(-1).machine,null,'no projected UI overlays the board');
   const point=new THREE.Vector3(0,.095,0).applyMatrix4(board.matrixWorld);
   click(pcb,point);
   assert.equal(changes.at(-1).level,'board','board can be clicked to focus');
   e.step();
   for(const view of BOARD_PHOTOS[id]){
    e.api.selectTeardownView(view.key);e.step();
    assert.equal(changes.at(-1).view,view.key);
    const surfaces=[];board.traverse(o=>{if(o.name==='teardown-pcb'&&o.parent.visible)surfaces.push(o);});
    assert.equal(surfaces.length,1);
    assert.equal(surfaces[0].material.map.image.loaded,view.asset);
    const {width:w,height:d}=surfaces[0].geometry.parameters;
    assert.ok(Math.abs(w/d-view.aspect)<1e-10);
    for(const [key,region] of Object.entries(view.regions)){
     const part=changes.at(-1).spec.chips.find(row=>row[0]===key);
     assert.ok(part?.[3].length>30,key+' explained');
     const polygon=regionPolygon(region);
     const avg=axis=>polygon.reduce((sum,p)=>sum+p[axis],0)/polygon.length-.5;
     const chip=board.getObjectByName('teardown-chip-'+key);
     const hitPoint=new THREE.Vector3(avg(0)*w,.063,avg(1)*d).applyMatrix4(board.matrixWorld);
     const event=eventFor(chip,hitPoint);
     canvas.listeners.pointermove(event);
     assert.equal(changes.at(-1).hovered,key,`${width}×${height} ${id}: hover ${key}`);
     assert.ok(chip.parent.children.some(o=>o.isLineLoop&&o.visible));
     click(chip,hitPoint);
     assert.equal(changes.at(-1).selected,key,`${id}: touch pins ${key}`);
     canvas.listeners.pointerleave({});
     assert.equal(changes.at(-1).hovered,null);assert.equal(changes.at(-1).selected,key);
     assert.equal(e.physicalKeys.length,0,'teardown sends no emulator input');
     parts++;
    }
   }
   e.api.setTeardown(false);e.step();
   assert.equal(changes.at(-1),null);assert.equal(opened.visible,false);
   if(shell)assert.equal(shell.visible,true);
   assert.ok(e.layouts.at(-1).machine,'normal surface projection restored');
   scenarios++;
  }
  e.api.setTeardown(true);e.api.setMachine('nes');assert.equal(changes.at(-1),null,'switch clears teardown');e.api.dispose();
 }
 console.log(`PASS ${scenarios} machine/viewport scenarios and ${parts} visible component hover/tap checks (genuine Three.js, mocked renderer/DOM)`);
})().catch(error=>{console.error(error);process.exitCode=1;});
