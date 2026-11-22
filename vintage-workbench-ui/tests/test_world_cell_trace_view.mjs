// Explicit fake DOM and fake trace summaries: deterministic behavior/wording,
// not browser rendering, keyboard acceptance, real Worker transport or native evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldCellTraceView} from '../src/world-cell-trace-view.mjs';
import {createWorldNativeProofView} from '../src/world-native-proof-view.mjs';
class Element{
  constructor(doc,tag){this.doc=doc;this.tagName=tag;this.children=[];this.listeners={};this.attrs={};this.dataset={};this.textContent='';this.hidden=false;this.disabled=false;this.open=false;}
  append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=[...nodes];}setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(t,fn){(this.listeners[t]??=[]).push(fn);}fire(t,extra={}){return Promise.all((this.listeners[t]??[]).map(fn=>fn({target:this,...extra})));}focus(){this.doc.activeElement=this;}
}
const all=node=>[node,...node.children.flatMap(all)];
const find=(node,text)=>all(node).find(n=>n.textContent===text);
const text=node=>all(node).map(n=>n.textContent).join('\n');
function fakeProof({status='matched',signals=true}={}){
  const tiles=Array(192).fill(0);if(signals)tiles[18]=2;tiles[19]=3;
  const state={position:18,remaining:0,won:0,mapSha256:'a'.repeat(64)};
  return {format:'second-life-world-native-proof',version:1,target:'nes',status,world:{tiles,start:17},pixels:Array(64).fill(1),route:['right'],comparedMoves:1,totalMoves:1,observations:[{step:0,direction:null,expected:state,observed:state,matched:true},{step:1,direction:'right',expected:state,observed:state,matched:status==='matched'}],mismatch:status==='matched'?null:{step:1,field:'position',expected:18,observed:19},program:new Uint8Array([1,2,3]),frame:new Uint8Array(245760),source:'FAKE UNIT TEST SOURCE',width:256,height:240,inputSha256:'b'.repeat(64),sourceSha256:'c'.repeat(64),binarySha256:'d'.repeat(64),frameSha256:'e'.repeat(64),compilerVersion:'FAKE UNIT TEST COMPILER',runtimeVersion:'FAKE UNIT TEST RUNTIME'};
}
function fakeTrace(){return {
  format:'second-life-world-cell-trace-summary',version:1,cellIndex:18,sourceLineNumber:240,tokenColumn:15,sourceToken:'$02',tileValue:2,sourceLine:'.byte $00,$00,$02,$03 ; FAKE UI FIXTURE',romValue:2,romOffset:0x5012,cpuAddress:0xD002,ramAddress:0x312,
  identities:{inputSha256:'b'.repeat(64),sourceSha256:'c'.repeat(64),binarySha256:'d'.repeat(64),frameSha256:'e'.repeat(64),linkerDebugSha256:'f'.repeat(64)},
  checkpoints:[{step:0,direction:null,frame:60,expectedValue:2,observedValue:2,position:17,remaining:1,won:0},{step:1,direction:'right',frame:68,expectedValue:0,observedValue:0,position:18,remaining:0,won:0},{step:2,direction:'right',frame:76,expectedValue:0,observedValue:0,position:19,remaining:0,won:1}],
};}
function setup(proof=fakeProof()){
  const doc={createElement:tag=>new Element(doc,tag)},mount=new Element(doc,'main'),calls=[],downloads=[],state={current:true,busy:false};
  const view=createWorldCellTraceView({document:doc,mount,proof,isCurrent:()=>state.current,isBusy:()=>state.busy,download:(blob,name)=>downloads.push({blob,name}),runTrace:(passed,index,options)=>new Promise((resolve,reject)=>calls.push({proof:passed,index,options,resolve,reject}))});
  const details=mount.children[0],[summary,help,controls,selected,miniMap,status,output]=details.children;
  const [rowLabel,columnLabel,start,cancel]=controls.children,row=rowLabel.children[0],column=columnLabel.children[0];
  return {doc,mount,proof,state,view,calls,downloads,details,summary,help,row,column,start,cancel,selected,miniMap,status,output};
}
async function complete(e,trace=fakeTrace()){const pending=e.start.fire('click');e.calls.at(-1).resolve(trace);await pending;return trace;}

