import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldFoundry} from '../src/world-foundry-view.mjs';
import {createWorld,serializeWorldDrawing} from '../src/world-foundry-core.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
class Node{
 constructor(doc){this.doc=doc;this.children=[];this.listeners={};this.attrs={};this.dataset={};this.value='';this.hidden=false;this.disabled=false;}
 addEventListener(t,fn){(this.listeners[t]??=[]).push(fn);}append(n){this.children.push(n);}replaceChildren(...nodes){this.children=[...nodes];}setAttribute(k,v){this.attrs[k]=v;}
 fire(type,extra={}){const event={target:this,prevented:false,preventDefault(){this.prevented=true;},...extra};return Promise.all((this.listeners[type]||[]).map(fn=>fn(event))).then(()=>event);}
 focus(){this.doc.activeElement=this;void this.fire('focus');}
}
function setup(){
 const ids=['worldMode','worldEditor','worldPaint','worldReset','worldExport','worldImport','worldUndo','worldRedo','worldGrid','worldStatus','worldValidation'];const doc={};
 const n=Object.fromEntries(ids.map(id=>[id,new Node(doc)]));doc.getElementById=id=>n[id];doc.createElement=()=>new Node(doc);
 const state={revision:0,open:true,busy:false,pixels:createFoundryPixels()},downloads=[];
 const view=createWorldFoundry({document:doc,getPixels:()=>state.pixels,setPixels:p=>{state.pixels=p;state.revision++;},getRevision:()=>state.revision,isOpen:()=>state.open,isBusy:()=>state.busy,onChange:()=>state.revision++,download:(blob,name)=>downloads.push({blob,name})});
 const cells=n.worldGrid.children.flatMap(r=>r.children);
 return {doc,n,state,view,cells,downloads,async enable(){n.worldMode.value='world';await n.worldMode.fire('change');}};
}
test('world editor is opt-in, has 192 named cells, roving keyboard and reversible painting',async()=>{
 const e=setup();e.view.render();assert.equal(e.view.enabled,false);assert.equal(e.n.worldEditor.hidden,true);await e.enable();assert.equal(e.cells.length,192);assert.equal(e.n.worldEditor.hidden,false);
 const initial=e.view.snapshot();await e.cells[34].fire('keydown',{key:'2'});assert.equal(e.view.snapshot().tiles[34],2);await e.n.worldUndo.fire('click');assert.deepEqual(e.view.snapshot(),initial);await e.n.worldRedo.fire('click');assert.equal(e.view.snapshot().tiles[34],2);
 await e.cells[34].fire('keydown',{key:'ArrowRight'});assert.equal(e.doc.activeElement,e.cells[35]);assert.equal(e.cells.filter(c=>c.tabIndex===0).length,1);
 await e.cells[35].fire('keydown',{key:'End',ctrlKey:true});assert.equal(e.doc.activeElement,e.cells[191]);
 assert.equal((await e.cells[191].fire('keydown',{key:'Tab'})).prevented,false);
 const before=e.view.snapshot();assert.equal((await e.cells[35].fire('keydown',{key:'1',metaKey:true})).prevented,false);assert.deepEqual(e.view.snapshot(),before);
});
test('moving player or exit remains singular, player cannot be painted over, invalid maps are explained',async()=>{
 const e=setup();await e.enable();await e.cells[34].fire('keydown',{key:'4'});assert.equal(e.view.snapshot().start,34);assert.equal(e.view.snapshot().tiles[34],0);
 await e.cells[34].fire('keydown',{key:'1'});assert.equal(e.view.snapshot().tiles[34],0);assert.match(e.n.worldStatus.textContent,/Move the player/);
 await e.cells[35].fire('keydown',{key:'3'});assert.equal(e.view.snapshot().tiles.filter(v=>v===3).length,1);assert.equal(e.view.snapshot().tiles[35],3);
 await e.cells[35].fire('keydown',{key:'0'});assert.match(e.n.worldValidation.textContent,/exactly one exit/);
});
test('export includes map and sprite, import is atomic and rejects late reads after any relevant edit',async()=>{
 const e=setup();await e.enable();await e.n.worldExport.fire('click');const saved=JSON.parse(await e.downloads[0].blob.text());assert.equal(saved.world.tiles.length,192);assert.deepEqual(saved.pixels,e.state.pixels);
 for(const interrupt of [()=>e.state.revision++,()=>{e.state.open=false;},()=>{e.state.busy=true;}]){
  const old=e.view.snapshot(),pixels=e.state.pixels.slice();let resolve;const read=new Promise(r=>resolve=r);const pending=e.n.worldImport.fire('change',{target:{files:[{size:900,text:()=>read}],value:'pending'}});
  interrupt();const next=createWorld();next.start=34;resolve(serializeWorldDrawing(next,Array(64).fill(1)));await pending;assert.deepEqual(e.view.snapshot(),old);assert.deepEqual(e.state.pixels,pixels);e.state.open=true;e.state.busy=false;
 }
 const next=createWorld();next.start=34;await e.n.worldImport.fire('change',{target:{files:[{size:900,text:async()=>serializeWorldDrawing(next,Array(64).fill(2))}],value:'world'}});assert.equal(e.view.snapshot().start,34);assert.ok(e.state.pixels.every(v=>v===2));
 await e.n.worldUndo.fire('click');assert.equal(e.view.snapshot().start,33);assert.ok(e.state.pixels.every(v=>v===2),'map and sprite histories are explicitly independent');
});
test('busy application prevents changes and malformed imports do not change either drawing',async()=>{
 const e=setup();await e.enable();const before=e.view.snapshot(),pixels=e.state.pixels.slice();e.state.busy=true;e.view.render();assert.ok(e.cells.every(c=>c.disabled));await e.cells[34].fire('keydown',{key:'2'});assert.deepEqual(e.view.snapshot(),before);e.state.busy=false;
 await e.n.worldImport.fire('change',{target:{files:[{size:10,text:async()=>'{bad'}],value:'invalid'}});assert.match(e.n.worldStatus.textContent,/not imported/);assert.deepEqual(e.view.snapshot(),before);assert.deepEqual(e.state.pixels,pixels);
});

test('world no-op editing preserves redo while a new map edit branches history',async()=>{
 const e=setup();await e.enable();const initial=e.view.snapshot();
 await e.cells[34].fire('keydown',{key:'2'});await e.n.worldUndo.fire('click');
 await e.cells[34].fire('keydown',{key:'0'});assert.equal(e.n.worldRedo.disabled,false);
 await e.n.worldRedo.fire('click');assert.equal(e.view.snapshot().tiles[34],2);
 await e.n.worldUndo.fire('click');await e.cells[35].fire('keydown',{key:'2'});
 assert.equal(e.n.worldRedo.disabled,true);await e.n.worldUndo.fire('click');assert.deepEqual(e.view.snapshot(),initial);
});
