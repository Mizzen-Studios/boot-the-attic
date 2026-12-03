'use strict';
// Real room/controller sources with DOM and HTTP doubles only. No Kiro service,
// login, model request, browser rendering or mobile acceptance is exercised.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {environment, respond, flush, edit} = require('./test_room_ui.cjs');
const reply = (e, data, ok = true) => e.requests.at(-1).resolve({ok, headers:{get:()=> 'application/json'}, json:async()=>data});
const prompts = e => e.requests.filter(r => r.url === '/api/kiro/prompt');
async function setup({connected = true, pageURL} = {}) {
  const e = environment({pageURL}); respond(e.requests[0], 'fixture source'); await flush();
  e.e.kiroToggle.click();
  if (connected) {
    e.e.kiroToken.value = 't'.repeat(43); e.e.kiroPair.click(); reply(e, {state:'ready',freeCredits:49}); await flush();
  }
  e.e.kiroMode.value = 'learn'; e.e.kiroMode.fire('change');
  e.e.kiroInstruction.value = 'Explain this loop'; e.e.kiroInstruction.fire('input');
  return e;
}

test('request review is visible in ordered markup with labelled consent and status guidance', () => {
  const html = fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');
  const panel = html.slice(html.indexOf('<section id="kiroPanel"'), html.indexOf('<section id="kiroReview"'));
  const full = html.slice(html.indexOf('<section id="kiroPanel"'), html.indexOf('<section id="ideCommands"'));
  // Chat order: conversation (with review and consent) first, then status, then the bottom composer.
  assert.ok(full.indexOf('id="kiroConversation"') < full.indexOf('id="kiroRequestReview"'));
  assert.ok(full.indexOf('id="kiroRequestReview"') < full.indexOf('id="kiroStatus"'));
  assert.ok(full.indexOf('id="kiroStatus"') < full.indexOf('aria-label="Ask Kiro"'));
  assert.ok(full.indexOf('aria-label="Ask Kiro"') < full.indexOf('id="kiroInstruction"'));
  assert.ok(panel.indexOf('id="kiroPreview"') < panel.indexOf('id="kiroShare"'));
  assert.match(panel, /id="kiroRequestReview" hidden/);
  assert.match(panel, /<section class="kiro-request-review" aria-labelledby="kiroPreviewHeading">/);
  for (const disclosure of panel.matchAll(/<details[^>]*>[^]*?<\/details>/g)) assert.doesNotMatch(disclosure[0], /kiroPreview/);
  assert.match(panel, /id="kiroShare"[^>]*disabled[^>]*aria-describedby="kiroSendHelp"/);
  assert.match(panel, /id="kiroSend"[^>]*aria-describedby="kiroSendHelp"/);
  assert.match(panel, /id="kiroSendHelp" role="status" aria-live="polite"/);
});

test('preparing is local and Send stays disabled until the per-request checkbox changes', async () => {
  const e = await setup(); const before = e.requests.length;
  assert.equal(e.e.kiroShare.disabled,true);
  e.e.kiroPrepare.click();
  assert.equal(e.requests.length,before); assert.equal(e.e.kiroShare.disabled,false);
  assert.match(e.e.kiroPreview.value,/Explain this loop/); assert.equal(e.e.kiroSend.disabled,true);
  assert.match(e.e.kiroSendHelp.textContent,/sharing approval/);
  e.e.kiroSend.fire('click'); await flush();
  assert.equal(prompts(e).length,0); assert.match(e.e.kiroStatus.textContent,/sharing approval/);
  e.e.kiroShare.checked=true; e.e.kiroShare.fire('change'); assert.equal(e.e.kiroSend.disabled,false);
  e.e.kiroShare.checked=false; e.e.kiroShare.fire('change'); assert.equal(e.e.kiroSend.disabled,true);
});

test('approved click sends exact prepared bytes once; consuming consent disables repeated clicks', async () => {
  const e = await setup(); e.e.kiroPrepare.click(); const exact=e.e.kiroPreview.value;
  e.e.kiroShare.checked=true; e.e.kiroShare.fire('change'); e.e.kiroSend.click(); e.e.kiroSend.fire('click');
  assert.equal(prompts(e).length,1); assert.equal(e.e.kiroShare.checked,false); assert.equal(e.e.kiroShare.disabled,true);
  assert.equal(e.e.kiroSend.disabled,true); assert.deepEqual(JSON.parse(prompts(e)[0].options.body).text,exact);
  assert.equal(JSON.parse(prompts(e)[0].options.body).consent,true);
  reply(e,{text:'Feedback',status:{state:'ready',freeCredits:48}}); await flush();
  assert.equal(e.e.kiroSend.disabled,true); assert.equal(e.e.kiroShare.disabled,true);
  e.e.kiroSend.fire('click'); assert.equal(prompts(e).length,1); assert.equal(e.storage.size,0); assert.equal(e.builds.length,0);
});