test('mount and opening disclosure do no work; first signal selection and accessible map are explicit',async()=>{
  const e=setup();assert.equal(e.calls.length,0);assert.equal(e.downloads.length,0);assert.equal(e.row.value,'2');assert.equal(e.column.value,'3');
  assert.equal(e.row.attrs['aria-label'],'Map row (1–12)');assert.equal(e.column.attrs['aria-label'],'Map column (1–16)');assert.equal(e.status.attrs['aria-live'],'polite');
  assert.equal(e.miniMap.children.length,192);assert.equal(e.miniMap.attrs.role,'img');assert.match(e.miniMap.attrs['aria-label'],/Selected row 2, column 3, signal/);
  assert.match(e.selected.textContent,/Zero-based data index 18 = 1 × 16 \+ 2/);assert.ok(e.miniMap.children[18].className.includes('world-cell-selected'));
  e.details.open=true;await e.details.fire('toggle');await e.details.fire('toggle');assert.equal(e.calls.length,0);assert.match(e.status.textContent,/Nothing runs until you press Trace this cell/);
  assert.match(e.help.textContent,/leaves your map, editor and live game unchanged/);assert.equal(e.cancel.hidden,true);
});

test('without a signal the default selection is the first cell; incomplete map cannot start',async()=>{
  const e=setup(fakeProof({signals:false}));assert.equal(e.row.value,'1');assert.equal(e.column.value,'1');
  const proof=fakeProof();proof.world.tiles.pop();const invalid=setup(proof);assert.equal(invalid.start.disabled,true);await invalid.start.fire('click');assert.equal(invalid.calls.length,0);
});

for(const [row,column]of [['0','1'],['13','1'],['1','0'],['1','17'],['1.0','1'],['1e1','1'],['01','1'],[' 1','1'],['1','+1'],['','1'],['1','2.5']])test('invalid row/column '+JSON.stringify([row,column])+' is rejected even by synthetic click',async()=>{
  const e=setup();e.row.value=row;e.column.value=column;await e.row.fire('input');assert.equal(e.start.disabled,true);await e.start.fire('click');assert.equal(e.calls.length,0);assert.match(e.selected.textContent,/whole-number row/);
});

test('both endpoint selections and selection labels use correct one-based to zero-based mapping',async()=>{
  for(const [row,column,index]of [['1','1',0],['12','16',191]]){
    const e=setup();e.row.value=row;e.column.value=column;await e.column.fire('input');const pending=e.start.fire('click');assert.equal(e.calls[0].index,index);
    await e.cancel.fire('click');e.calls[0].resolve(fakeTrace());await pending;
  }
});

test('one explicit start blocks repeated clicks and progress keeps actual replay separate from predicted data',async()=>{
  const e=setup(),before=structuredClone(e.proof),pending=e.start.fire('click');await e.start.fire('click');assert.equal(e.calls.length,1);assert.equal(e.start.disabled,true);assert.equal(e.cancel.hidden,false);assert.equal(e.calls[0].proof,e.proof);
  e.calls[0].options.onProgress({stage:'compile',step:0,total:2});assert.match(e.status.textContent,/Compiling the same captured source with linker metadata/);
  e.calls[0].options.onProgress({stage:'replay',step:1,total:2});assert.match(e.status.textContent,/Reading real NES RAM after attempt 1 of 2/);
  e.calls[0].options.onProgress({stage:'complete',step:2,total:2});assert.match(e.status.textContent,/Checking source, cartridge and RAM identities/);
  e.calls[0].resolve(fakeTrace());await pending;assert.equal(e.cancel.hidden,true);assert.equal(e.start.disabled,false);assert.deepEqual(e.proof,before);assert.equal(e.downloads.length,0);
});

