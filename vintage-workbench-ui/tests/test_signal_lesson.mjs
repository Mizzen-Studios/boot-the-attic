// Controller and wiring checks for the signal predict/check lesson. The native
// worker clients are replaced by fakes whose values come from the real playtest
// engine. The native proof/trace path itself is covered by the existing
// test_cell_transfer_native.mjs and test_judge_journey_native.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorldPlaytest} from '../src/world-playtest.mjs';
import {SIGNAL_LESSON,SIGNAL_LESSON_IDS,createSignalLesson,createSignalLessonInput,buildSignalLessonResult,bindSignalLesson} from '../src/signal-lesson.mjs';

const H=char=>char.repeat(64),ROM=new Uint8Array([1,2,3]);
const identities={inputSha256:H('a'),sourceSha256:H('b'),binarySha256:H('c'),frameSha256:H('d')};
function fakes(overrides={}){
  const calls={proof:0,trace:0,abortedProof:[],abortedTrace:[]};
  const proof={status:'matched',program:ROM,...identities};
  const game=createWorldPlaytest(createSignalLessonInput().world);
  const checkpoints=[{step:0,direction:null,frame:60,expectedValue:2,observedValue:2,position:33,remaining:3,won:0}];
  const cell=SIGNAL_LESSON.cellIndex;
  let state=game.snapshot();checkpoints[0]={...checkpoints[0],expectedValue:state.tiles[cell],observedValue:state.tiles[cell],position:state.position,remaining:state.remaining};
  for(let step=1;step<=SIGNAL_LESSON.moves;step++){
    state=game.move('right');
    checkpoints.push({step,direction:'right',frame:60+8*step,expectedValue:state.tiles[cell],observedValue:state.tiles[cell],position:state.position,remaining:state.remaining,won:0});
  }
  const trace={cellIndex:cell,romValue:2,identities:{...identities,linkerDebugSha256:H('e')},checkpoints,scope:'Fake scope text.'};
  const deps={
    runProof:async(input,{signal})=>{calls.proof++;calls.abortedProof.push(signal);return proof;},
    validateProof:async raw=>raw,
    runTrace:async(p,index,{signal})=>{calls.trace++;calls.abortedTrace.push(signal);assert.equal(index,cell);return trace;},
    sha256:async()=>identities.binarySha256,...overrides,
  };
  return {deps,calls,proof,trace};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};

test('lesson input is the default world, four moves right, with Signal at cell 37',()=>{
  const input=createSignalLessonInput();
  assert.deepEqual(input.route,['right','right','right','right']);
  assert.equal(input.world.start,33);assert.equal(input.world.tiles[37],2);
  input.route.pop();assert.equal(createSignalLessonInput().route.length,4,'each call returns a fresh input');
});

test('a measured Signal to Floor change is reported, with ROM unchanged, for a correct and a wrong prediction',async()=>{
  const {deps}=fakes();
  const lesson=createSignalLesson(deps);lesson.open();
  assert.equal(lesson.choose(0),true);assert.equal(await lesson.measure(),true);
  const {phase,result}=lesson.state;assert.equal(phase,'done');
  assert.equal(result.before.value,2);assert.equal(result.after.value,0);assert.equal(result.signalToFloor,true);
  assert.equal(result.matched,true);assert.equal(result.before.position,33);assert.equal(result.after.position,37);
  assert.equal(result.before.remaining,3);assert.equal(result.after.remaining,2);assert.equal(result.rom.value,2);assert.equal(result.hashes.rom,identities.binarySha256);assert.equal(result.before.hex,'Signal $02');assert.equal(result.after.hex,'Floor $00');
  lesson.reset();assert.equal(lesson.state.prediction,null);assert.equal(lesson.state.result,null);
  lesson.choose(2);await lesson.measure();assert.equal(lesson.state.result.matched,false);assert.equal(lesson.state.result.after.label,'Floor (0)');
});