test('source changes and request-option edits revoke preparation and consent', async () => {
  const e = await setup();
  for (const change of [() => edit(e,'changed source'), () => e.e.kiroIncludeSource.fire('change'), () => e.e.kiroInstruction.fire('input'), () => e.e.kiroMode.fire('change')]) {
    e.e.kiroPrepare.click(); e.e.kiroShare.checked=true; e.e.kiroShare.fire('change');
    change(); assert.equal(e.e.kiroSend.disabled,true); assert.equal(e.e.kiroShare.checked,false);
    assert.equal(e.e.kiroShare.disabled,true); e.e.kiroSend.fire('click');
  }
  assert.equal(prompts(e).length,0);
});

test('invalid preparation clears previous preview and never allows approval', async () => {
  const e = await setup(); e.e.kiroPrepare.click();
  e.e.kiroInstruction.value=''; e.e.kiroInstruction.fire('input'); e.e.kiroPrepare.click();
  assert.equal(e.e.kiroPreview.value,''); assert.equal(e.e.kiroShare.disabled,true); assert.equal(e.e.kiroSend.disabled,true);
  assert.equal(prompts(e).length,0);
});

test('Learn feedback opens its disclosure without stealing focus or changing source', async () => {
  const e = await setup(); e.e.kiroPrepare.click(); e.e.kiroShare.checked=true; e.e.kiroShare.fire('change'); e.e.kiroSend.click();
  e.e.kiroToggle.click(); e.e.source.focus(); const source=e.e.source.value;
  reply(e,{text:'<script>not executed</script>\nRead the loop.',status:{state:'ready',freeCredits:48}}); await flush();
  assert.equal(e.e.kiroReply.open,true); assert.equal(e.e.kiroPanel.hidden,true);
  assert.equal(e.document.activeElement,e.e.source); assert.equal(e.e.source.value,source);
  assert.equal(e.e.kiroResponse.textContent,'<script>not executed</script>\nRead the loop.');
  e.e.kiroToggle.click(); assert.equal(e.e.kiroReply.open,true); assert.equal(e.builds.length,0);
});

test('cancelled late feedback cannot disclose a reply, restore readiness or steal focus', async () => {
  const e = await setup(); e.e.kiroPrepare.click(); e.e.kiroShare.checked=true; e.e.kiroShare.fire('change'); e.e.kiroSend.click();
  const pending=prompts(e)[0]; e.e.kiroForget.click(); reply(e,{state:'disconnected'}); await flush(); e.e.source.focus();
  pending.resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({text:'late',status:{state:'ready'}})}); await flush();
  assert.equal(e.e.kiroReply.open,false); assert.equal(e.e.kiroResponse.textContent,'');
  assert.equal(e.document.activeElement,e.e.source); assert.equal(e.e.kiroSend.disabled,true);
});

test('static preview gives a visible reason and cannot send even after local preparation and consent', async () => {
  const e = await setup({connected:false,pageURL:'https://preview.example/room.html'}); const before=e.requests.length;
  e.e.kiroPrepare.click(); e.e.kiroShare.checked=true; e.e.kiroShare.fire('change');
  assert.equal(e.e.kiroSend.disabled,true); assert.match(e.e.kiroSendHelp.textContent,/Approve and copy to your own Kiro/); assert.equal(e.e.kiroSend.hidden,true);
  e.e.kiroSend.fire('click'); await flush(); assert.equal(e.requests.length,before);
  assert.match(e.e.kiroStatus.textContent,/Approve and copy to your own Kiro/); assert.equal(e.storage.size,0);
});

test('contextual drafts preserve cancellation and require explicit preview and sharing', async () => {
  const e = await setup(); e.e.kiroIncludeSource.checked=true; e.e.kiroIncludeDiagnostics.checked=true;
  const before=e.requests.length;
  assert.equal(e.value("kiroWorkbench.prepareContextRequest({mode:'learn',instruction:'Measured fixture context'},()=>false)"),false);
  assert.equal(e.e.kiroInstruction.value,'Explain this loop');
  assert.equal(e.value("kiroWorkbench.prepareContextRequest({mode:'learn',instruction:'Measured fixture context'},()=>true)"),true);
  assert.equal(e.e.kiroIncludeSource.checked,false); assert.equal(e.e.kiroIncludeDiagnostics.checked,false);
  assert.equal(e.e.kiroPreview.value,''); assert.equal(e.e.kiroShare.checked,false); assert.equal(e.e.kiroSend.disabled,true);
  e.e.kiroPrepare.click(); assert.match(e.e.kiroPreview.value,/Measured fixture context/); assert.equal(e.requests.length,before);
});

