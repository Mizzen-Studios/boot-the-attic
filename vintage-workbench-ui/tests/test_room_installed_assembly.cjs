'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
test('Game Boy installed boards stay put across focus, detached study and reopening',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const events=[];
 const e=environment(390,844,{initialMachine:'gameboy',compact:true,onTeardown:state=>events.push(state)});
 const visible=(o)=>{for(let n=o;n;n=n.parent)if(!n.visible)return false;return true;};
 const has=(name)=>e.renderer.scene.getObjectByName(name);
 e.api.setTeardown(true);e.step();
 const main=has('teardown-gameboy').getObjectByName('teardown-pcb');
 const jack=has('dmg-jack-installed-pcb'),lcd=has('dmg-lcd06-installed-pcb'),lid=has('teardown-lifted-shell');
 assert.ok(main?.isMesh&&jack?.isMesh&&lcd?.isMesh);
 const start=jack.getWorldPosition(new THREE.Vector3());
 assert.ok(start.distanceTo(main.getWorldPosition(new THREE.Vector3()))>.15);
 assert.ok(lid.getObjectByName(lcd.name)===lcd,'LCD follows the front shell');
 assert.ok([main,jack,lcd].every(visible));
 for(const key of ['dmg-jack03-installed','dmg-lcd06-installed']){
  e.api.selectTeardownView(key);e.step();
  assert.equal(events.at(-1).view,key);
  assert.equal(events.at(-1).level,'board');
  assert.ok([main,jack,lcd].every(visible));
  assert.ok(jack.getWorldPosition(new THREE.Vector3()).distanceTo(start)<1e-8);
 }
 e.api.selectTeardownView('dmg-cpu06');e.step();
 assert.ok([main,jack,lcd].every(o=>!visible(o)),'different revision is a separate study');
 e.api.showTeardownAssembly();e.step();
 assert.equal(events.at(-1).view,'gameboy');
 assert.equal(events.at(-1).level,'open');
 assert.ok([main,jack,lcd].every(visible));
 e.api.setTeardown(false);e.api.setTeardown(true);e.step();
 assert.ok([main,jack,lcd].every(visible));
 e.api.dispose();
});
