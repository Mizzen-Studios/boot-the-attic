import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldPlaytestView} from '../src/world-playtest-view.mjs';

class Element{
  constructor(doc){this.doc=doc;this.children=[];this.listeners={};this.attrs={};this.dataset={};this.hidden=false;this.disabled=false;this.textContent='';}
  append(node){this.children.push(node);}
  replaceChildren(...nodes){this.children=[...nodes];}
  setAttribute(name,value){this.attrs[name]=value;}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  fire(type,extra={}){const event={target:this,prevented:false,preventDefault(){this.prevented=true;},...extra};for(const fn of this.listeners[type]??[])fn(event);return event;}
  focus(){this.doc.activeElement=this;}
}
function setup(options={}){
  const doc={createElement:()=>new Element(doc)},mount=new Element(doc);
  const world={tiles:Array(192).fill(0),start:17};world.tiles[18]=2;world.tiles[19]=3;world.tiles[1]=1;
  const flags={available:true,busy:false};
  const view=createWorldPlaytestView({document:doc,mount,getWorld:()=>world,isAvailable:()=>flags.available,isBusy:()=>flags.busy,...options});
  const section=mount.children[0], [title,help,toolbar,board,pad,status]=section.children;
  const [start,restart,stop]=toolbar.children;
  return {doc,world,flags,view,section,title,help,board,pad,status,start,restart,stop,key:(key,extra={})=>board.fire('keydown',{key,...extra})};
}
test('playtest is explicit, clearly labelled, keyboard accessible and never modifies authored world',()=>{
  const e=setup(),original=structuredClone(e.world);
  assert.match(e.help.textContent,/Record a route in the editor/);assert.match(e.help.textContent,/compare two runs on a vintage machine or verify the full NES route/);
  assert.match(e.status.textContent,/without changing the drawing or source/);
  assert.match(e.section.children[7].children[1].textContent,/does not replace your editor or live game/);
  assert.equal(e.board.hidden,true);e.start.fire('click');assert.equal(e.board.hidden,false);assert.equal(e.doc.activeElement,e.board);
  assert.equal(e.board.children.length,192);assert.equal(e.board.tabIndex,0);assert.equal(e.status.attrs.role,'status');
  assert.equal(e.key('ArrowRight').prevented,true);assert.match(e.status.textContent,/Signal collected.*1 of 1 signal collected, 0 remaining.*1 move/);
  e.key('ArrowRight');assert.match(e.status.textContent,/Map complete!/);assert.ok(e.pad.children.every(b=>b.disabled));
  assert.deepEqual(e.world,original);assert.equal(e.board.children[18].dataset.tile,'0');assert.equal(e.board.children[19].dataset.tile,'4');
  e.restart.fire('click');assert.match(e.status.textContent,/Test ready.*0 of 1 signal collected, 1 remaining.*0 moves/);assert.equal(e.board.children[18].dataset.tile,'2');
  e.stop.fire('click');assert.equal(e.board.hidden,true);assert.equal(e.doc.activeElement,e.start);assert.deepEqual(e.world,original);
});
test('blocked moves are explained; touch controls work and keyboard shortcuts remain local',()=>{
  const e=setup();e.start.fire('click');e.key('ArrowUp');assert.match(e.status.textContent,/wall blocks.*0 moves/);
  const before=e.status.textContent;
  for(const extra of [{repeat:true},{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true},{isComposing:true},{target:e.pad}]){assert.equal(e.key('ArrowRight',extra).prevented,false);assert.equal(e.status.textContent,before);}
  assert.equal(e.key('Tab').prevented,false);assert.equal(e.key('Escape').prevented,false);
  e.pad.children.find(b=>b.dataset.direction==='right').fire('click');assert.match(e.status.textContent,/Signal collected/);
});
test('edits invalidate simulation and restarting captures new map; end does not silently reset editor',()=>{
  const e=setup();e.start.fire('click');e.key('ArrowRight');e.view.invalidate();assert.equal(e.board.hidden,true);assert.match(e.status.textContent,/Map changed/);
  e.world.start=33;e.start.fire('click');assert.match(e.status.textContent,/Row 3, column 2/);
  e.stop.fire('click');assert.equal(e.world.start,33);
});
test('closing, switching modes and busy changes end simulation; unavailable events do nothing',()=>{
  for(const property of ['available','busy']){
    const e=setup();e.start.fire('click');e.flags[property]=property==='busy';e.view.refresh();assert.equal(e.board.hidden,true);
    const before=e.status.textContent;e.start.fire('click');e.restart.fire('click');e.key('ArrowRight');e.pad.children[3].fire('click');assert.equal(e.status.textContent,before);
    e.flags[property]=property!=='busy';e.view.refresh();assert.equal(e.board.hidden,true);e.start.fire('click');assert.match(e.status.textContent,/0 moves/);
  }
});
test('invalid drafts show helpful validation and no partly initialized playtest',()=>{
  const e=setup();e.world.tiles[19]=0;e.start.fire('click');assert.equal(e.board.hidden,true);assert.match(e.status.textContent,/Test not started: Place exactly one exit/);
  e.world.tiles[19]=3;e.start.fire('click');assert.equal(e.board.hidden,false);
});

