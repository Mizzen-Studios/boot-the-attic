import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorldReplayView} from '../src/world-replay-view.mjs';

class Element {
 constructor(tagName){Object.assign(this,{tagName,children:[],textContent:'',style:{},events:{},value:'',hidden:false,open:true});}
 append(...nodes){for(const n of nodes){n.parentNode=this;this.children.push(n);if(this.tagName==='select'&&n.tagName==='option'&&!this.value)this.value=n.value;}}
 replaceChildren(){this.children=[];if(this.tagName==='select')this.value='';}
 setAttribute(){}
 addEventListener(type,handler){this.events[type]=handler;}
 focus(){this.focused=true;}
 notify(type){return this.events[type]?.();}
}
const doc={createElement:tag=>new Element(tag)};
const all=e=>[e,...e.children.flatMap(all)];
const fixture=runner=>{
 const mount=new Element('div'),tiles=Array(192).fill(0);tiles[34]=2;
 let input={world:{tiles,start:17},pixels:Array(64).fill(3),route:['down','right']};
 const view=createWorldReplayView({document:doc,mount,getInput:()=>input,isAvailable:()=>true,run:runner});
 const find=(tag,label)=>all(mount).find(n=>n.tagName===tag&&n.textContent===label);
 return {mount,view,find,setInput:i=>{input=i;}};
};
test('every machine is offered; DOS compares only real VGA signal readings',async()=>{
 const seen=[];
 const {mount,find}=fixture(async req=>{
  seen.push(req);
  return {observation:'vga-status',baseline:{direction:'right',reading:{tile:null,position:null,remaining:0}},
   alternate:{direction:'up',reading:{tile:null,position:null,remaining:1}}};
 });
 const [machine]=all(mount).filter(n=>n.tagName==='select');
 assert.equal(machine.children.length,7);
 machine.value='dos';machine.notify('input');
 assert.ok(all(mount).filter(n=>n.tagName==='input').every(n=>n.parentNode.style.display==='none'));
 await find('button','Compare runs').notify('click');
 assert.equal(seen[0].target,'dos');assert.equal(seen[0].attempt,2);assert.equal(seen[0].alternate,'up');
 assert.ok(find('h5','DOS VGA signal counter'));
 assert.ok(find('p','Changed (up): 1 signal left'));
 assert.ok(find('p','Different measured outcome. Same program bytes.'));
});
test('cancellation ignores a late result; no stale panel on route removal',async()=>{
 let finish,signal;
 const {mount,find,view,setInput}=fixture((_request,options)=>{signal=options.signal;return new Promise(resolve=>{finish=resolve;});});
 const pending=find('button','Compare runs').notify('click');
 assert.equal(find('button','Compare runs').disabled,true);
 find('button','Cancel').notify('click');
 assert.equal(signal.aborted,true);
 finish({observation:'ram'});await pending;
 assert.ok(find('p','Replay cancelled.'));
 assert.equal(all(mount).some(n=>n.tagName==='h5'),false);
 setInput(null);view.refresh();
 assert.equal(all(mount).find(n=>n.tagName==='details').hidden,true);
});