test('results are built only from complete, consistent measurements',async()=>{
  const {proof,trace}=fakes();
  const sha256=async()=>identities.binarySha256;
  await assert.rejects(buildSignalLessonResult({prediction:null,proof,trace,sha256}),/prediction/);
  await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace:{...trace,checkpoints:trace.checkpoints.slice(0,4)},sha256}),/five/);
  await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace:{...trace,cellIndex:147},sha256}),/different cell/);
  await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace:{...trace,checkpoints:trace.checkpoints.map((c,i)=>i===4?{...c,observedValue:2}:c)},sha256}),/differs/);
  await assert.rejects(buildSignalLessonResult({prediction:0,proof:{...proof,status:'mismatch'},trace,sha256}),/did not match/);
  await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace,sha256:async()=>H('f')}),/recomputed ROM hash/,'a wrong recomputed hash yields no result');
  await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace:{...trace,identities:{...trace.identities,binarySha256:H('9')}},sha256}),/identities differ/,'identity drift yields no result');
  await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace:{...trace,identities:undefined},sha256}),/identities differ/);
  await assert.rejects(buildSignalLessonResult({prediction:0,proof:{...proof,program:undefined},trace,sha256}),/ROM bytes/);
  await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace:{...trace,romValue:0},sha256}),/ROM byte/,'a changed ROM byte yields no result');
  const hex=await buildSignalLessonResult({prediction:0,proof,trace:{...trace,ramAddress:0x425},sha256});
  assert.equal(hex.ramAddress,0x425);assert.equal(hex.predictionHex,'Floor $00');
  assert.equal((await buildSignalLessonResult({prediction:0,proof,trace:{...trace,ramAddress:0x9999},sha256})).ramAddress,null,'an out-of-range address is not shown');
});

test('checkpoints are validated, copied and frozen, and before/after come from the same array',async()=>{
  const {proof,trace}=fakes(),sha256=async()=>identities.binarySha256;
  const result=await buildSignalLessonResult({prediction:0,proof,trace,sha256});
  assert.equal(result.checkpoints.length,5);assert.ok(Object.isFrozen(result.checkpoints));assert.ok(result.checkpoints.every(Object.isFrozen));
  assert.equal(result.before,result.checkpoints[0]);assert.equal(result.after,result.checkpoints[4]);
  assert.deepEqual(result.checkpoints.map(c=>c.step),[0,1,2,3,4]);
  assert.deepEqual(result.checkpoints.map(c=>c.frame),trace.checkpoints.map(c=>c.frame));
  assert.deepEqual(result.checkpoints.map(c=>c.value),[2,2,2,2,0]);
  assert.equal(result.firstChangeStep,4,'the first change comes from the fixture values');
  assert.equal(result.firstChangeFrame,92,'the frame comes from the same checkpoint');
  trace.checkpoints[4].observedValue=9;trace.checkpoints[4].expectedValue=9;trace.checkpoints[1].frame=1;
  assert.equal(result.checkpoints[4].value,0,'later edits to the trace do not alter the result');assert.notEqual(result.checkpoints[1].frame,1);
  const earlier=fakes().trace;earlier.checkpoints[2].observedValue=0;earlier.checkpoints[2].expectedValue=0;
  assert.equal((await buildSignalLessonResult({prediction:0,proof,trace:earlier,sha256})).firstChangeStep,2);
  const flat=fakes().trace;flat.checkpoints.forEach(c=>{c.observedValue=2;c.expectedValue=2;});
  const none=await buildSignalLessonResult({prediction:0,proof,trace:flat,sha256});
  assert.equal(none.firstChangeStep,null,'no change is never invented');assert.equal(none.firstChangeFrame,null);
});

test('malformed checkpoint order or typed values yield no result',async()=>{
  const {proof,trace}=fakes(),sha256=async()=>identities.binarySha256;
  const withPoint=(index,patch)=>({...trace,checkpoints:trace.checkpoints.map((c,i)=>i===index?{...c,...patch}:c)});
  const bad=[
    ['swapped order',{...trace,checkpoints:[trace.checkpoints[1],trace.checkpoints[0],...trace.checkpoints.slice(2)]},/order/],
    ['wrong direction',withPoint(2,{direction:'left'}),/order/],
    ['string observed value',withPoint(3,{observedValue:'2',expectedValue:'2'}),/measured value/],
    ['fractional observed value',withPoint(3,{observedValue:1.5,expectedValue:1.5}),/measured value/],
    ['missing observed value',withPoint(1,{observedValue:undefined}),/measured value/],
    ['observed differs from expected',withPoint(1,{observedValue:0}),/measured value/],
    ['missing frame',withPoint(2,{frame:undefined}),/malformed/],
    ['negative frame',withPoint(2,{frame:-1}),/malformed/],
    ['string frame',withPoint(2,{frame:'68'}),/malformed/],
    ['fractional remaining',withPoint(4,{remaining:2.5}),/malformed/],
    ['missing remaining',withPoint(4,{remaining:null}),/malformed/],
    ['missing point',{...trace,checkpoints:[...trace.checkpoints.slice(0,2),null,...trace.checkpoints.slice(3)]},/order/],
  ];
  for(const [name,broken,pattern] of bad)await assert.rejects(buildSignalLessonResult({prediction:0,proof,trace:broken,sha256}),pattern,name);
});

