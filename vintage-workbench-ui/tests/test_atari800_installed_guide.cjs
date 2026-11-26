'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');

test('Atari 800 guide uses the seated donor layout and preserves scene actions',async()=>{
  const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
  const reports=[];
  const env=environment(1280,800,{initialMachine:'atari',onTeardown:s=>reports.push(s)});
  try{
    const scene=env.renderer.scene;
    env.api.setTeardown(true);env.step();
    const open=scene.getObjectByName('teardown-atari');
    const caseFloor=open.getObjectByName('teardown-case-floor');
    const slotHit=open.getObjectByName('teardown-region-slots');
    const memory=slotHit.parent;
    const receptacles=memory.children.filter(n=>n.userData.atariSlotRole);
    assert.deepEqual(receptacles.map(n=>n.userData.atariSlotRole),
      ['rear RAM','middle RAM','front RAM','front ROM / OS J107']);
    assert.equal(memory.userData.atariGuideOpticalStationCount,176);
    const optical=JSON.parse(fs.readFileSync(path.resolve(__dirname,
      '../docs/pcb-evidence/atari800-installed-guide.json'),'utf8'));
    assert.equal(optical.rows.length,receptacles.length);
    const guideSource=fs.readFileSync(path.resolve(__dirname,'../src/room-atari-memory-guide.mjs'),'utf8');
    const {atariMemoryGuideRows}=await import('data:text/javascript;base64,'+Buffer.from(guideSource).toString('base64'));
    assert.deepEqual(atariMemoryGuideRows,optical.rows.map(r=>[r.role,r.bounds,r.faces.map(f=>[f.y,f.x])]),
      'every runtime station must match the measured donor evidence');

    const photoScaledWidth=open.getObjectByName('teardown-pcb').userData.photoAspect;
    const boardPhotoDepth=Math.min(1.48-.038*2,(.76-.038*2)*photoScaledWidth)*.97/photoScaledWidth;
    for(const [i,n] of receptacles.entries()){
      // A mesh is generated from the rear lip of each observed shell; its
      // centre should preserve that lip's normalized photo position.
      const bb=optical.rows[i].bounds;
      const y=(bb[1]+(bb[3]-bb[1])*.075)/671;
      const ray=memory.position.z+n.position.z;
      assert.ok(Math.abs(ray-(y-.5)*boardPhotoDepth)<1e-6,'observed position retained');
    }
    assert.ok(caseFloor.visible&&open.getObjectByName('teardown-lifted-shell').visible);
    const eventFor=o=>{
      const p=o.getWorldPosition(new THREE.Vector3()).project(env.renderer.camera);
      assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,'slot stays in frame');
      return {clientX:(p.x+1)*640,clientY:(1-p.y)*400,pointerType:'mouse',
        button:0,buttons:0,detail:1,pointerId:1,preventDefault(){},stopImmediatePropagation(){}};
    };
    const l=env.renderer.domElement.listeners;
    l.click(eventFor(slotHit));env.step();
    assert.equal(reports.at(-1).level,'board','installed station receives a visible geometry pick');
    assert.notEqual(reports.at(-1).selected,'slots','child PCB occludes the empty guide target');
    env.api.selectTeardownChip('slots');env.step();
    assert.equal(reports.at(-1).view,'atari','explicit guide selection focuses the motherboard');
    assert.equal(reports.at(-1).selected,'slots');
    assert.ok(reports.at(-1).spec.chips.find(c=>c[0]==='slots')[3].includes('nearest the keyboard'));
    assert.deepEqual(env.physicalKeys,[],'no emulator input during inspection');
  }finally{
    env.api.dispose();
  }
});
