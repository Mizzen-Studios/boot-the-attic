'use strict';
// Actual Room + Foundry controllers with deterministic DOM, runtime and proof
// doubles. No native replay or rendered-browser acceptance is claimed.
const test=require('node:test'),assert=require('node:assert/strict');
const {ready,flush,start,edit}=require('./test_room_ui.cjs');
function capsule({title='Signal corridor',route=['right','right']}={}){const tiles=Array(192).fill(1);tiles[17]=0;tiles[18]=2;tiles[19]=3;return {format:'second-life-world-challenge',version:1,title,world:{tiles,start:17},pixels:Array(64).fill(1),route};}
const gate=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const snapshot=e=>JSON.parse(e.value('JSON.stringify(spriteFoundry.snapshot())'));
function controls(e){
 const all=e.e.worldEditor.querySelectorAll('*');
 // The existing fixture only matches named tags/classes, not a universal selector.
 const nodes=[];const walk=n=>{nodes.push(n);for(const c of n.children||[])walk(c);};walk(e.e.worldEditor);
 const button=text=>nodes.find(n=>n.tagName==='BUTTON'&&n.textContent===text);
 const section=nodes.find(n=>n.className==='world-challenge');
 const descendants=[];const collect=n=>{descendants.push(n);for(const c of n.children||[])collect(c);};collect(section);
 return {nodes,button,section,file:descendants.find(n=>n.tagName==='INPUT'&&n.type==='file'),review:descendants.find(n=>n.className==='world-challenge-review'),replace:button('Replace map, drawing and route'),cancel:button('Cancel'),save:button('Save challenge'),verify:button('Verify route on NES')};
}
async function open(options={}){const e=await ready(false,{nesReady:true,...options});e.e.foundryToggle.click();e.e.worldMode.value='world';e.e.worldMode.fire('change');return {e,c:controls(e)};}
async function stage(c,value=capsule()){const json=JSON.stringify(value);c.file.files=[{size:Buffer.byteLength(json),text:async()=>json}];c.file.fire('change');await flush();assert.equal(c.review.hidden,false);}
async function restore(c,value=capsule()){await stage(c,value);c.replace.click();await flush();}

test('staging preserves dirty source/live runtime; explicit restore changes only map, pixels and route',async()=>{
 const {e,c}=await open();edit(e,'; preserve dirty editor source');const live=await start(e),source=e.e.source.value,old=snapshot(e),build=e.value('lastBuild'),buildCount=e.builds.length;
 await stage(c);assert.deepEqual(snapshot(e),old);assert.equal(live.stops,0);assert.equal(e.e.source.value,source);
 c.replace.click();await flush();const after=snapshot(e);assert.deepEqual(after.world,capsule().world);assert.deepEqual(after.pixels,capsule().pixels);
 assert.equal(e.e.source.value,source);assert.equal(e.value('controller.dirty'),true);assert.equal(e.builds.length,buildCount);assert.equal(e.instances.length,1);assert.equal(live.stops,0);assert.equal(live.status.state,'running');assert.equal(e.value('lastBuild'),build);
 assert.equal(c.review.hidden,true);assert.equal(c.verify.disabled,false);assert.ok(c.nodes.some(n=>n.id==='worldPlaytestStatus'&&/Map complete/.test(n.textContent)));
});
test('identical challenge restore aborts an old proof and rejects its late result without a native call',async()=>{
 const pending=gate(),runs=[];const {e,c}=await open({worldNativeProofRunner:(input,options)=>{runs.push({input,options});return pending.promise;}});
 await restore(c);c.verify.click();await flush();assert.equal(runs.length,1);assert.equal(runs[0].options.signal.aborted,false);
 const before=snapshot(e);await stage(c);assert.equal(runs[0].options.signal.aborted,false,'Review alone must not end the existing proof');c.replace.click();await flush();
 assert.equal(runs[0].options.signal.aborted,true);assert.deepEqual(snapshot(e).world,before.world);assert.deepEqual(snapshot(e).pixels,before.pixels);assert.equal(runs.length,1);
 pending.resolve({status:'matched'});await flush();assert.equal(c.verify.disabled,false);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.document.downloads.length,0);
 const proof=c.nodes.find(n=>n.className==='world-native-proof-output');assert.equal(proof.children.length,0,'Cancelled proof must not restore output');
});
test('restored unfinished route can continue in the editor and must be freshly verified',async()=>{
 const runs=[];const pending=gate();const {e,c}=await open({worldNativeProofRunner:(input,options)=>{runs.push({input,options});return pending.promise;}});
 await restore(c,capsule({route:['left']}));assert.equal(c.verify.disabled,false);assert.equal(c.button('Move right').disabled,false);c.button('Move right').click();c.verify.click();await flush();
 assert.equal(runs.length,1);assert.deepEqual(Array.from(runs[0].input.route),['left','right']);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 e.e.foundryClose.click();assert.equal(runs[0].options.signal.aborted,true);pending.resolve({status:'matched'});await flush();
});
test('route change cancels an in-flight capsule read even without a source revision change',async()=>{
 const {e,c}=await open();await restore(c,capsule({route:['left']}));const pending=gate();c.file.files=[{size:100,text:()=>pending.promise}];c.file.fire('change');
 const before=snapshot(e);c.button('Move right').click();pending.resolve(JSON.stringify(capsule()));await flush();assert.equal(c.review.hidden,true);assert.deepEqual(snapshot(e).world,before.world);
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
test('route change discards a staged capsule and prevents stale replacement',async()=>{
 const {e,c}=await open();await restore(c,capsule({route:['left']}));await stage(c,capsule({title:'Discard me'}));c.button('Move right').click();assert.equal(c.review.hidden,true);c.replace.click();await flush();
 assert.equal(c.review.hidden,true);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
test('map and sprite undo remain separate after challenge restore',async()=>{
 const {e,c}=await open(),before=snapshot(e);await restore(c);e.e.worldUndo.click();await flush();assert.deepEqual(snapshot(e).world,before.world);assert.deepEqual(snapshot(e).pixels,capsule().pixels);
 e.e.foundryUndo.click();await flush();assert.deepEqual(snapshot(e).pixels,before.pixels);assert.equal(c.verify.disabled,true);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
test('close and reopen cannot revive a staged challenge or delayed file completion',async()=>{
 const {e,c}=await open();await stage(c);e.e.foundryClose.click();e.e.foundryToggle.click();assert.equal(c.review.hidden,true);
 const pending=gate();c.file.files=[{size:100,text:()=>pending.promise}];c.file.fire('change');e.e.foundryClose.click();e.e.foundryToggle.click();pending.resolve(JSON.stringify(capsule()));await flush();assert.equal(c.review.hidden,true);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});

test('sprite edit discards staged import and preserves the newer drawing against stale Replace',async()=>{
 const {e,c}=await open();await restore(c,capsule({route:['left']}));await stage(c,capsule({title:'Stale after sprite edit'}));
 e.e.foundryPaint.value='2';e.e.foundryPaint.fire('change');e.e.foundryGrid.querySelectorAll('button')[0].click();await flush();
 assert.equal(c.review.hidden,true);assert.equal(snapshot(e).pixels[0],2);const after=snapshot(e);c.replace.click();await flush();assert.deepEqual(snapshot(e),after);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