test('the checkpoint table appears only inside collapsed Details of a validated result',async()=>{
  const {proof,trace}=fakes(),sha256=async()=>identities.binarySha256;
  const make=tag=>{const n={tag,children:[],listeners:{},hidden:false,disabled:false,classList:{},append(...c){n.children.push(...c);},replaceChildren(){n.children=[];},addEventListener(t,f){n.listeners[t]=f;},setAttribute(){},focus(){},closest:()=>null};return n;};
  const nodes={};for(const id of SIGNAL_LESSON_IDS)nodes[id]=make('div');
  nodes.signalLessonDialog.open=false;
  const doc={getElementById:id=>nodes[id]||null,createElement:make,createTextNode:text=>({text})};
  const text=n=>(n.text??n.textContent??'')+' '+(n.children||[]).map(text).join(' ');
  const find=(n,pred)=>pred(n)?[n]:(n.children||[]).flatMap(c=>find(c,pred));
  const subscribers=[];let state={phase:'predicting',prediction:0,stage:null,result:null,error:null,notice:''};
  const lesson={get state(){return state;},subscribe(f){subscribers.push(f);f(state);},open(){},close(){},choose(){}};
  bindSignalLesson({document:doc,location:{search:''},lesson});
  const push=patch=>{state={...state,...patch};subscribers.forEach(f=>f(state));};
  for(const early of [{phase:'predicting'},{phase:'measuring',stage:'proof'},{phase:'measuring',stage:'trace'},{phase:'error',error:'x'}]){
    push(early);assert.equal(nodes.signalLessonResult.children.length,0,`no result content during ${early.phase}`);
    assert.doesNotMatch(text(nodes.signalLessonResult),/first change/);
  }
  push({phase:'done',stage:null,result:await buildSignalLessonResult({prediction:0,proof,trace,sha256})});
  const box=nodes.signalLessonResult;
  const details=find(box,n=>n.tag==='details');assert.equal(details.length,1);assert.ok(!details[0].open,'Details stay collapsed');
  const tables=find(details[0],n=>n.tag==='table'),table=tables.find(t=>/All five checkpoints/.test(text(t)));
  assert.ok(table,'the checkpoint table is inside Details');
  assert.equal(tables[0],table,'the checkpoint table is the first table in Details');
  assert.equal(details[0].children.findIndex(n=>n===table),1,'it directly follows the summary');
  assert.equal(find(box,n=>n.tag==='table').length,tables.length,'no table outside Details');
  const visible=box.children.filter(n=>n!==details[0]);
  const line=visible.find(n=>n.className==='signal-lesson-first-change');
  assert.ok(line,'the first change is stated in the visible result, outside Details');
  assert.equal(line.textContent,`First RAM change: move ${trace.checkpoints[4].step} (frame ${trace.checkpoints[4].frame})`);
  assert.equal(line.textContent,'First RAM change: move 4 (frame 92)');
  assert.ok(box.children.indexOf(line)<box.children.indexOf(details[0]));
  const rows=find(table,n=>n.tag==='tr').map(r=>r.children.map(c=>c.textContent));
  assert.deepEqual(rows[0],['Step','Frame','Tile','Left']);
  assert.deepEqual(rows.slice(1),[['0','60','Signal $02','3'],['1','68','Signal $02','3'],['2','76','Signal $02','3'],['3','84','Signal $02','3'],['4 (first change)','92','Floor $00','2']]);
  assert.equal(rows.flat().filter(c=>/first change/.test(c)).length,1,'the change is marked in text, once');
  // The visible before/after outcome and ROM line are unchanged.
  assert.match(text(box),/Before\s+Signal \$02/);assert.match(text(box),/After\s+Floor \$00/);assert.match(text(box),/Cartridge ROM: Signal \$02 unchanged/);
});

