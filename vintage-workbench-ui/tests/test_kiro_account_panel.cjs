'use strict';
// Runs the real room and Kiro panel with DOM/HTTP doubles. No native CLI,
// account login, device authorization, model request or browser acceptance.
const test = require('node:test');
const assert = require('node:assert/strict');
const {environment,respond,flush} = require('./test_room_ui.cjs');
const state = (login='not_started',status='disconnected') => ({state:status,login:{state:login}});
const device = () => ({...state('awaiting_browser'),login:{state:'awaiting_browser',url:'https://view.awsapps.com/start/#/device?user_code=ABCD-2345',code:'ABCD-2345'}});
const response = (request,data,ok=true) => request.resolve({ok,status:ok?200:502,headers:{get:()=> 'application/json'},json:async()=>data});
const reply = (e,data,ok=true) => response(e.requests.at(-1),data,ok);
async function setup(pair=true) {
  const e=environment();respond(e.requests[0],'private fixture source');await flush();e.e.kiroToggle.click();
  if(pair){e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();reply(e,state());await flush();}
  return e;
}
function poll(e) {
  const pending=[...e.timers].filter(([,timer])=>timer.ms===1500);
  assert.equal(pending.length,1,'exactly one sign-in status timer');
  const [id,timer]=pending[0];e.timers.delete(id);timer.fn();return e.requests.at(-1);
}
const polls = e => [...e.timers.values()].filter(timer=>timer.ms===1500).length;

test('opening the modern-PC account controls does not launch sign-in or use storage',async()=>{
  const e=await setup(false),count=e.requests.length;
  assert.equal(e.e.kiroLogin.disabled,true);assert.equal(e.e.kiroConnect.disabled,true);
  e.e.kiroLogin.click();e.e.kiroRefresh.click();e.e.kiroConnect.click();await flush();
  assert.equal(e.requests.length,count);assert.equal(e.storage.size,0);assert.equal(polls(e),0);
  e.e.kiroToken.value='not an account password';e.e.kiroPair.click();assert.equal(e.requests.length,count);
});

test('explicit sign-in stays in the modern PC, polls only status and never auto-connects',async()=>{
  const e=await setup();assert.equal(e.e.kiroLogin.disabled,false);assert.equal(e.e.kiroToken.disabled,true);
  assert.equal(e.e.kiroToken.value,'');const before=e.requests.length;
  e.e.kiroLogin.click();assert.equal(e.requests.at(-1).url,'/api/kiro/login');
  assert.equal(e.requests.at(-1).options.method,'POST');assert.equal(e.requests.at(-1).options.body,'{}');
  e.e.kiroLogin.click();assert.equal(e.requests.length,before+1,'duplicate click is ignored');
  reply(e,state('starting'));await flush();assert.equal(e.e.kiroLogin.disabled,true);assert.equal(e.e.kiroConnect.disabled,true);
  const read=poll(e);assert.equal(read.url,'/api/kiro/status');assert.equal(read.options.method,'GET');
  response(read,device());await flush();
  assert.equal(e.e.kiroDevice.hidden,false);assert.equal(e.e.kiroDeviceCode.textContent,'ABCD-2345');
  assert.equal(e.e.kiroDeviceLink.href,device().login.url);assert.equal(e.e.kiroSend.disabled,true);
  const completed=poll(e);response(completed,state('completed_not_verified'));await flush();
  assert.equal(e.e.kiroDevice.hidden,true);assert.equal(e.e.kiroDeviceLink.href,undefined);
  assert.equal(polls(e),0);assert.equal(e.e.kiroLogin.disabled,true);assert.equal(e.e.kiroConnect.disabled,false);
  assert.match(e.e.kiroStatus.textContent,/Connect saved login/);
  assert.equal(e.requests.filter(r=>r.url==='/api/kiro/connect').length,0);
  assert.equal(e.requests.filter(r=>r.url==='/api/kiro/prompt').length,0);
  e.e.kiroConnect.click();reply(e,{...state('account_verified_by_free_usage','ready'),freeCredits:49});await flush();
  assert.equal(e.value('kiroWorkbench.availability().ready'),true);assert.equal(e.storage.size,0);
  assert.equal(e.e.source.value,'private fixture source');assert.equal(e.builds.length,0);
});

test('disconnect hides device details immediately and rejects an in-flight status response',async()=>{
  const e=await setup();e.e.kiroLogin.click();reply(e,device());await flush();const stale=poll(e);
  e.e.kiroDisconnect.click();assert.equal(e.e.kiroDevice.hidden,true);assert.equal(e.e.kiroDeviceLink.href,undefined);
  reply(e,state('not_checked_saved_login_preserved'));await flush();response(stale,device());await flush();
  assert.equal(e.e.kiroDevice.hidden,true);assert.equal(polls(e),0);assert.equal(e.e.kiroLogin.disabled,false);
  assert.match(e.e.kiroStatus.textContent,/Disconnected/);assert.equal(e.value('kiroWorkbench.availability().ready'),false);
});

