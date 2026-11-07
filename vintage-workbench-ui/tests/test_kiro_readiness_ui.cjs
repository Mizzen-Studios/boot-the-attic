'use strict';
// Actual room/controller integration with DOM + network doubles, not live Kiro.
const test=require('node:test'),assert=require('node:assert/strict');
const {environment,respond,flush}=require('./test_room_ui.cjs');
const reply=(e,data,ok=true)=>e.requests.at(-1).resolve({ok,status:ok?200:502,headers:{get:()=> 'application/json'},json:async()=>data});
test('Kiro workbench shows safe connection guidance without retrying or changing source',async()=>{
 const e=environment();respond(e.requests[0],'fixture source');await flush();
 const source=e.e.source.value;e.e.kiroToggle.click();e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();
 reply(e,{state:'disconnected',lastFailure:{message:'Kiro usage support was not advertised. Check the official CLI.'}});await flush();
 assert.match(e.e.kiroStatus.textContent,/Check the official CLI/);assert.equal(e.e.kiroSend.disabled,true);
 e.e.kiroConnect.click();const count=e.requests.length;
 reply(e,{error:'kiro_authentication_required',message:'Disconnect, then use Sign in on the private setup page.'},false);await flush();
 assert.match(e.e.kiroStatus.textContent,/Sign in/);assert.equal(e.e.kiroSend.disabled,true);
 assert.equal(e.requests.length,count);assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);
});
test('Kiro cleanup failure stays terminal despite helpful message text',async()=>{
 const e=environment();respond(e.requests[0],'fixture source');await flush();
 e.e.kiroToggle.click();e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();reply(e,{state:'disconnected'});await flush();
 e.e.kiroConnect.click();reply(e,{error:'cleanup_unconfirmed_stop_server',message:'Do not relax cleanup.'},false);await flush();
 assert.match(e.e.kiroStatus.textContent,/Stop the private server/);
 assert.equal(e.e.kiroConnect.disabled,true);assert.equal(e.e.kiroPair.disabled,true);assert.equal(e.e.kiroSend.disabled,true);
 const count=e.requests.length;e.e.kiroConnect.click();await flush();assert.equal(e.requests.length,count);
});