test('identity drift or a wrong hash leaves no observable result or verdict',async()=>{
  const {deps,trace}=fakes();
  const drift=createSignalLesson({...deps,runTrace:async()=>({...trace,identities:{...trace.identities,frameSha256:H('9')}})});
  const wrongHash=createSignalLesson({...deps,sha256:async()=>H('f')});
  const wrongRom=createSignalLesson({...deps,runTrace:async()=>({...trace,romValue:1})});
  for(const lesson of [drift,wrongHash,wrongRom]){
    const seen=[];lesson.subscribe(s=>seen.push(s));
    lesson.open();lesson.choose(0);assert.equal(await lesson.measure(),false);
    assert.equal(lesson.state.phase,'error');assert.equal(lesson.state.result,null);assert.ok(lesson.state.error);
    assert.ok(seen.every(s=>s.result===null),'no state ever carried a result');
  }
});

test('Cancel drops a late proof and never starts a trace',async()=>{
  const gate=deferred(),{deps,calls,proof}=fakes();
  const lesson=createSignalLesson({...deps,runProof:(input,{signal})=>{calls.proof++;calls.abortedProof.push(signal);return gate.promise;}});
  lesson.open();lesson.choose(0);const run=lesson.measure();
  assert.equal(lesson.state.phase,'measuring');assert.equal(lesson.cancel(),true);
  assert.equal(calls.abortedProof[0].aborted,true);assert.equal(lesson.state.phase,'predicting');assert.equal(lesson.state.prediction,0);
  gate.resolve(proof);assert.equal(await run,false);
  assert.equal(calls.trace,0);assert.equal(lesson.state.phase,'predicting');assert.equal(lesson.state.result,null);
  assert.match(lesson.state.notice,/cancelled/i);
});

test('Close and restart ignore late results from the earlier run',async()=>{
  const first=deferred(),second=deferred(),{deps,calls,proof,trace}=fakes();
  let count=0;
  const lesson=createSignalLesson({...deps,runProof:(input,{signal})=>{calls.proof++;calls.abortedProof.push(signal);return ++count===1?first.promise:second.promise;}});
  lesson.open();lesson.choose(2);const stale=lesson.measure();lesson.close();
  assert.equal(lesson.state.phase,'idle');assert.equal(calls.abortedProof[0].aborted,true);
  lesson.open();lesson.choose(0);const fresh=lesson.measure();
  first.resolve(proof);assert.equal(await stale,false);assert.equal(lesson.state.phase,'measuring');assert.equal(calls.trace,0);
  second.resolve(proof);assert.equal(await fresh,true);
  assert.equal(lesson.state.phase,'done');assert.equal(lesson.state.result.prediction,0);assert.equal(calls.trace,1);
  // A trace that finishes after cancel is ignored too.
  const lateTrace=deferred(),other=createSignalLesson({...deps,runTrace:()=>lateTrace.promise});
  other.open();other.choose(0);const pending=other.measure();await new Promise(r=>setTimeout(r,0));
  assert.equal(other.state.stage,'trace');other.cancel();lateTrace.resolve(trace);
  assert.equal(await pending,false);assert.equal(other.state.phase,'predicting');assert.equal(other.state.result,null);
});

test('failures are reported without inventing a result',async()=>{
  const {deps}=fakes();
  const rejected=createSignalLesson({...deps,runProof:async()=>{throw new Error('Local native proof worker could not load.');}});
  rejected.open();rejected.choose(0);assert.equal(await rejected.measure(),false);
  assert.equal(rejected.state.phase,'error');assert.match(rejected.state.error,/could not load/);assert.equal(rejected.state.result,null);
  const mismatch=createSignalLesson({...deps,validateProof:async raw=>({...raw,status:'mismatch'})});
  mismatch.open();mismatch.choose(0);await mismatch.measure();
  assert.equal(mismatch.state.phase,'error');assert.equal(mismatch.state.result,null);
  // Choices are locked while measuring, and no measurement starts without one.
  const gate=deferred(),busy=createSignalLesson({...deps,runProof:()=>gate.promise});
  busy.open();assert.equal(await busy.measure(),false);busy.choose(1);busy.measure();assert.equal(busy.choose(3),false);assert.equal(busy.state.prediction,1);busy.close();
});