test('recorded route includes blocked attempts and new input cancels an obsolete native verification',async()=>{
  const calls=[];const e=setup({getPixels:()=>Array(64).fill(1),runNativeProof:(input,options)=>new Promise(resolve=>calls.push({input,options,resolve}))});
  const proofSection=e.section.children[7],nativeStart=proofSection.children[2].children[0];
  assert.equal(nativeStart.disabled,true);e.start.fire('click');assert.equal(nativeStart.disabled,true);
  e.key('ArrowUp');e.key('ArrowRight');nativeStart.fire('click');assert.equal(calls.length,1);
  assert.deepEqual(calls[0].input.route,['up','right']);assert.equal(calls[0].input.world.tiles[18],2,'captured map is original, not collected simulation');
  e.key('ArrowLeft');assert.equal(calls[0].options.signal.aborted,true);calls[0].resolve(null);await Promise.resolve();await Promise.resolve();
  assert.equal(proofSection.children[4].children.length,0);
});
test('256-attempt bound stops additional movement and restart starts a fresh route',()=>{
  const calls=[];const e=setup({getPixels:()=>Array(64).fill(1),runNativeProof:(input,options)=>{calls.push({input,options});return new Promise(()=>{});}});
  e.start.fire('click');for(let i=0;i<128;i++){e.key('ArrowDown');e.key('ArrowUp');}
  assert.match(e.section.children[6].textContent,/256 of 256.*limit reached/);const before=e.status.textContent;e.key('ArrowRight');assert.equal(e.status.textContent,before);
  const nativeStart=e.section.children[7].children[2].children[0];nativeStart.fire('click');assert.equal(calls[0].input.route.length,256);
  e.restart.fire('click');assert.equal(calls[0].options.signal.aborted,true);assert.match(e.section.children[6].textContent,/0 of 256/);
});

test('editor progress and next action follow actual pickups, blocked attempts and restart',()=>{
  const e=setup();e.world.tiles[34]=2;
  const next=e.section.children[6];
  assert.doesNotMatch(next.textContent,/Next:/);
  e.start.fire('click');
  assert.match(e.status.textContent,/0 of 2 signals collected, 2 remaining/);
  assert.doesNotMatch(next.textContent,/Next:/);
  assert.equal(e.status.attrs['aria-live'],'polite');
  assert.equal(next.attrs['aria-live'],undefined);
  e.key('ArrowUp');
  assert.match(e.status.textContent,/wall blocks.*0 of 2 signals collected, 2 remaining/);
  assert.match(next.textContent,/1 of 256 recorded attempts.*Next: Try another move.*Compare machines.*Verify route on NES/);
  e.key('ArrowRight');
  assert.match(e.status.textContent,/1 of 2 signals collected, 1 remaining/);
  e.restart.fire('click');
  assert.match(e.status.textContent,/0 of 2 signals collected, 2 remaining/);
  assert.doesNotMatch(next.textContent,/Next:/);
  e.stop.fire('click');
  assert.doesNotMatch(e.status.textContent,/collected|remaining/);
  assert.doesNotMatch(next.textContent,/Next:/);
});
