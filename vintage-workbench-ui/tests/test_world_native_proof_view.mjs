// Deterministic UI/lifecycle tests using a clearly fake proof result, not native evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldNativeProofView} from '../src/world-native-proof-view.mjs';
class Element{
  constructor(doc){this.doc=doc;this.children=[];this.listeners={};this.attrs={};this.dataset={};this.textContent='';this.hidden=false;this.disabled=false;}
  append(n){this.children.push(n);}replaceChildren(...nodes){this.children=[...nodes];}setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(t,fn){(this.listeners[t]??=[]).push(fn);}fire(t,extra={}){return Promise.all((this.listeners[t]??[]).map(fn=>fn({target:this,...extra})));}focus(){this.doc.activeElement=this;}
}
function setup(){
  const doc={createElement:()=>new Element(doc)},mount=new Element(doc),calls=[],downloads=[];
  const state={revision:0,available:true,busy:false,input:{world:{tiles:Array(192).fill(0),start:17},pixels:Array(64).fill(1),route:['right']}};
  const runProof=(input,options)=>new Promise((resolve,reject)=>calls.push({input,options,resolve,reject}));
  const view=createWorldNativeProofView({document:doc,mount,getInput:()=>state.input,getRevision:()=>state.revision,isAvailable:()=>state.available,isBusy:()=>state.busy,download:(blob,name)=>downloads.push({blob,name}),runProof});
  const [heading,help,actions,status,output]=mount.children[0].children;const [start,cancel]=actions.children;
  return {doc,state,view,calls,downloads,start,cancel,status,output,heading,help};
}
function fakeProof({won=0,mismatch=false}={}){
  const native={position:18,remaining:won?0:1,won,mapSha256:'a'.repeat(64)};
  return {status:mismatch?'mismatch':'matched',comparedMoves:1,totalMoves:1,observations:[{step:0,direction:null,expected:native,observed:native,matched:true},{step:1,direction:'right',expected:native,observed:mismatch?{...native,position:19}:native,matched:!mismatch}],mismatch:mismatch?{step:1,field:'position',expected:18,observed:19}:null,program:new Uint8Array([1,2,3]),frame:new Uint8Array(245760),source:'exact captured source',width:256,height:240,inputSha256:'b'.repeat(64),sourceSha256:'c'.repeat(64),binarySha256:'d'.repeat(64),frameSha256:'e'.repeat(64),compilerVersion:'fake unit-test compiler',runtimeVersion:'fake unit-test runtime'};
}
const all=node=>[node,...node.children.flatMap(all)];
const find=(e,text)=>all(e.output).find(n=>n.textContent===text);
test('explicit start captures immutable inputs, one request, truthful incomplete match and exact downloads',async()=>{
  const e=setup(),pending=e.start.fire('click');assert.equal(e.calls.length,1);await e.start.fire('click');assert.equal(e.calls.length,1);
  e.state.input.route[0]='up';e.state.input.pixels[0]=3;e.state.input.world.tiles[0]=1;
  assert.equal(e.calls[0].input.route[0],'right');assert.equal(e.calls[0].input.pixels[0],1);assert.equal(e.calls[0].input.world.tiles[0],0);
  e.calls[0].options.onProgress({stage:'replay',step:1,total:1});assert.match(e.status.textContent,/real NES input 1 of 1/);
  e.calls[0].resolve(fakeProof());await pending;assert.match(e.output.children[0].textContent,/matched real NES execution.*exit has not been reached/);
  await find(e,'Download NES cartridge').fire('click');assert.deepEqual(new Uint8Array(await e.downloads[0].blob.arrayBuffer()),new Uint8Array([1,2,3]));
  await find(e,'Download exact source').fire('click');assert.equal(await e.downloads[1].blob.text(),'exact captured source');
  await find(e,'Download verification receipt').fire('click');const receipt=JSON.parse(await e.downloads[2].blob.text());assert.equal(receipt.source,'exact captured source');assert.equal(Object.hasOwn(receipt,'program'),false);assert.equal(Object.hasOwn(receipt,'frame'),false);
});
test('mismatch is concrete and never presented as a passing route',async()=>{
  const e=setup(),pending=e.start.fire('click');e.calls[0].resolve(fakeProof({mismatch:true}));await pending;
  assert.match(e.status.textContent,/differed/);assert.match(e.output.children[0].textContent,/Mismatch after attempt 1: position, editor expected 18, native NES observed 19.*did not pass/);
});
test('cancel aborts and ignores late completion, removes export handles and allows retry',async()=>{
  const e=setup(),pending=e.start.fire('click');await e.cancel.fire('click');assert.equal(e.calls[0].options.signal.aborted,true);e.calls[0].resolve(fakeProof({won:1}));await pending;
  assert.equal(e.output.children.length,0);assert.match(e.status.textContent,/cancelled/);assert.equal(e.doc.activeElement,e.start);
  const again=e.start.fire('click');e.calls[1].resolve(fakeProof({won:1}));await again;const oldButton=find(e,'Download exact source');e.view.invalidate();await oldButton.fire('click');assert.equal(e.downloads.length,0);
});
test('revision, availability, busy and route invalidation reject obsolete results',async()=>{
  for(const change of [e=>e.state.revision++,e=>e.state.available=false,e=>e.state.busy=true,e=>e.view.invalidate()]){
    const e=setup(),pending=e.start.fire('click');change(e);e.view.refresh();assert.equal(e.calls[0].options.signal.aborted,true);e.calls[0].resolve(fakeProof());await pending;assert.equal(e.output.children.length,0);
  }
});
test('failure has no fabricated proof and no empty route or unavailable request starts',async()=>{
  const e=setup();e.state.input.route=[];e.view.refresh();assert.equal(e.start.disabled,true);await e.start.fire('click');assert.equal(e.calls.length,0);
  e.state.input.route=['right'];const pending=e.start.fire('click');e.calls[0].reject(Error('compiler failed'));await pending;assert.match(e.status.textContent,/compiler failed.*No predicted result/);assert.equal(e.output.children.length,0);
  e.state.available=false;e.view.refresh();await e.start.fire('click');assert.equal(e.calls.length,1);
});