test('room.html, room.js and the stylesheet carry the entry points and every bound id',async()=>{
  const read=name=>readFile(new URL('../src/'+name,import.meta.url),'utf8');
  const [html,js,css]=await Promise.all([read('room.html'),read('room.js'),read('clean-workbench.css')]);
  for(const id of SIGNAL_LESSON_IDS)assert.equal(html.split(`id="${id}"`).length,2,`${id} appears exactly once in room.html`);
  assert.match(html,/<button id="signalLessonCta"[^>]* hidden/);
  const controls=html.slice(html.indexOf('<dialog id="roomControlsDialog"'),html.indexOf('</dialog>',html.indexOf('<dialog id="roomControlsDialog"')));
  assert.match(controls,/id="signalLessonOpen"/);
  assert.match(html,/<dialog id="signalLessonDialog"[^>]*aria-labelledby="signalLessonTitle"/);
  assert.match(html,/A player moves right four times and picks up a signal\. What is left on that tile\?/);
  assert.match(html,/id="signalLessonLock"[^>]*>Check prediction</);assert.doesNotMatch(html.slice(html.indexOf('<dialog id="signalLessonDialog"'),html.indexOf('</dialog>',html.indexOf('<dialog id="signalLessonDialog"'))),/cell \d|RAM/);
  assert.match(js,/import \{bindSignalLesson\} from '\.\/signal-lesson\.mjs';/);assert.match(js,/bindSignalLesson\(\{document,location:window\.location\}\)/);
  assert.match(css,/\.signal-lesson-cta/);assert.match(css,/#signalLessonDialog/);
  assert.equal(bindSignalLesson({document:{getElementById:()=>null}}),null,'binding is skipped when the markup is absent');
});

test('mobile styles keep radios intrinsic, honour hidden, keep Close sticky and before/after together',async()=>{
  const css=await readFile(new URL('../src/clean-workbench.css',import.meta.url),'utf8');
  assert.match(css,/#signalLessonDialog \[hidden\]\{display:none!important\}/);
  assert.match(css,/#signalLessonDialog input\[type=radio\]\{width:auto;height:auto;min-width:0;[^}]*flex:none/);
  assert.match(css,/#signalLessonDialog \.signal-lesson-heading\{position:sticky;top:0;[^}]*background:#202c24/);
  assert.match(css,/max-width:480px\)\{\s*#signalLessonDialog \.signal-lesson-compare\{display:grid;grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/);
});

test('choice labels wrap text in a span and the fieldset is hidden once a result or error shows',()=>{
  const make=()=>{const n={children:[],listeners:{},hidden:false,disabled:false,classList:{},append(...c){n.children.push(...c);},replaceChildren(){n.children=[];},addEventListener(t,f){n.listeners[t]=f;},setAttribute(){},focus(){},closest:()=>null};return n;};
  const nodes={};for(const id of SIGNAL_LESSON_IDS)nodes[id]=make();
  nodes.signalLessonDialog.open=false;
  const doc={getElementById:id=>nodes[id]||null,createElement:()=>make(),createTextNode:text=>({text})};
  const subscribers=[];let state={phase:'predicting',prediction:null,stage:null,result:null,error:null,notice:''};
  const lesson={get state(){return state;},subscribe(f){subscribers.push(f);f(state);},open(){},close(){},choose(){}};
  bindSignalLesson({document:doc,location:{search:''},lesson});
  const label=nodes.signalLessonChoices.children[0];
  assert.equal(label.children[1].textContent,'Floor $00');
  assert.equal(nodes.signalLessonChoices.hidden,false);
  state={...state,phase:'error',error:'x'};subscribers.forEach(f=>f(state));
  assert.equal(nodes.signalLessonChoices.hidden,true);
  state={...state,phase:'predicting'};subscribers.forEach(f=>f(state));
  assert.equal(nodes.signalLessonChoices.hidden,false);
});