test('source, file offset, CPU address and observed RAM remain distinct; checkpoint wording is honest',async()=>{
  const e=setup(),trace=await complete(e),body=text(e.output);
  assert.match(body,/WorldData, line 240, character 15: \$02 \(signal\).*map data, not a CPU instruction/);
  assert.match(body,/ROM file offset \$5012.*NES CPU ROM address \$D002.*File offsets and CPU addresses are different/);
  assert.match(body,/RAM address \$0312.*read from the replayed NES core, not inferred from the source or a whole-map hash/);
  assert.match(body,/Initial state, NES frame 60: measured RAM \$02; editor model expected \$02.*exit not reached/);
  assert.match(body,/Browser emulation, not physical hardware/);assert.match(body,/not a signed attestation, imported proof or learning grade/);assert.match(body,/Live play starts separately at reset/);
  assert.match(body,/Every complete 192-byte RAM snapshot matches its native checkpoint hash/);for(const hash of Object.values(trace.identities))assert.ok(body.includes(hash));
  const checkpoint=all(e.output).find(n=>n.tagName==='select');assert.equal(checkpoint.attrs['aria-label'],'Replay checkpoint');checkpoint.value='1';await checkpoint.fire('change');
  assert.match(text(e.output),/After attempt 1 \(right\), NES frame 68: measured RAM \$00; editor model expected \$00/);assert.match(text(e.output),/signal was collected.*RAM cell is now floor \(\$00\).*cartridge data remains signal \(\$02\)/);
  checkpoint.value='2';await checkpoint.fire('change');assert.match(text(e.output),/NES frame 76.*exit reached/);
  const unchanged=text(e.output);for(const value of ['-1','01','3','1.0','NaN']){checkpoint.value=value;await checkpoint.fire('change');assert.equal(text(e.output),unchanged);}
});

test('download is explicit, exact JSON, and is blocked for busy, stale and replaced results',async()=>{
  const e=setup(),trace=await complete(e),download=find(e.output,'Download cell trace');await download.fire('click');assert.equal(e.downloads.length,1);assert.equal(e.downloads[0].name,'world-cell-trace.json');assert.equal(e.downloads[0].blob.type,'application/json');assert.equal(await e.downloads[0].blob.text(),JSON.stringify(trace,null,2)+'\n');
  e.state.busy=true;await download.fire('click');e.state.busy=false;e.state.current=false;await download.fire('click');assert.equal(e.downloads.length,1);
  e.state.current=true;e.view.invalidate();await download.fire('click');assert.equal(e.downloads.length,1);await complete(e);await download.fire('click');assert.equal(e.downloads.length,1);
});

test('cancel restores trigger focus, aborts, drops late callbacks, and allows a fresh retry',async()=>{
  const e=setup(),pending=e.start.fire('click'),old=e.calls[0];await e.cancel.fire('click');assert.equal(old.options.signal.aborted,true);assert.equal(e.doc.activeElement,e.start);assert.equal(e.output.children.length,0);
  const message=e.status.textContent;old.options.onProgress({stage:'complete',step:2,total:2});old.resolve(fakeTrace());await pending;assert.equal(e.status.textContent,message);assert.match(message,/verified route and exports are unchanged/);
  await complete(e);assert.equal(e.calls.length,2);assert.match(e.status.textContent,/measured 3 native RAM checkpoints/);
});

test('changing either selection cancels work and old completion cannot clear a newer request',async()=>{
  for(const field of ['row','column']){
    const e=setup(),oldPending=e.start.fire('click'),old=e.calls[0];e[field].value='4';await e[field].fire('input');assert.equal(old.options.signal.aborted,true);
    const newer=e.start.fire('click');assert.equal(e.calls.length,2);old.resolve(fakeTrace());await oldPending;assert.equal(e.start.disabled,true);assert.equal(e.cancel.hidden,false);assert.equal(e.calls[1].options.signal.aborted,false);assert.equal(e.output.children.length,0);
    e.calls[1].resolve(fakeTrace());await newer;assert.match(e.status.textContent,/measured 3/);
  }
});

