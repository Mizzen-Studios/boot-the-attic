'use strict';
// DOM doubles only. No service, native CLI, login or model request is performed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {environment, respond, flush} = require('./test_room_ui.cjs');

for (const pageURL of ['https://second-life.vercel.app/room.html', 'http://localhost:8779/room.html', 'https://127.0.0.1:8779/room.html', 'http://127.0.0.1.evil.example/room.html', 'file:///room.html']) {
  test(`workbench blocks token entry and API traffic outside exact service origin: ${pageURL}`, async () => {
    const e = environment({pageURL}); respond(e.requests[0], 'fixture source'); await flush();
    e.e.kiroToggle.click();
    assert.match(e.e.kiroServiceMode.textContent, /Manual handoff, not in-browser sign-in or chat/);
    assert.equal(e.e.kiroToken.disabled, true); assert.equal(e.e.kiroPair.disabled, true);
    e.e.kiroToken.value = 't'.repeat(43);
    for (const id of ['kiroPair', 'kiroLogin', 'kiroConnect', 'kiroRefresh', 'kiroDisconnect', 'kiroForget']) e.e[id].fire('click');
    await flush();
    e.e.kiroInstruction.value = 'Explain a loop'; e.e.kiroPrepare.click();
    assert.match(e.e.kiroPreview.value, /Explain a loop/);
    e.e.kiroShare.checked = true; e.e.kiroSend.fire('click'); await flush();
    assert.equal(e.e.kiroToken.value, '');
    assert.equal(e.requests.filter(request => String(request.url).startsWith('/api/kiro/')).length, 0);
    assert.equal(e.storage.size, 0); assert.equal(e.builds.length, 0);
  });
}

test('loopback mode starts unverified without probing and updates only after paired status', async () => {
  const e = environment({pageURL:'http://127.0.0.1:9988/room.html'}); respond(e.requests[0], 'fixture source'); await flush();
  assert.match(e.e.kiroServiceMode.textContent, /not yet verified/);
  assert.equal(e.e.kiroPair.disabled, false);
  assert.equal(e.requests.filter(request => String(request.url).startsWith('/api/kiro/')).length, 0);
  e.e.kiroToken.value = 't'.repeat(43); e.e.kiroPair.click();
  assert.equal(e.requests.at(-1).options.redirect,'error');assert.equal(e.requests.at(-1).options.mode,'same-origin');
  e.requests.at(-1).resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({state:'disconnected'})}); await flush();
  assert.match(e.e.kiroServiceMode.textContent, /Private service paired/);
  assert.match(e.e.kiroServiceMode.textContent, /not ready/);
});

test('standalone account page never sends a token from hosted or unknown origins', async () => {
  const source = fs.readFileSync(path.join(__dirname,'../src/kiro-transport.mjs'),'utf8').replace(/^export /gm,'')+'\n'+fs.readFileSync(path.join(__dirname,'../src/kiro.js'),'utf8').replace(/^import .*;\n/gm,'');
  for (const url of ['https://second-life.vercel.app/kiro.html', 'http://localhost:8779/kiro.html', null]) {
    const elements = new Map(), requests = [];
    const el = id => {
      if (!elements.has(id)) elements.set(id, {value:'',events:{},addEventListener(name, fn){this.events[name]=fn;}});
      return elements.get(id);
    };
    const document = {location:url ? new URL(url) : undefined,getElementById:el};
    vm.runInNewContext(source, {document,fetch:(...args)=>{requests.push(args);throw Error('Unexpected API request');},setTimeout(){},clearTimeout(){}});
    assert.equal(el('pairToken').disabled, true); assert.equal(el('pairSubmit').disabled, true);
    el('pairToken').value = 't'.repeat(43);
    await el('pairForm').events.submit({preventDefault(){}});
    assert.match(el('serviceMode').textContent, /Static preview/);
    assert.equal(el('pairToken').value, ''); assert.equal(requests.length, 0);
  }
});

test('canonical preview pairs explicitly and calls only loopback; manual route remains available before connection', async () => {
  const e = environment({pageURL:'https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html'});
  respond(e.requests[0], 'fixture source'); await flush();
  e.e.kiroToggle.click();
  assert.equal(e.e.kiroPair.disabled, false);
  assert.equal(e.e.kiroPrepare.hidden, true);
  assert.equal(e.requests.filter(request => String(request.url).includes('/api/kiro/')).length, 0);
  e.e.kiroToken.value = 't'.repeat(43);
  e.e.kiroPair.click(); await flush();
  const request = e.requests.find(r => String(r.url).includes('/api/kiro/'));
  assert.equal(String(request.url), 'http://127.0.0.1:8779/api/kiro/status');
  assert.equal(request.options?.mode ?? request.opts?.mode ?? request.init?.mode, 'cors');
  assert.equal(e.e.kiroToken.value, '');
  assert.equal(e.storage.size, 0);
});