for (const stage of ['prepare','send','changed']) test(`stale contextual evidence is rejected at ${stage} without a request`, async () => {
  const e = await setup();
  e.value("globalThis.contextFresh=true;kiroWorkbench.prepareContextRequest({mode:'build',instruction:'Repair measured failure',isCurrent:()=>globalThis.contextFresh},()=>true)");
  if(stage!=='prepare'){e.e.kiroPrepare.click();e.e.kiroShare.checked=true;e.e.kiroShare.fire('change');}
  e.value('globalThis.contextFresh=false');
  if(stage==='prepare')e.e.kiroPrepare.click(); else if(stage==='send')e.e.kiroSend.fire('click'); else e.value('kiroWorkbench.changed()');
  assert.equal(prompts(e).length,0); assert.equal(e.e.kiroPreview.value,''); assert.equal(e.e.kiroShare.checked,false);
  assert.equal(e.e.kiroSend.disabled,true); assert.match(e.e.kiroStatus.textContent,/captured context changed/);
});

for (const stage of ['reply','apply']) test(`captured context becoming stale at ${stage} cannot replace source even without an editor revision`, async () => {
  const e = await setup(); const original=e.e.source.value;
  e.value("globalThis.contextFresh=true;kiroWorkbench.prepareContextRequest({mode:'build',instruction:'Repair measured failure',isCurrent:()=>globalThis.contextFresh},()=>true)");
  e.e.kiroPrepare.click(); e.e.kiroShare.checked=true; e.e.kiroShare.fire('change'); e.e.kiroSend.click();
  if(stage==='reply')e.value('globalThis.contextFresh=false');
  reply(e,{text:JSON.stringify({format:'second-life-source-v1',machineId:'gameboy',summary:'Fixture',source:'replacement'}),status:{state:'ready',freeCredits:48}}); await flush();
  if(stage==='apply')e.value('globalThis.contextFresh=false');
  e.e.kiroApprove.checked=true; e.e.kiroApply.fire('click'); await flush();
  assert.equal(e.e.source.value,original); assert.equal(e.builds.length,0);
  assert.match(e.e.kiroStatus.textContent,/captured context changed/);
  assert.equal(e.e.kiroApply.disabled,true); assert.equal(e.e.kiroReply.open,true);
});

test('context check errors fail closed during initial contextual drafting', async () => {
  const e = await setup();
  assert.equal(e.value("kiroWorkbench.prepareContextRequest({instruction:'Question',isCurrent:()=>{throw Error('unavailable')}},()=>true)"),false);
  assert.equal(prompts(e).length,0); assert.match(e.e.kiroStatus.textContent,/captured context changed/);
});

test('mobile source styles keep consent touch target and text-readable fields without horizontal text overflow', () => {
  const css=fs.readFileSync(path.join(__dirname,'../src/kiro-workbench.css'),'utf8');
  assert.match(css, /\.kiro-consent\{[^}]*min-height:44px/);
  assert.match(css, /@media\(max-width:620px\)\{[^]*#kiroPanel textarea[^}]*font-size:16px/);
  assert.match(css, /#kiroFileContext,#kiroReplacementTarget\{overflow-wrap:anywhere/);
});

test('IDE composer context is opt-in; Ctrl+Enter reveals exact bytes but never sends', async()=>{
  const e=await setup(); const before=e.requests.length;
  assert.equal(e.e.kiroRequestReview.hidden,true);
  assert.match(e.e.kiroContextSummary.textContent,/No context/);
  e.e.kiroContextOptions.hidden=true;
  e.e.kiroContextToggle.click();
  assert.equal(e.e.kiroContextOptions.hidden,false);
  assert.equal(e.e.kiroContextToggle.getAttribute('aria-expanded'),'true');
  e.e.kiroIncludeSource.checked=true; e.e.kiroIncludeSource.fire('change');
  assert.doesNotMatch(e.e.kiroContextSummary.textContent,/No context/);
  e.e.kiroInstruction.fire('keydown',{key:'Enter',ctrlKey:true,isComposing:true});
  assert.equal(e.e.kiroRequestReview.hidden,true);
  const event=e.e.kiroInstruction.fire('keydown',{key:'Enter',ctrlKey:true});
  assert.equal(event.prevented,true);
  assert.equal(e.e.kiroRequestReview.hidden,false);
  assert.equal(e.document.activeElement,e.e.kiroPreview);
  assert.match(e.e.kiroPreview.value,/fixture source/);
  assert.equal(e.e.kiroSend.disabled,true);
  assert.equal(e.requests.length,before);
});

test('Stop is only offered during a real request and cancels through the existing endpoint',async()=>{
  const e=await setup();
  assert.equal(e.e.kiroStop.hidden,true);
  e.e.kiroPrepare.click();
  e.e.kiroShare.checked=true;e.e.kiroShare.fire('change');
  e.e.kiroSend.click();
  assert.equal(e.e.kiroStop.hidden,false);
  const request=e.requests.at(-1);
  e.e.kiroStop.click();
  assert.equal(e.requests.at(-1).url,'/api/kiro/disconnect');
  assert.equal(e.e.kiroStop.hidden,true);
  reply(e,{state:'disconnected'});await flush();
  request.resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({text:'Late response',status:{state:'ready'}})});
  await flush();assert.equal(e.e.kiroResponse.textContent,'');
});