test('closing running or complete trace clears it and reopening never starts it',async()=>{
  for(const completed of [false,true]){
    const e=setup();e.details.open=true;const pending=e.start.fire('click');let download;
    if(completed){e.calls[0].resolve(fakeTrace());await pending;download=find(e.output,'Download cell trace');}
    e.details.open=false;await e.details.fire('toggle');assert.equal(e.output.children.length,0);assert.match(e.status.textContent,/closed/);
    if(!completed){assert.equal(e.calls[0].options.signal.aborted,true);e.calls[0].resolve(fakeTrace());await pending;}
    if(download)await download.fire('click');assert.equal(e.downloads.length,0);
    e.details.open=true;await e.details.fire('toggle');assert.equal(e.calls.length,1);assert.equal(e.output.children.length,0);
  }
});

for(const reason of ['current','busy','invalidate','dispose'])test(reason+' invalidation aborts and drops late success and rejection',async()=>{
  for(const rejects of [false,true]){
    const e=setup(),pending=e.start.fire('click');
    if(reason==='current')e.state.current=false;else if(reason==='busy')e.state.busy=true;else e.view[reason]();e.view.refresh();
    assert.equal(e.calls[0].options.signal.aborted,true);const message=e.status.textContent;
    e.calls[0].options.onProgress({stage:'replay',step:1,total:2});rejects?e.calls[0].reject(Error('late failure')):e.calls[0].resolve(fakeTrace());await pending;
    assert.equal(e.output.children.length,0);assert.equal(e.status.textContent,message);
    if(reason==='dispose'){await e.start.fire('click');assert.equal(e.calls.length,1);}
  }
});

test('stale successful summary and checkpoint handlers cannot mutate current output',async()=>{
  const e=setup();await complete(e);const old=all(e.output).find(n=>n.tagName==='select');e.view.invalidate();await complete(e);const before=text(e.output);old.value='1';await old.fire('change');assert.equal(text(e.output),before);
  e.state.current=false;e.view.refresh();assert.equal(e.output.children.length,0);
});

test('local failure shows no predicted reading or export, and retry remains available',async()=>{
  const e=setup(),pending=e.start.fire('click');e.calls[0].reject(Error('compiler failed'));await pending;assert.match(e.status.textContent,/compiler failed.*No predicted reading is substituted/);assert.equal(e.output.children.length,0);assert.equal(e.start.disabled,false);assert.equal(e.cancel.hidden,true);
  await complete(e);assert.equal(e.calls.length,2);
});

test('markup-looking source is plain text in a pre element',async()=>{
  const e=setup(),trace=fakeTrace();trace.sourceLine='<img src=x onerror=alert(1)>';await complete(e,trace);assert.equal(all(e.output).some(n=>n.tagName==='img'),false);assert.equal(find(e.output,trace.sourceLine).tagName,'pre');
});

function parentSetup(){
  const doc={createElement:tag=>new Element(doc,tag)},mount=new Element(doc,'main'),calls=[],state={revision:0,available:true,busy:false};
  const proof=fakeProof(),input={world:proof.world,pixels:proof.pixels,route:proof.route};
  const view=createWorldNativeProofView({document:doc,mount,getInput:()=>input,getRevision:()=>state.revision,isAvailable:()=>state.available,isBusy:()=>state.busy,download(){},runProof:()=>new Promise((resolve,reject)=>calls.push({resolve,reject}))});
  const start=find(mount,'Verify route on NES');return {doc,mount,calls,state,view,start};
}
test('parent integration mounts optional trace only after matched proof; reverify clears old controls',async()=>{
  const e=parentSetup();assert.equal(find(e.mount,'Trace this cell'),undefined);
  let pending=e.start.fire('click');e.calls[0].resolve(fakeProof({status:'mismatch'}));await pending;assert.equal(find(e.mount,'Trace this cell'),undefined);
  pending=e.start.fire('click');e.calls[1].resolve(fakeProof());await pending;assert.ok(find(e.mount,'Trace this cell'));assert.ok(find(e.mount,'Download NES cartridge'));
  pending=e.start.fire('click');assert.equal(find(e.mount,'Trace this cell'),undefined);e.calls[2].resolve(fakeProof());await pending;assert.equal(all(e.mount).filter(n=>n.textContent==='Trace this cell').length,1);
});