test('unpair during starting sign-in forgets the token and ignores a late login response',async()=>{
  const e=await setup();e.e.kiroLogin.click();const stale=e.requests.at(-1);e.e.kiroForget.click();
  reply(e,state());await flush();response(stale,device());await flush();
  assert.equal(e.e.kiroDevice.hidden,true);assert.equal(e.e.kiroDeviceLink.href,undefined);
  assert.equal(e.e.kiroPair.disabled,false);assert.equal(e.e.kiroLogin.disabled,true);assert.equal(e.e.kiroRefresh.disabled,true);
  assert.equal(polls(e),0);assert.equal(e.storage.size,0);assert.match(e.e.kiroStatus.textContent,/Unpaired/);
});

test('closing and reopening the panel preserves pending sign-in without repeating it',async()=>{
  const e=await setup();e.e.kiroLogin.click();reply(e,device());await flush();const count=e.requests.length;
  e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,true);assert.equal(polls(e),1);
  e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,false);assert.equal(e.e.kiroDevice.hidden,false);
  assert.equal(e.requests.length,count);assert.equal(polls(e),1);assert.equal(e.e.kiroLogin.disabled,true);
});

for (const [label,url,code] of [
  ['foreign origin','https://evil.example/start/#/device','ABCD-2345'],
  ['deceptive host','https://view.awsapps.com.evil.example/start/#/device','ABCD-2345'],
  ['unexpected query','https://view.awsapps.com/start/#/device?user_code=ABCD-2345&redirect=https://evil.example','ABCD-2345'],
  ['HTML code','https://view.awsapps.com/start/#/device','<img src=x>'],
  ['mismatched code','https://view.awsapps.com/start/#/device?user_code=ABCD-2345','WXYZ-6789'],
]) test(`rejects ${label} without exposing an account link or retrying`,async()=>{
  const e=await setup();e.e.kiroLogin.click();reply(e,{...state('awaiting_browser'),login:{state:'awaiting_browser',url,code}});await flush();
  assert.equal(e.e.kiroDevice.hidden,true);assert.equal(e.e.kiroDeviceLink.href,undefined);assert.equal(e.e.kiroDeviceCode.textContent,'');
  assert.match(e.e.kiroStatus.textContent,/Unsupported sign-in address or mismatched device code/);
  assert.equal(polls(e),0);assert.equal(e.e.kiroLogin.disabled,true);assert.equal(e.e.kiroConnect.disabled,true);
});

test('status failure clears stale device data; explicit refresh can resume observation',async()=>{
  const e=await setup();e.e.kiroLogin.click();reply(e,device());await flush();poll(e).reject(Error('Network unavailable'));await flush();
  assert.equal(e.e.kiroDevice.hidden,true);assert.equal(e.e.kiroDeviceLink.href,undefined);assert.equal(polls(e),0);
  assert.equal(e.e.kiroLogin.disabled,true);assert.equal(e.e.kiroConnect.disabled,true);assert.match(e.e.kiroStatus.textContent,/nothing was retried/);
  const count=e.requests.length;e.e.kiroLogin.click();e.e.kiroConnect.click();assert.equal(e.requests.length,count);
  e.e.kiroRefresh.click();assert.equal(e.requests.at(-1).url,'/api/kiro/status');reply(e,state('completed_not_verified'));await flush();
  assert.equal(e.e.kiroConnect.disabled,false);assert.equal(e.e.kiroLogin.disabled,true);
});

test('terminal cleanup status blocks every action except disconnect and unpair',async()=>{
  const e=await setup();e.e.kiroLogin.click();reply(e,state('cleanup_unconfirmed','cleanup_unconfirmed'));await flush();
  assert.equal(e.e.kiroLogin.disabled,true);assert.equal(e.e.kiroConnect.disabled,true);assert.equal(e.e.kiroRefresh.disabled,true);
  assert.equal(e.e.kiroSend.disabled,true);assert.equal(polls(e),0);assert.match(e.e.kiroStatus.textContent,/Stop the private server/);
  const count=e.requests.length;e.e.kiroLogin.click();e.e.kiroConnect.click();e.e.kiroRefresh.click();assert.equal(e.requests.length,count);
});

test('static-preview pairing explains the real service requirement without a hosted login claim',async()=>{
  const e=await setup(false);e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();
  e.requests.at(-1).resolve({ok:false,headers:{get:()=> 'text/html'}});await flush();
  assert.match(e.e.kiroStatus.textContent,/no private Kiro service/);assert.match(e.e.kiroStatus.textContent,/serve_kiro\.py on your own Linux computer/);assert.match(e.e.kiroStatus.textContent,/companion setup/);assert.doesNotMatch(e.e.kiroStatus.textContent,/signed in|connected/i);assert.equal(e.e.kiroLogin.disabled,true);
  assert.equal(e.e.kiroPair.disabled,false);assert.equal(e.e.kiroDevice.hidden,true);assert.equal(polls(e),0);
});

for (const result of ['failed','expired']) test(`${result} login needs disconnect before a new attempt`,async()=>{
  const e=await setup();e.e.kiroLogin.click();reply(e,state(result));await flush();
  assert.equal(e.e.kiroLogin.disabled,true);assert.equal(polls(e),0);assert.match(e.e.kiroStatus.textContent,/Cancel \/ disconnect/);
  const count=e.requests.length;e.e.kiroLogin.click();assert.equal(e.requests.length,count);
  e.e.kiroDisconnect.click();reply(e,state());await flush();assert.equal(e.e.kiroLogin.disabled,false);
});
