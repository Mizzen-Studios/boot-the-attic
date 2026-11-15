// Independent DOM/lifecycle doubles. Not browser rendering or native execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldChallengeView, WORLD_CHALLENGE_FILENAME} from '../src/world-challenge-view.mjs';
import {createWorldChallenge, serializeWorldChallenge, parseWorldChallenge} from '../src/world-challenge.mjs';
import {createWorldFoundry} from '../src/world-foundry-view.mjs';

function input() {
  const tiles=Array(192).fill(1);tiles[17]=0;tiles[18]=2;tiles[19]=3;
  return {world:{tiles,start:17},pixels:Array(64).fill(1),route:['right','right']};
}
const text = title => serializeWorldChallenge(createWorldChallenge({title:title||'Signal corridor',...input()}));
const gate = () => {let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
class Element {
  constructor(doc,tag){this.doc=doc;this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.attrs={};this.listeners={};this.textContent='';this.className='';this.hidden=false;this.disabled=false;this.value='';this.files=[];this.dataset={};}
  append(...nodes){for(const node of nodes){this.children.push(node);node.parentNode=this;}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  removeAttribute(key){delete this.attrs[key];}
  setAttribute(key,value){this.attrs[key]=String(value);}
  getAttribute(key){return this.attrs[key]??null;}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  focus(){this.doc.activeElement=this;}
  async fire(type){for(const fn of this.listeners[type]||[])await fn({target:this,preventDefault(){}});}
  set innerHTML(value){throw Error('innerHTML must not be used for capsule content');}
}
function fixture(options={}){
  const doc={activeElement:null,createElement(tag){return new Element(this,tag);}}, mount=doc.createElement('div');
  const state={revision:1,available:true,busy:false,input:input()},restores=[],downloads=[];
  const restore=options.restore||((capsule)=>{restores.push(capsule);return true;});
  const ui=createWorldChallengeView({document:doc,mount,getInput:()=>state.input,getRevision:()=>state.revision,isAvailable:()=>state.available,isBusy:()=>state.busy,restore,download:(blob,name)=>downloads.push({blob,name})});
  const nodes=()=>{const out=[];const walk=n=>{out.push(n);n.children.forEach(walk);};walk(mount);return out;};
  const button=label=>nodes().find(n=>n.tagName==='BUTTON'&&n.textContent===label);
  const section=nodes().find(n=>n.className==='world-challenge'),review=nodes().find(n=>n.className==='world-challenge-review');
  const file=nodes().find(n=>n.tagName==='INPUT'&&n.type==='file'), title=nodes().find(n=>n.tagName==='INPUT'&&n.type==='text');
  const status=nodes().find(n=>n.attrs.role==='status');
  async function pick(value=text(),size=new TextEncoder().encode(typeof value==='string'?value:'').length){file.files=[{size,text:()=>Promise.resolve(value)}];await file.fire('change');}
  function pending(g,size=50){file.files=[{size,text:()=>g.promise}];return file.fire('change');}
  return {doc,mount,state,restores,downloads,ui,nodes,section,review,file,title,status,pick,pending,save:button('Save challenge'),replace:button('Replace map, drawing and route'),cancel:button('Cancel')};
}
const visible = node => {for(let n=node;n;n=n.parentNode)if(n.hidden)return false;return true;};

test('opening only stages a reviewed capsule without restoring or downloading',async()=>{
  const f=fixture(),before=structuredClone(f.state.input);await f.pick();
  assert.equal(f.review.hidden,false);assert.equal(f.restores.length,0);assert.equal(f.downloads.length,0);assert.deepEqual(f.state.input,before);
  assert.equal(f.replace.disabled,false);assert.equal(f.doc.activeElement.tagName,'H5');
  assert.match(f.status.textContent,/ready to review/i);assert.ok(f.nodes().some(n=>/Editor simulation: reaches the exit/.test(n.textContent)));
  assert.ok(f.nodes().some(n=>/native verification is not imported|native observation/.test(n.textContent)));
});
test('save downloads only data and accurately says download started',async()=>{
  const f=fixture();f.title.value='Saved challenge';await f.save.fire('click');
  assert.equal(f.downloads.length,1);assert.equal(f.downloads[0].name,WORLD_CHALLENGE_FILENAME);
  const value=parseWorldChallenge(await f.downloads[0].blob.text());assert.equal(value.title,'Saved challenge');assert.deepEqual(value.route,f.state.input.route);assert.equal(f.restores.length,0);
  assert.match(f.status.textContent,/download started/i);assert.doesNotMatch(f.status.textContent,/file (?:is |was )?saved/i);
});
test('title and imported text are rendered as text, never HTML',async()=>{
  const f=fixture(),title='<img src=x onerror=alert(1)>';await f.pick(text(title));
  assert.ok(f.nodes().some(n=>n.textContent==='Title: '+title));assert.equal(f.restores.length,0);
});
test('replace consumes staged capsule once and requires fresh verification',async()=>{
  const f=fixture();await f.pick();await f.replace.fire('click');await f.replace.fire('click');
  assert.equal(f.restores.length,1);assert.equal(f.review.hidden,true);assert.equal(f.replace.disabled,true);assert.match(f.status.textContent,/Verify route on NES/);
  assert.equal(f.downloads.length,0);
});
test('explicit Cancel restores usable focus without replacing data',async()=>{
  const f=fixture();await f.pick();f.cancel.focus();await f.cancel.fire('click');
  assert.equal(f.review.hidden,true);assert.equal(f.restores.length,0);assert.ok(visible(f.doc.activeElement),'Cancel must not leave focus in a hidden review');assert.equal(f.doc.activeElement,f.file);
});
test('explicit Replace restores usable focus after the review is hidden',async()=>{
  const f=fixture();await f.pick();f.replace.focus();await f.replace.fire('click');
  assert.equal(f.restores.length,1);assert.ok(visible(f.doc.activeElement),'Replace must not leave focus in a hidden review');
});
test('external invalidation does not steal newer navigation focus',async()=>{
  const f=fixture();await f.pick();const outside=f.doc.createElement('button');outside.focus();f.ui.invalidate('Navigation changed.');
  assert.equal(f.doc.activeElement,outside);assert.equal(f.review.hidden,true);assert.equal(f.restores.length,0);
});
test('review warns only about undo history that actually exists',()=>{
  const f=fixture();assert.ok(!f.nodes().some(n=>/route.*Each keeps its own undo history/i.test(n.textContent)));
});
test('oversized file is rejected without reading or replacing it',async()=>{
  const f=fixture();let reads=0;f.file.files=[{size:16385,text(){reads++;return text();}}];await f.file.fire('change');
  assert.equal(reads,0);assert.equal(f.review.hidden,true);assert.equal(f.restores.length,0);assert.match(f.status.textContent,/16 KiB/);
});
test('malformed and proof-bearing files clear older review without effects',async()=>{
  const f=fixture();await f.pick();assert.equal(f.review.hidden,false);await f.pick('{');assert.equal(f.review.hidden,true);assert.equal(f.restores.length,0);
  const v=JSON.parse(text());v.proof={status:'matched'};await f.pick(JSON.stringify(v));assert.equal(f.review.hidden,true);assert.equal(f.restores.length,0);assert.equal(f.downloads.length,0);
});
test('same file can be selected after Cancel',async()=>{
  const f=fixture();await f.pick();assert.equal(f.file.value,'');await f.cancel.fire('click');await f.pick();assert.equal(f.review.hidden,false);assert.equal(f.restores.length,0);
});
for(const outcome of ['resolve','reject'])test('older '+outcome+' cannot overwrite newer staged file',async()=>{
  const f=fixture(),old=gate(),p=f.pending(old);await f.pick(text('Newer challenge'));const status=f.status.textContent;
  outcome==='resolve'?old.resolve(text('Old challenge')):old.reject(Error('Old read failure'));await p;
  assert.equal(f.status.textContent,status);assert.ok(f.nodes().some(n=>n.textContent==='Title: Newer challenge'));await f.replace.fire('click');assert.equal(f.restores[0].title,'Newer challenge');
});
for(const change of ['revision','unavailable','busy'])for(const outcome of ['resolve','reject'])test('pending '+outcome+' after '+change+' cannot stage, focus or overwrite current status',async()=>{
  const f=fixture(),g=gate(),p=f.pending(g);const outside=f.doc.createElement('button');outside.focus();
  if(change==='revision')f.state.revision++;else if(change==='unavailable')f.state.available=false;else f.state.busy=true;
  // The asynchronous callback must independently guard current state, even if
  // the next host refresh has not run yet.
  const status=f.status.textContent;
  outcome==='resolve'?g.resolve(text()):g.reject(Error('Late stale error'));await p;
  assert.equal(f.review.hidden,true);assert.equal(f.restores.length,0);assert.equal(f.doc.activeElement,outside);assert.equal(f.status.textContent,status);
  f.ui.refresh();assert.equal(f.review.hidden,true);
});
test('refresh invalidates a staged capsule after edit; replacing cannot apply it',async()=>{
  const f=fixture();await f.pick();f.state.revision++;f.ui.refresh();await f.replace.fire('click');assert.equal(f.restores.length,0);assert.equal(f.review.hidden,true);
});
test('replacement rechecks revision without requiring a host refresh first',async()=>{
  const f=fixture();await f.pick();f.state.revision++;await f.replace.fire('click');assert.equal(f.restores.length,0);assert.equal(f.review.hidden,true);
});
test('busy/unavailable programmatic actions cannot download or restore',async()=>{
  for(const flag of ['busy','available']){const f=fixture();await f.pick();f.state[flag]=flag==='busy';await f.replace.fire('click');await f.save.fire('click');await f.pick();assert.equal(f.restores.length,0);assert.equal(f.downloads.length,0);}
});
test('false or thrown restore never reports success and cannot be repeated',async()=>{
  for(const mode of ['false','throw']){let calls=0;const f=fixture({restore(){calls++;if(mode==='throw')throw Error('Test restore failure');return false;}});await f.pick();await f.replace.fire('click');await f.replace.fire('click');assert.equal(calls,1);assert.doesNotMatch(f.status.textContent,/^Restored/);assert.equal(f.review.hidden,true);}
});
test('reentrant host invalidation during restore cannot repeat or resurrect a review',async()=>{
  let f,calls=0;f=fixture({restore(){calls++;f.state.revision++;f.ui.invalidate('Host applied capsule');return true;}});await f.pick();await f.replace.fire('click');assert.equal(calls,1);assert.equal(f.review.hidden,true);assert.equal(f.replace.disabled,true);
});
test('empty route cannot be exported even if a disabled save receives a synthetic click',async()=>{
  const f=fixture();f.state.input.route=[];f.ui.refresh();assert.equal(f.save.disabled,true);await f.save.fire('click');assert.equal(f.downloads.length,0);assert.equal(f.restores.length,0);
});

test('actual World Foundry rejects a no-op drawing setter rather than claiming successful restore',async()=>{
  const doc={activeElement:null,createElement(tag){return new Element(this,tag);}},els={};
  for(const id of ['worldEditor','worldGrid','worldStatus','worldMode','worldPaint','worldReset','worldExport','worldImport','worldUndo','worldRedo','worldValidation'])els[id]=doc.createElement('div');
  doc.getElementById=id=>{assert.ok(els[id],id);return els[id];};
  let revision=0,setAttempts=0;const originalPixels=Array(64).fill(2);
  const ui=createWorldFoundry({document:doc,getPixels:()=>originalPixels,setPixels(){setAttempts++;},getRevision:()=>revision,isOpen:()=>true,isBusy:()=>false,onChange:()=>revision++,download(){throw Error('Unexpected download');}});
  els.worldMode.value='world';await els.worldMode.fire('change');
  const nodes=[];const walk=n=>{nodes.push(n);n.children.forEach(walk);};walk(els.worldEditor);
  const file=nodes.find(n=>n.tagName==='INPUT'&&n.type==='file'),replace=nodes.find(n=>n.textContent==='Replace map, drawing and route'),review=nodes.find(n=>n.className==='world-challenge-review');
  file.files=[{size:500,text:async()=>text()}];await file.fire('change');assert.equal(review.hidden,false);await replace.fire('click');
  assert.equal(setAttempts,1);assert.equal(review.hidden,true);assert.deepEqual(originalPixels,Array(64).fill(2));
  assert.ok(nodes.some(n=>/^Restore failed part way:.*drawing did not accept/.test(n.textContent)),'No-op setter must be reported as a partial restore failure');
  assert.ok(!nodes.some(n=>/^Restored "/.test(n.textContent)));
  assert.equal(nodes.find(n=>n.textContent==='Verify route on NES').disabled,true,'Failed restore must not install the incoming route');
  assert.deepEqual(ui.snapshot(),input().world,'The map portion may already have changed and must be reported honestly');
});
