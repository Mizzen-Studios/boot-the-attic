'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');

test('parked C64 and Atari 800 lids clear nearby props and restore the bench',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const widths=[[390,844],[768,1024],[844,390],[1440,850]];
 const e=environment(...widths[0],{initialMachine:'c64',compact:true});
 const root=e.renderer.scene;
 const props=['teardown-tools','ghost-candle-jar'].map(name=>root.getObjectByName(name));
 const nearby=['cloth-repair-manuals','ghost-coffee-mug','project-disks','editor-monitor','editor-keyboard','computer-joystick'].map(name=>root.getObjectByName(name));
 function fitsApart(a,b){
  const bounds=o=>new THREE.Box3().setFromObject(o);
  const x=bounds(a),y=bounds(b);
  return ['x','y','z'].some(k=>Math.min(x.max[k],y.max[k])-Math.max(x.min[k],y.min[k])<=.006);
 }
 function size([w,h]){
  e.container.clientWidth=w;e.container.clientHeight=h;e.observer.callback();e.step();
 }
 const stick=root.getObjectByName('computer-joystick');
 const positions=()=>[...props,stick].map(p=>p.position.toArray());
 function clear(id){
  const shell=root.getObjectByName('teardown-'+id)?.getObjectByName('teardown-lifted-shell');
  assert.ok(shell?.visible,'cover is parked');
  if(e.container.clientWidth/e.container.clientHeight>=.90){
   assert.ok(fitsApart(stick,shell),`${id}: parked cover clears the joystick`);
   assert.deepEqual(stick.position.toArray(),[2.70,1,-.12]);
  }else assert.ok(stick.position.x<0,'portrait keeps the joystick on the left');
  for(const p of props){
   assert.ok(fitsApart(p,shell),`${id}: ${p.name} intersects cover at ${e.container.clientWidth}×${e.container.clientHeight}`);
   for(const o of nearby) if(o?.visible) assert.ok(fitsApart(p,o),`${p.name} intersects ${o.name} at ${e.container.clientWidth}×${e.container.clientHeight}`);
  }
 }
 try{
  for(const dim of widths){
   size(dim);
   for(const id of ['c64','atari']){
    e.api.setMachine(id);e.step();
    const rest=positions();
    e.api.setTeardown(true);e.step();clear(id);
    e.api.setTeardown(false);e.step();assert.deepEqual(positions(),rest);
    e.api.setTeardown(true);e.step();
    e.api.setMachine('nes');e.step();assert.deepEqual(positions().slice(1),rest.slice(1));
    e.api.setMachine(id);e.step();assert.deepEqual(positions(),rest);
   }
  }
  size(widths[0]);e.api.setMachine('c64');e.api.setTeardown(true);e.step();
  size(widths[3]);clear('c64');size(widths[0]);clear('c64');
 }finally{e.api.dispose();}
});
