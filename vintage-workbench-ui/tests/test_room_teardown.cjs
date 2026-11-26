'use strict';
// Actual Three geometry and scene routing; fake RAF, canvas and WebGL renderer.
const assert=require('node:assert/strict');
(async()=>{
 const {BOARD_PHOTOS,regionPolygon}=await import('../src/room-board-photos.mjs');
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const machineIds=['nes','gameboy','c64','spectrum','dos','atari','atari2600'];
 const shells=['nes-console','desk-gameboy','c64-breadbin','spectrum-48k-keyboard','pc-system-unit','atari800-keyboard',null];
 const afterClose=[];
 const e2=environment(1280,800,{initialMachine:'nes',onTeardown:n=>afterClose.push(n)});
 e2.api.setTeardown(true);e2.step();
 const background=e2.renderer.domElement.listeners;
 const pointer={clientX:5,clientY:5,button:0,pointerId:9,detail:1,isPrimary:true,pointerType:'mouse',buttons:1,
  preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
 background.pointerdown(pointer);background.pointerup({...pointer,buttons:0});background.click({...pointer,buttons:0});
 assert.equal(afterClose.at(-1),null,'an empty room click closes the case');
 assert.equal(e2.backgrounds.length,0,'teardown close does not trigger normal room navigation');
 e2.api.dispose();
 // During a camera transition the screwdriver can still be in view even
 // though the scene is already handling input as a focused screen.
 for(const mode of ['machine','controls','screen','laptop']){
  const states=[];
  const focus=environment(1440,850,{initialMachine:'nes',reducedMotion:false,onTeardown:s=>states.push(s)});
  focus.api.focusScreen(mode);
  focus.step(32);
  const scr=focus.renderer.scene.getObjectByName('teardown-tool-hit');
  const pos=scr.getWorldPosition(new THREE.Vector3()).project(focus.renderer.camera);
  assert.ok(Math.abs(pos.x)<1&&Math.abs(pos.y)<1&&Math.abs(pos.z)<1,mode+' screwdriver is still visible');
  assert.equal(focus.api.stats.focusedScreen,mode);
  const listeners=focus.renderer.domElement.listeners;
  const click={...pointer,clientX:(pos.x+1)*720,clientY:(1-pos.y)*425};
  listeners.pointerdown(click);listeners.pointerup({...click,buttons:0});listeners.click({...click,buttons:0});
  assert.equal(states.at(-1)?.id,'nes',mode+' opens teardown on the first click');
  assert.equal(focus.backgrounds.length,0,mode+' did not zoom out first');
  assert.deepEqual(focus.physicalKeys,[],'the screwdriver does not press console controls');
  focus.api.dispose();
 }
 let scenarios=0,parts=0,traces=0;
 for(const [width,height] of [[1280,800],[320,740],[390,844],[768,1024],[844,390]]){
  const changes=[];
  const e=environment(width,height,{compact:width/height<.90,onTeardown:state=>changes.push(state)});
  const ordinaryRatio=e.renderer.ratio;
  const canvas=e.renderer.domElement, room=e.renderer.scene;
  function eventFor(object,worldPoint=null,pointerType='mouse'){
   const p=(worldPoint?.clone()||object.getWorldPosition(new THREE.Vector3())).project(e.renderer.camera);
   assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,
    `${width}×${height}: ${object.name} is in frame: ${p.toArray()}`);
   return {clientX:(p.x+1)*width/2,clientY:(1-p.y)*height/2,pointerType,detail:1,button:0,pointerId:1,buttons:0,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
  }
  const click=(object,point)=>canvas.listeners.click(eventFor(object,point,'touch'));
  const area=room.getObjectByName('teardown-tools');
  const screws=area.children.filter(n=>n.name==='teardown-screw');
  assert.equal(screws.length,3);
  const portrait=width/height<.90;
  if(portrait){
   const table=room.getObjectByName('portrait-vintage-tabletop');
   const surface=new THREE.Box3().setFromObject(table);
   const tools=new THREE.Box3().setFromObject(area);
   assert.ok(Math.abs(area.position.y-surface.max.y)<1e-6,`tools sit at the upper tabletop height ${area.position.y} vs ${surface.max.y}`);
   assert.ok(tools.min.x>0&&tools.max.x<surface.max.x,'tools stay on the right, inside the table edge');
   assert.ok(tools.min.z>=surface.min.z&&tools.max.z<=surface.max.z,`tools stay within tabletop depth ${tools.min.z}..${tools.max.z} vs ${surface.min.z}..${surface.max.z}`);
  }else{
   assert.deepEqual(area.position.toArray(),[3.39,.99,.03],'desktop tool placement is unchanged');
  }
  const screwdriver=area.getObjectByName('teardown-screwdriver');
  for(const [i,id] of machineIds.entries()){
   e.api.setMachine(id);e.step();
   const toolSpot=room.getObjectByName('teardown-tool-hit').getWorldPosition(new THREE.Vector3());
   const origin=toolSpot.clone().project(e.renderer.camera);
   const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(origin.x,origin.y),e.renderer.camera);
   const first=ray.intersectObject(room,true).find(({object})=>{
    if(!object.material?.visible||object.material.transparent&&object.material.opacity<.6)return false;
    for(let node=object;node;node=node.parent)if(!node.visible)return false;
    return true;
   });
   let front=first?.object;const names=[];while(front&&front!==area){names.push(front.name);front=front.parent;}
   assert.equal(front?.name,area.name,`${width}×${height} ${id}: screwdriver not hidden behind other hardware (${names.join(' / ')})`);
   click(screwdriver,toolSpot);
   assert.equal(changes.at(-1)?.id,id,`${width}×${height}: screwdriver opens ${id}`);
   assert.equal(changes.at(-1).level,'open');
   if(portrait)assert.ok(e.renderer.ratio>ordinaryRatio&&e.renderer.ratio<=2&&e.renderer.ratio**2*width*height<=1_800_001,'inspection buffer is bounded');
   else assert.equal(e.renderer.ratio,ordinaryRatio,'desktop rendering is unchanged');
   e.step();
   const opened=room.getObjectByName('teardown-'+id), board=opened.getObjectByName('teardown-board'),pcb=board.getObjectByName('teardown-pcb');
   const shell=shells[i]?room.getObjectByName(shells[i]):room.getObjectByName('teardown-atari2600').parent.children.find(o=>o!==opened&&o.position.x>1&&o.userData.action&&!o.userData.physicalJoystick&&Math.abs(o.position.z-opened.position.z)<.01);
   assert.ok(opened.visible);
   const tray=board.getObjectByName('teardown-lower-case');
   const floor=tray.getObjectByName('teardown-case-floor'),walls=tray.getObjectByName('teardown-case-walls');
   const lid=board.getObjectByName('teardown-lifted-shell');
   assert.ok(floor?.isMesh&&walls.geometry.parameters.shapes.holes.length===1,'lower case has a solid floor and an open cavity');
   assert.ok(Math.hypot(lid.position.x,lid.position.z)>.45,'removed cover clears the board instead of hinging at its edge');
   if(id==='spectrum'){
    const membrane=lid.getObjectByName('spectrum-keyboard-membrane');
    assert.ok(membrane?.userData.coverSideOnly,'membrane travels with the removed keyboard shell');
    assert.equal(pcb.parent.getObjectByName(membrane.name),undefined,'no duplicate membrane mounted on PCB');
    for(const [part,contacts] of [['kb1',5],['kb2',8]]){
     const tail=membrane.getObjectByName('spectrum-keyboard-membrane-'+part);
     const socket=pcb.parent.getObjectByName(tail.userData.socket);
     assert.ok(tail.userData.isDetached);
     assert.equal(tail.children.filter(o=>o.name==='spectrum-flex-contact').length,contacts);
     assert.equal(socket.userData.contactCount,contacts);
     assert.ok(tail.children.find(o=>o.name==='spectrum-flex-substrate').isMesh);
     assert.ok(tail.children.every(o=>o.raycast()===undefined));
    }
   }
   const installedNes=id==='nes'?board.getObjectByName('nes-cpu07-mounted-laminate'):null;
   if(id==='c64'){
    const mounts=pcb.parent.getObjectByName('c64-observed-case-mounts');
    const bosses=mounts?.children.map(o=>o.getObjectByName('c64-case-boss'));
    assert.equal(bosses?.length,7,'seven observed apertures sit over case bosses');
    for(const boss of bosses){
     assert.ok(boss?.isMesh);
     assert.ok(Math.abs(boss.position.y-floor.position.y-floor.geometry.parameters.options.depth)<1e-8);
     assert.ok(Math.abs(boss.position.y+boss.geometry.parameters.options.depth-pcb.position.y)<1e-8);
    }
   }else{
    const mounts=(installedNes?.parent??pcb.parent).getObjectByName('teardown-pcb-mounts');
    const standoffs=mounts.children.filter(o=>o.name==='teardown-standoff');
    assert.ok(standoffs.length>=3,'primary board is held by mounting bosses');
    for(const stand of standoffs){
     const bottom=stand.position.y-stand.geometry.parameters.height/2;
     const top=stand.position.y+stand.geometry.parameters.height/2;
     assert.ok(Math.abs(bottom-floor.position.y-floor.geometry.parameters.options.depth)<1e-8,'boss starts at lower-case floor');
     assert.ok(Math.abs(top-(installedNes?installedNes.position.y-installedNes.getObjectByName('teardown-pcb').geometry.parameters.options.depth:pcb.position.y))<1e-8,'boss touches underside of PCB');
    }
   }
   const oldPosition=pcb.getWorldPosition(new THREE.Vector3());
   assert.equal(pcb.parent.getObjectByName('teardown-visible-traces'),undefined,'unverified routing is not drawn');
   const passives=pcb.parent.getObjectByName(id==='atari2600'?'atari2600-rev16-fitted-population':id==='c64'?'teardown-c64-replica-study':id==='spectrum'?'spectrum-original-photo-passives':id==='atari'?'atari-mainboard-fitted-parts':id==='gameboy'?'dmg-cpu04-source-registered-population':'teardown-passive-components');
   assert.ok(passives,id+' includes modeled passives');
   let vertices=0;
   passives.traverse(object=>{if(object.isMesh&&!object.userData.routeArtwork){
    assert.equal(object.material.map,null,'passives are geometry, not a photo');
    vertices+=object.geometry.attributes.position.count;
   }});
   assert.ok(vertices>=24,'passives have real geometry');
   const observed=pcb.parent.getObjectByName('teardown-board-surface')?.children.filter(o=>o.name==='atari-rev16-observed-copper')||[];
   assert.equal(observed.length,id==='atari2600'?3:0,'original copper stays on the matching revision');
   for(const [j,strip] of observed.entries()){
    assert.equal(strip.userData.fragment,j);
    assert.equal(strip.material.map,null,'sampled physical outlines use geometry, not an image');
    assert.equal(strip.userData.teardownChip,undefined,'copper is not selectable');
    const shape=strip.geometry.parameters.shapes;
    assert.ok(Math.abs(THREE.ShapeUtils.area(shape.getPoints()))>1e-6);
    for(const point of shape.getPoints())assert.ok(Math.abs(point.x)<.4&&Math.abs(point.y)<.3,'trace fits the original board area');
    assert.equal(new THREE.Raycaster().intersectObject(strip).length,0);
   }
   if(id==='dos'){
    assert.equal(room.getObjectByName('shared-crt').visible,false,'the CRT is set aside before opening the IBM case');
    const positions=[];
    pcb.parent.traverse(object=>{if(object.userData.ibmPart)positions.push(object);});
    const kind=part=>positions.filter(o=>o.userData.ibmPart.kind===part);
    const banks=kind('banks'),roms=kind('roms'),isa=kind('isa');
    assert.equal(banks.length,36,'all 36 DRAM packages are represented');
    assert.equal(banks.filter(o=>o.userData.ibmPart.socketed).length,27,'only banks 1–3 have sockets');
    assert.equal(roms.length,6,'all six ROM sockets are represented');
    assert.deepEqual(roms.filter(o=>!o.userData.ibmPart.fitted).map(o=>o.userData.ibmPart.index),[0],'U28 remains empty');
    assert.equal(isa.length,5,'five physical expansion connectors');
    const edge=pcb.geometry.parameters.shapes.getPoints();
    const width=(Math.max(...edge.map(p=>p.x))-Math.min(...edge.map(p=>p.x)))/.97;
    const depth=width/pcb.userData.photoAspect;
    const actual=banks.map(o=>[
     Math.round(((o.position.x+o.parent.position.x)/width+.5)*960),
     Math.round(((o.position.z+o.parent.position.z)/depth+.5)*687)
    ]);
    // The first data package and last parity package of each bank anchor the
    // photographed spacing, rather than an evenly distributed placeholder grid.
    assert.deepEqual(actual.filter((p,i)=>i%9===0||i%9===8),
     [[650,326],[646,611],[726,328],[724,614],[806,329],[802,614],[881,328],[879,614]]);
   }
   if(id==='gameboy'){
    const originalFace=shell.getObjectByName('gameboy-front-assembly');
    const liftedFace=lid.getObjectByName('gameboy-front-assembly');
    assert.ok(originalFace&&liftedFace&&liftedFace!==originalFace);
    assert.ok(lid.getObjectByName('gameboy-removed-front')?.isMesh);
    for(const name of ['gameboy-dpad-rocker','gameboy-front-KeyZ','gameboy-front-KeyX','gameboy-front-Enter','gameboy-front-ShiftRight','gameboy-lcd-glass']){
     const original=originalFace.getObjectByName(name),lifted=liftedFace.getObjectByName(name);
     assert.ok(original&&lifted,name+' remains attached to face');
     assert.deepEqual(lifted.position.toArray(),original.position.toArray());
     assert.deepEqual(lifted.quaternion.toArray(),original.quaternion.toArray());
     assert.equal(lifted.userData.keyCodes,undefined);
    }
    assert.equal(liftedFace.getObjectByName('gameboy-lcd-glass').material.map,null,'removed LCD is unpowered');
    assert.ok(originalFace.getObjectByName('gameboy-lcd-glass').material.map?.isCanvasTexture,'closed handheld keeps its original framebuffer');
   }


   if(shell)assert.equal(shell.visible,false);
   assert.equal(e.layouts.at(-1).machine,null,'no projected UI overlays the board');
   const point=new THREE.Vector3(0,.095,0).applyMatrix4(board.matrixWorld);
   click(pcb,point);
   assert.equal(changes.at(-1).level,'board','board can be clicked to focus');
   assert.ok(oldPosition.distanceTo(pcb.getWorldPosition(new THREE.Vector3()))<1e-8,'board stays mounted when camera zooms');
   assert.ok(tray.visible,'lower chassis remains in close-up');
   e.step();
   for(const view of BOARD_PHOTOS[id]){
    e.api.selectTeardownView(view.key);e.step();
    assert.equal(changes.at(-1).view,view.key);
    const surfaces=[];board.traverseVisible(o=>{if(o.name==='teardown-pcb'||o.userData.installedStudy)surfaces.push(o);});
    const plate=surfaces.find(o=>{
     let owner=o.parent;
     while(owner&&!owner.userData.teardownView)owner=owner.parent;
     return owner?.userData.teardownView===view.key;
    });
    assert.ok(plate,`${view.key}: focused surface is visible`);
    if(view.key.startsWith('dmg-jack03')){
     assert.ok(plate.userData.detachedStudy||plate.userData.installedStudy);
     const {min,max}=plate.geometry.boundingBox;
     assert.ok(max.y>min.y,'JACK03 is a solid measured-mesh study');
    }else assert.ok(plate.geometry.isBufferGeometry&&(plate.geometry.parameters.options?.depth??plate.geometry.parameters.height)>0,view.key+' PCB is a 3D solid');
    assert.equal(plate.material.map,null,'PCB does not render a photograph');
    assert.ok(Math.abs(plate.userData.photoAspect-view.aspect)<1e-10,view.key+' aspect matches its plate');
    if(view.key==='atari2600-cx40'){
     assert.equal(plate.geometry.parameters.shapes.holes.length,7);
     assert.ok(surfaces.some(o=>o.parent.userData.teardownView==='atari2600'),'the Atari motherboard stays fitted');
     const domes=plate.parent.children.filter(o=>o.name.startsWith('atari-cx40-switch-'));
     assert.deepEqual(domes.map(o=>o.userData.pin).sort(),[1,2,3,4,6]);
     const terminals=plate.parent.getObjectByName('atari-cx40-terminal-bank');
     assert.deepEqual(terminals.children.map(o=>o.userData.pin),[4,1,8,2,3,6]);
     const tracks=plate.parent.getObjectByName('atari-cx40-observed-copper'),hits=[];
     tracks.raycast(null,hits);assert.deepEqual(hits,[]);
    }
    if(view.key==='nes-sw-02-fitted'){
     assert.equal(plate.geometry.parameters.shapes.holes.length,15);
     assert.equal(plate.userData.installedSwitchBoard,true);
     assert.ok(surfaces.some(o=>o.parent.parent.userData.teardownView==='nes-installed'),'focusing SW-02 keeps the CPU board visible');
     assert.equal(plate.parent.children.filter(o=>o.name==='nes-switch-mount-boss').length,2);
     assert.equal(plate.parent.children.filter(o=>o.name==='nes-switch-rear-copper').length,0);
     const harness=plate.parent.getObjectByName('nes-sw02-harness');
     assert.deepEqual(harness.children.filter(o=>o.name.startsWith('P6-wire')).map(o=>o.name),
       ['P6-wire-5','P6-wire-2','P6-wire-1','P6-wire-4','P6-wire-3']);
    }
    if(view.key==='nes-sw-02'){
     assert.equal(surfaces.length,1,'the rear view is detached, not visible through the installed boards');
     assert.equal(plate.geometry.parameters.shapes.holes.length,15);
     const copper=plate.parent.children.filter(n=>n.name==='nes-switch-rear-copper');
     assert.deepEqual(copper.map(o=>o.userData.copperRegion).sort(),
       ['net-p6-1','net-p6-2','net-p6-3','net-p6-4','net-p6-5','net-shield-left','net-shield-right']);
     assert.ok(copper.every(o=>o.userData.teardownChip===undefined),'copper is never registered as a selectable part');
     for(const island of copper){
      const {index,attributes:{position}}=island.geometry;
      const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),centre=a.clone();
      let biggest=0;
      for(let j=0;j<index.count;j+=3){
       a.fromBufferAttribute(position,index.getX(j));
       b.fromBufferAttribute(position,index.getX(j+1));
       c.fromBufferAttribute(position,index.getX(j+2));
       const area=b.clone().sub(a).cross(c.clone().sub(a)).lengthSq();
       if(area>biggest){biggest=area;centre.copy(a).add(b).add(c).multiplyScalar(1/3);}
      }
      assert.ok(biggest>0);
      const target=island.localToWorld(centre);
      const ray=new THREE.Raycaster(target.clone().add(new THREE.Vector3(0,1,0)),new THREE.Vector3(0,-1,0));
      assert.equal(ray.intersectObject(island).length,0,'copper does not receive raycasts');
      canvas.listeners.pointermove(eventFor(island,target));
      click(island,target);
      assert.equal(changes.at(-1).hovered,null);
      assert.equal(changes.at(-1).selected,null,'touching copper does not select it');
      traces++;
     }
     e.api.selectTeardownView('nes-installed');e.step();
     assert.equal(changes.at(-1).selected,null,'leaving the solder face clears its selection');
     const support=plate.parent.children.filter(n=>n.name==='nes-switch-display-cradle');
     assert.equal(support.length,2);
     for(const stand of support){
      assert.ok(Math.abs(stand.position.y+stand.geometry.parameters.height/2-plate.position.y)<1e-8);
     }
    }
    for(const [key,region] of Object.entries(view.regions)){
     const part=changes.at(-1).spec.chips.find(row=>row[0]===key);
     assert.ok(part?.[3].length>30,key+' explained');
     if(view.key==='c64-keyboard'){
      const model=key==='c64-key-matrix'?plate:plate.parent.getObjectByName('c64-keyboard-plug-body');
      assert.equal(model?.userData.teardownChip,key);
      const projected=model.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
      assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1,'C64 lid-mounted part is framed');
      e.api.selectTeardownChip(key);
      assert.equal(changes.at(-1).selected,key);
      assert.ok(model.children.some(o=>o.name==='c64-keyboard-selection'&&o.visible));
      parts++;continue;
     }
     if(view.key==='atari-keyboard'){
      const model=key==='a8-key-matrix'?plate:plate.parent.getObjectByName('atari800-keyboard-plug-body');
      assert.equal(model?.userData.teardownChip,key);
      const projected=model.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
      assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1,'lid-mounted part is framed');
      e.api.selectTeardownChip(key);
      assert.equal(changes.at(-1).selected,key);
      assert.ok(model.children.some(o=>o.name==='atari800-keyboard-selection'&&o.visible));
      parts++;continue;
     }
     if(view.key==='ibm-model-f-type2'||view.key.startsWith('nes-004-')||view.key==='atari2600-cx40'||key==='a8-rf'){
      e.api.selectTeardownChip(key);
      assert.equal(changes.at(-1).selected,key);
      parts++;continue;
     }
     if(view.key.startsWith('ibm-tandon-')){
      const part=plate.parent.getObjectByName('teardown-chip-'+key);
      assert.equal(part?.userData.teardownChip,key);
      assert.ok(part.material.visible);
      const point=part.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
      assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1,'seated drive part is framed');
      e.api.selectTeardownChip(key);
      assert.equal(changes.at(-1).selected,key);
      assert.ok(plate.parent.children.some(o=>o.isLineLoop&&o.visible));
      parts++;continue;
     }
     if(view.key==='ibm-fdc'||view.key==='ibm-mda'||view.key.startsWith('dmg-a2-')||view.key==='dmg-lcd06-installed'||view.key==='dmg-jack03'||view.key==='dmg-jack03-installed'||view.key==='nes-sw-02-fitted'||view.key.startsWith('dmg-cpu06')||view.key.startsWith('nes-rf-')){
      const bodyNames={'nes-alps-rf-face':'teardown-pcb','nes-alps-rf-io':'teardown-chip-nes-alps-rf-io','nes-alps-rf-cap':'teardown-chip-nes-alps-rf-cap'};
      const lookInside=view.key.startsWith('nes-rf-')?plate.parent:board;
      const mesh=lookInside.getObjectByName(bodyNames[key]||'teardown-chip-'+key);
      assert.ok(mesh?.isMesh&&mesh.userData.teardownChip===key,`${view.key}: ${key} has a selection surface`);
      if(key==='mda-edge'){
       assert.equal(mesh.material.visible,false,'edge selection proxy does not cover the two real contact rows');
       // The room merges the full static metal rows into its batched mesh.
       // Unbatched geometry counts and both physical planes are pinned in test_ibm_mda.mjs.
       assert.equal(mesh.userData.contactCount,62);
      }else assert.ok(mesh.material.visible,`${view.key}: ${key} is visible`);
      const target=new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
      const projected=target.project(e.renderer.camera);
      assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1&&Math.abs(projected.z)<1,'detached part in view');
      e.api.selectTeardownChip(key);
      assert.equal(changes.at(-1).selected,key,'detached component list selection');
      assert.ok(((view.key.startsWith('nes-rf-')||view.key==='ibm-mda'||view.key==='ibm-fdc')?(view.key.startsWith('ibm-')?mesh.parent:plate.parent):view.key.startsWith('dmg-a2-')?plate.parent:view.key==='dmg-jack03-installed'?plate.parent.parent:mesh.parent.parent).children.some(o=>o.isLineLoop&&o.visible),'detached component is highlighted');
      assert.equal(e.physicalKeys.length,0);
      continue;
     }
     const chip=board.getObjectByName('teardown-chip-'+key),regionHit=board.getObjectByName('teardown-region-'+key);
     assert.ok(chip?.isMesh&&chip.material.visible&&(chip.geometry.parameters.height??chip.geometry.parameters.options?.depth)>0,'actual package has thickness and material');
     const hitPoint=regionHit.getWorldPosition(new THREE.Vector3());
     if(id==='atari'){
      // Seated vertical cards physically occlude some socket/components from a
      // given camera angle. The parts list intentionally remains accessible.
      e.api.selectTeardownChip(key);
      assert.equal(changes.at(-1).selected,key,'installed Atari part stays available from its panel');
      assert.ok((view.key==='atari-power'?regionHit.parent:regionHit.parent.parent).children.some(o=>o.isLineLoop&&o.visible));
      parts++;continue;
     }
     const event=eventFor(chip,hitPoint);
     canvas.listeners.pointermove(event);
     assert.equal(changes.at(-1).hovered,key,`${width}×${height} ${id}: hover ${key}`);
     assert.ok(regionHit.parent.parent.children.some(o=>o.isLineLoop&&o.visible));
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
   assert.equal(e.renderer.ratio,ordinaryRatio,'normal room resolution restored');
   if(shell)assert.equal(shell.visible,true);
   assert.ok(e.layouts.at(-1).machine,'normal surface projection restored');
   scenarios++;
  }
  e.api.setTeardown(true);e.api.setMachine('nes');assert.equal(changes.at(-1),null,'switch clears teardown');e.api.dispose();
 }
 console.log(`PASS ${scenarios} machine/viewport scenarios and ${parts} visible component hover/tap checks plus ${traces} non-interactive copper checks (genuine Three.js, mocked renderer/DOM)`);
})().catch(error=>{console.error(error);process.exitCode=1;});