test('parent integration aborts in-flight cell Worker on revision and new verification',async t=>{
  const previous=globalThis.Worker,workers=[];t.after(()=>{if(previous===undefined)delete globalThis.Worker;else globalThis.Worker=previous;});
  globalThis.Worker=class{constructor(){this.terminated=0;workers.push(this);}postMessage(input){this.input=input;}terminate(){this.terminated++;}};
  for(const change of ['revision','verify']){
    const e=parentSetup(),proofPending=e.start.fire('click');e.calls[0].resolve(fakeProof());await proofPending;
    const cellStart=find(e.mount,'Trace this cell'),initialCount=workers.length,cellPending=cellStart.fire('click');
    for(let i=0;i<100&&(workers.length===initialCount||!workers.at(-1).input);i++)await new Promise(resolve=>setImmediate(resolve));
    const worker=workers.at(-1);assert.ok(worker?.input,'The actual client constructed the disposable fake Worker');assert.equal(worker.terminated,0);
    assert.equal(workers.length,initialCount+1);const count=workers.length;
    let reverify;if(change==='revision'){e.state.revision++;e.view.refresh();}else reverify=e.start.fire('click');
    await cellPending;assert.ok(worker.terminated>=1);assert.equal(find(e.mount,'Trace this cell'),undefined);await cellStart.fire('click');assert.equal(workers.length,count);
    if(reverify){e.calls[1].resolve(fakeProof());await reverify;}
  }
});

test('replay explorer compares adjacent measured RAM with cartridge without starting a second replay',async()=>{
  const e=setup();await complete(e);
  const previous=find(e.output,'Previous checkpoint'),next=find(e.output,'Next checkpoint'),jump=find(e.output,'Jump to byte change');
  assert.equal(previous.disabled,true);
  const values=()=>all(e.output).filter(node=>node.tagName==='dd').map(node=>node.textContent);
  assert.deepEqual(values(),['No earlier checkpoint','$02 signal · frame 60','$02']);
  await jump.fire('click');
  assert.deepEqual(values(),['$02 signal · frame 60','$00 floor · frame 68','$02']);
  assert.ok(find(e.output,'RAM byte changed.'));
  await next.fire('click');
  assert.equal(next.disabled,true);
  assert.ok(find(e.output,'RAM byte unchanged.'));
  await next.fire('click');
  assert.deepEqual(values(),['$00 floor · frame 68','$00 floor · frame 76','$02']);
  await previous.fire('click');
  assert.deepEqual(values(),['$02 signal · frame 60','$00 floor · frame 68','$02']);
  assert.equal(e.calls.length,1);
  assert.equal(e.downloads.length,0);
  e.view.invalidate();
  await jump.fire('click');
  assert.equal(e.output.children.length,0);
});

test('replay controls never expose unmeasured or constant-byte transitions',async()=>{
  const e=setup(),trace=fakeTrace();
  for(const point of trace.checkpoints)point.expectedValue=point.observedValue=2;
  assert.equal(find(e.output,'Jump to byte change'),undefined);
  await complete(e,trace);
  assert.equal(find(e.output,'Jump to byte change'),undefined);
  assert.ok(find(e.output,'This RAM byte did not change during the captured route.'));
  assert.equal(e.calls.length,1);
});
