'use strict';
// Actual room/Kiro controllers, DOM and transport doubles. Not live Kiro/browser acceptance.
const test = require('node:test');
const assert = require('node:assert/strict');
const {environment, respond, flush, edit} = require('./test_room_ui.cjs');
const reply = (e, data, ok = true) => e.requests.at(-1).resolve({ok, headers:{get:()=> 'application/json'}, json:async()=>data});
async function setup() {
  const e = environment(); respond(e.requests[0], 'original source'); await flush();
  e.e.kiroToken.value='t'.repeat(43); e.e.kiroPair.click(); reply(e,{state:'ready',freeCredits:40}); await flush();
  e.e.kiroMode.value='build'; e.e.kiroMode.fire('change');
  e.e.kiroInstruction.value='Make a program'; e.e.kiroInstruction.fire('input');
  e.e.kiroPrepare.click(); e.e.kiroShare.checked=true; e.e.kiroSend.click();
  return e;
}

test('malformed source proposal preserves verified ready state without applying or retrying', async()=>{
  const e=await setup(), count=e.requests.length;
  reply(e,{text:'not source JSON',status:{state:'ready',freeCredits:39}}); await flush();
  assert.equal(e.value('kiroWorkbench.availability().ready'),true);
  assert.equal(e.e.kiroReview.hidden,true); assert.equal(e.e.kiroResponse.textContent,'not source JSON');
  assert.equal(e.e.source.value,'original source'); assert.equal(e.requests.length,count);
  assert.equal(e.e.kiroSend.disabled,true); assert.equal(e.e.kiroShare.checked,false);
  assert.match(e.e.kiroStatus.textContent,/not one source-proposal JSON object/);
});

test('proposal errors cannot erase post-response accounting restriction',async()=>{
  const e=await setup(); reply(e,{text:'not source JSON',status:{state:'blocked'},notice:'Further chat blocked: account check failed.'}); await flush();
  assert.equal(e.value('kiroWorkbench.availability().ready'),false);
  assert.match(e.e.kiroStatus.textContent,/account check failed/);
});

test('invalid service JSON shapes fail with actionable message rather than property errors',async()=>{
  for(const ok of [true,false])for(const data of [null,[],true,42,'failure']){
    const e=await setup(); reply(e,data,ok); await flush();
    assert.match(e.e.kiroStatus.textContent,/Invalid private-service response/);
    assert.doesNotMatch(e.e.kiroStatus.textContent,/Cannot read|undefined|null.*properties/);
    assert.equal(e.value('kiroWorkbench.availability().ready'),false);
    assert.equal(e.e.source.value,'original source');
  }
});

test('build rejection after apply reports retained source and usable Undo',async()=>{
  const e=await setup(); reply(e,{text:JSON.stringify({format:'second-life-source-v1',machineId:e.value('controller.current'),source:'replacement source',summary:'test proposal'}),status:{state:'ready'}}); await flush();
  e.value('stopSession = async()=>false'); e.e.kiroApprove.checked=true; e.e.kiroApplyRun.click(); await flush();
  assert.equal(e.e.source.value,'replacement source'); assert.equal(e.e.kiroUndo.disabled,false);
  assert.match(e.e.kiroStatus.textContent,/Source was applied/); assert.match(e.e.kiroStatus.textContent,/Build cancelled/); assert.match(e.e.kiroStatus.textContent,/Undo/);
  e.e.kiroUndo.click(); assert.equal(e.e.source.value,'original source');
});

 test('invalid JSON service response is reported without leaking a parser exception',async()=>{
  const e=await setup(); e.requests.at(-1).resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>{throw new SyntaxError('private parser detail');}}); await flush();
  assert.match(e.e.kiroStatus.textContent,/Invalid private-service response/); assert.doesNotMatch(e.e.kiroStatus.textContent,/private parser detail/);
  assert.equal(e.value('kiroWorkbench.availability().ready'),false);
});

test('build rejection cannot suggest Undo will overwrite edits made after apply',async()=>{
  const e=await setup(); reply(e,{text:JSON.stringify({format:'second-life-source-v1',machineId:e.value('controller.current'),source:'replacement source',summary:'test proposal'}),status:{state:'ready'}}); await flush();
  e.value('stopSession = ()=>new Promise(resolve=>{globalThis.finishStop=resolve;})');
  e.e.kiroApprove.checked=true; e.e.kiroApplyRun.click(); await flush(); edit(e,'newer work');
  e.value('finishStop(false)'); await flush();
  assert.equal(e.e.source.value,'newer work'); assert.equal(e.e.kiroUndo.disabled,true);
  assert.match(e.e.kiroStatus.textContent,/Newer edits were kept/);
  e.e.kiroUndo.click(); assert.equal(e.e.source.value,'newer work');
});
