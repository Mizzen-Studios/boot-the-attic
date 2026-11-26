'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('Atari 800 keyboard stays in the lid while preserving the chassis and exposes the unplugged 18-position harness',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const states=[];
 const e=environment(390,844,{initialMachine:'atari',onTeardown:state=>states.push(state)});
 try{
  e.api.setTeardown(true);e.step();
  const console=e.renderer.scene.getObjectByName('teardown-atari');
  const lid=console.getObjectByName('teardown-lifted-shell');
  const keyboard=lid.getObjectByName('atari800-keyboard-assembly');
  const plate=keyboard.getObjectByName('atari800-keyboard-pcb');
  const plug=keyboard.getObjectByName('atari800-keyboard-unplugged-j106');
  const header=console.getObjectByName('atari800-mainboard-j106');
  const fittings=keyboard.getObjectByName('atari800-keyboard-fittings');
  assert.equal(keyboard.parent,lid);
  assert.equal(plate.geometry.parameters.shapes.holes.length,4);
  assert.equal(fittings.children.filter(o=>o.name==='atari800-keyboard-mount').length,4);
  assert.equal(fittings.children.filter(o=>o.name==='atari800-key-switch').length,57);
  assert.equal(header.userData.positionCount,18);
  assert.ok(Math.abs(header.userData.contactPitch-plug.userData.contactPitch)<1e-9);
  assert.equal(plug.children.filter(o=>o.name==='atari800-keyboard-plug-position').length,18);
  assert.ok(header.getWorldPosition(new THREE.Vector3()).distanceTo(plug.getWorldPosition(new THREE.Vector3()))>.50);
  assert.equal(keyboard.getObjectByName('atari800-keyboard-disconnected-harness').raycast(),undefined);
  const isInstalledVisible=()=>[
   'atari-mainboard-fitted-parts','atari-mounted-station-atari-cpu','atari-mounted-station-atari-ram-rear',
   'atari-mounted-station-atari-ram-middle','atari-mounted-station-atari-ram','atari-mounted-station-atari-os',
   'atari-power-installed-pcb','teardown-lower-case','atari800-keyboard-assembly',
  ].every(name=>{
   let object=console.getObjectByName(name);
   if(!object)return false;
   for(;object!==console;object=object.parent)if(!object.visible)return false;
   return true;
  });
  assert.ok(isInstalledVisible());
  e.api.selectTeardownView('atari-keyboard');e.step();
  assert.equal(states.at(-1)?.view,'atari-keyboard');
  assert.ok(isInstalledVisible());
  const aim=plate.localToWorld(new THREE.Vector3(-.25,0,0)).project(e.renderer.camera);
  assert.ok(Math.abs(aim.x)<1&&Math.abs(aim.y)<1,'parked lid solder face framed on portrait');
  const event={clientX:(aim.x+1)*195,clientY:(1-aim.y)*422,button:0,pointerId:1,detail:1,
   isPrimary:true,pointerType:'touch',buttons:1,preventDefault(){},stopImmediatePropagation(){}};
  const handlers=e.renderer.domElement.listeners;
  handlers.pointerdown(event);handlers.pointerup({...event,buttons:0});handlers.click({...event,buttons:0});
  assert.equal(states.at(-1)?.selected,'a8-key-matrix');
  e.api.selectTeardownChip('a8-key-plug');e.step();
  assert.equal(states.at(-1)?.selected,'a8-key-plug');
  assert.ok(isInstalledVisible());
  e.api.selectTeardownView('atari');e.step();
  assert.equal(states.at(-1)?.view,'atari');
  assert.ok(isInstalledVisible());
 }finally{e.api.dispose();}
});
