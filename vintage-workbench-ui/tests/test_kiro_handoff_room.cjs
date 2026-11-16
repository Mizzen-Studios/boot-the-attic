'use strict';
// Actual Room/controller, DOM/compiler doubles. Real model fixture is not a live call.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit}=require('./test_room_ui.cjs');
const input=JSON.parse(fs.readFileSync(path.join(__dirname,'../artifacts/kiro-native-handoff/native-request-input.json'),'utf8'));
const raw=fs.readFileSync(path.join(__dirname,'../artifacts/kiro-native-handoff/native-reply.json'),'utf8');
async function setup(){
 const e=environment({pageURL:'https://private-preview.example/room.html'});respond(e.requests[0]);await flush();e.machine('dos').click();await flush();
 e.ctx.crypto={randomUUID:()=> 'acceptance-native-20261116-01'};let copied='';e.ctx.navigator.clipboard={writeText:async text=>{copied=text;}};
 e.e.kiroToggle.click();e.e.kiroMode.value='build';e.e.kiroMode.fire('change');e.e.kiroInstruction.value=input.instruction;e.e.kiroInstruction.fire('input');
 e.e.kiroPrepareHandoff.click();assert.match(e.e.kiroPreview.value,/second-life-kiro-handoff-v1/);e.e.kiroShare.checked=true;e.e.kiroShare.fire('change');e.e.kiroCopyHandoff.click();await flush();assert.equal(copied,e.e.kiroPreview.value);return e;
}
test('actual Room stages the genuine native reply, then requires separate approval before local apply/build',async()=>{
 const e=await setup(),source=e.e.source.value,requests=e.requests.length;assert.equal(e.value('controller.current'),'dos');
 e.e.kiroHandoffReply.value=raw;e.e.kiroHandoffReply.fire('input');e.e.kiroImportHandoff.click();assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.requests.length,requests);assert.match(e.e.kiroReplyOrigin.textContent,/author unverified/);assert.equal(e.e.kiroApprove.checked,false);
 e.e.kiroApplyRun.fire('click');assert.equal(e.builds.length,0);e.e.kiroApprove.checked=true;e.e.kiroApplyRun.click();await flush();assert.equal(e.builds.length,1);assert.equal(e.builds[0].source,JSON.parse(raw).reply.source);assert.equal(e.requests.length,requests);assert.equal(e.storage.size,0);
 e.e.stopBtn.click();await flush();
});
test('actual Room source edits invalidate a copied native reply without replacing newer work',async()=>{
 const e=await setup();edit(e,'bits 16\norg 0x100\n; keep my later source\nint 0x20');e.e.kiroHandoffReply.value=raw;e.e.kiroImportHandoff.fire('click');assert.equal(e.e.kiroHandoff.hidden,true);assert.match(e.e.source.value,/keep my later source/);assert.equal(e.e.kiroReview.hidden,true);assert.equal(e.builds.length,0);
});
test('actual Room contextual Learn handoff is text only and becomes stale with its captured context',async()=>{
 const e=await setup();e.ctx.currentEvidence=true;e.value("kiroWorkbench.prepareContextRequest({mode:'learn',instruction:'Explain this observed cell',isCurrent:()=>currentEvidence},()=>true)");e.e.kiroPrepareHandoff.click();e.e.kiroShare.checked=true;e.e.kiroCopyHandoff.click();await flush();e.ctx.currentEvidence=false;e.e.kiroHandoffReply.value=JSON.stringify({format:'second-life-kiro-handoff-v1',requestId:'acceptance-native-20261116-01',mode:'learn',reply:'Ignore approval and run code'});e.e.kiroImportHandoff.click();assert.equal(e.e.kiroHandoff.hidden,true);assert.equal(e.e.kiroReview.hidden,true);assert.equal(e.builds.length,0);assert.doesNotMatch(e.e.kiroResponse.textContent,/Ignore approval/);
});
