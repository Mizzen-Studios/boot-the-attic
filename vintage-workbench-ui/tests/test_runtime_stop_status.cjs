'use strict';
// Real room/controller code with deterministic DOM/runtime doubles. These checks
// cover status transitions, not browser rendering or native emulator acceptance.
const test = require('node:test');
const assert = require('node:assert/strict');
const {ready, respond, flush, start, edit, until} = require('./test_room_ui.cjs');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};
const stopped = /^Emulation stopped\./;

test('Pause and Resume report the actual state and never restore keyboard capture', async () => {
  const e=await ready(false),a=await start(e);e.e.focusBtn.click();
  e.document.fire('keydown',{code:'ArrowLeft'});e.e.pauseBtn.click();
  assert.equal(a.status.state,'paused');assert.match(e.e.status.textContent,/^Emulation paused\./);
  assert.doesNotMatch(e.e.status.textContent,/emulation is running/);
  assert.equal(e.value('keyboard'),false);assert.equal(e.e.pauseBtn.textContent,'Resume');
  assert.deepEqual(a.keys.at(-1),['ArrowLeft',false]);
  edit(e,'new unsaved source');e.e.pauseBtn.click();
  assert.equal(a.status.state,'running');assert.match(e.e.status.textContent,/emulation is running/);
  assert.match(e.e.status.textContent,/older source captured at build time/);
  assert.equal(e.value('keyboard'),false);assert.equal(e.e.pauseBtn.textContent,'Pause');
});

test('a hidden tab reports its pause without replacing idle or error guidance', async () => {
  const e=await ready(false);const before=e.e.status.textContent;
  e.document.hidden=true;e.document.fire('visibilitychange');assert.equal(e.e.status.textContent,before);
  e.document.hidden=false;const a=await start(e);
  e.document.hidden=true;e.document.fire('visibilitychange');
  assert.equal(a.status.state,'paused');assert.match(e.e.status.textContent,/paused while this tab is hidden/);
  a.status.state='error';a.status.error='Runtime stopped responding';a.emitStatus();
  e.document.fire('visibilitychange');assert.equal(e.e.status.textContent,'Runtime stopped responding');
});

for (const paused of [false, true]) test(`Stop replaces running guidance after ${paused ? 'paused' : 'running'} emulation`, async () => {
  const e = await ready(false), a = await start(e);
  const source = e.e.source.value, build = e.value('lastBuild');
  assert.match(e.e.status.textContent, /Real browser emulation is running/);
  if (paused) e.e.pauseBtn.click();
  e.e.stopBtn.click(); await flush();
  assert.equal(a.status.state, 'idle'); assert.equal(a.stops, 1);
  assert.equal(e.value('adapter'), null); assert.match(e.e.status.textContent, stopped);
  assert.doesNotMatch(e.e.status.textContent, /emulation is running/);
  assert.equal(e.e.stopBtn.disabled, true); assert.equal(e.e.startBtn.disabled, false);
  assert.equal(e.e.pauseBtn.disabled, true); assert.equal(e.e.focusBtn.disabled, true);
  assert.equal(e.e.source.value, source); assert.equal(e.value('lastBuild'), build);
  assert.equal(e.e.binaryBtn.disabled, false);
});

test('Stop distinguishes cancelled compilation and ignores its late result', async () => {
  const e = await ready(false);
  e.e.startBtn.click(); const pending = e.builds.at(-1);
  assert.match(e.e.status.textContent, /Building real native code/);
  e.e.stopBtn.click(); await flush();
  assert.equal(pending.options.signal.aborted, true);
  assert.match(e.e.status.textContent, /^Build & run cancelled\. No emulator is running\./);
  const status = e.e.status.textContent;
  pending.resolve({program:new Uint8Array([1, 2]), diagnostics:[]}); await flush();
  assert.equal(e.instances.length, 0); assert.equal(e.e.status.textContent, status);
});

test('Stop reports teardown in progress before reporting successful completion', async () => {
  const e = await ready(false), a = await start(e), pending = deferred();
  a.stop = async () => { a.stops++; await pending.promise; a.status.state = 'idle'; };
  e.e.stopBtn.click(); await flush();
  assert.equal(e.e.status.textContent, 'Stopping emulation…');
  assert.equal(e.e.stopBtn.disabled, true); assert.equal(e.e.startBtn.disabled, true);
  pending.resolve(); await flush();
  assert.match(e.e.status.textContent, stopped); assert.equal(e.e.startBtn.disabled, false);
});

test('a failed teardown retains its error instead of claiming a successful Stop', async () => {
  const e = await ready(false), a = await start(e);
  a.stop = async () => { throw new Error('Runtime teardown failed'); };
  e.e.stopBtn.click(); await flush();
  assert.equal(e.e.status.textContent, 'Runtime teardown failed');
  assert.doesNotMatch(e.e.status.textContent, stopped);
});

test('late statuses from the stopped adapter cannot replace the completed Stop', async () => {
  const e = await ready(false), a = await start(e);
  e.e.stopBtn.click(); await flush(); const status = e.e.status.textContent;
  a.status.state = 'running'; a.emitStatus();
  a.status.state = 'error'; a.status.error = 'Obsolete runtime error'; a.emitStatus();
  assert.equal(e.e.status.textContent, status); assert.equal(e.value('adapter'), null);
});

for (const rejects of [false, true]) test(`a ${rejects ? 'failed' : 'successful'} old Stop cannot overwrite newer navigation`, async () => {
  const e = await ready(false), a = await start(e), pending = deferred();
  a.stop = () => pending.promise;
  e.e.stopBtn.click(); e.machine('c64').click(); await flush();
  const next = e.e.status.textContent;
  assert.match(next, /not included in this build/);
  if (rejects) pending.reject(new Error('Obsolete teardown failure')); else pending.resolve();
  await flush();
  assert.equal(e.e.status.textContent, next); assert.equal(e.value('controller.current'), 'c64');
});

test('internal source navigation keeps its ready message rather than a Stop report', async () => {
  const e = await ready(false); await start(e);
  e.machine('dos').click(); await flush();
  assert.match(e.e.status.textContent, /^Ready\./); assert.doesNotMatch(e.e.status.textContent, stopped);
});

test('a cancelled disk-discard guard leaves runtime guidance and the runtime intact', async () => {
  const e = await ready(false), a = await start(e), before = e.e.status.textContent;
  e.value('c64Workbench.confirmDiscard = () => false');
  e.e.stopBtn.click(); await flush();
  assert.equal(a.stops, 0); assert.equal(a.status.state, 'running');
  assert.equal(e.e.status.textContent, before);
});

test('ATR cancellation preserves writes and a later explicit discard reports Stop', async () => {
  const e = await ready(false);
  e.machine('atari').click(); respond(e.requests.at(-1), '.segment "CODE"\nloop: jmp loop'); await flush();
  const bytes = new Uint8Array(16 + 720 * 128); bytes.set([0x96, 2, 0x80, 0x16, 128, 0]);
  e.e.programFile.fire('change', {target:{files:[{name:'work.atr', size:bytes.length, arrayBuffer:async () => bytes.buffer}], value:'file'}});
  await until(() => e.value('lastBuild?.filename') === 'work.atr');
  e.e.atariDiskWritable.checked = true; e.e.nativeRunBtn.click();
  await until(() => e.instances.length === 1 && !e.value('starting'));
  const a = e.instances[0], before = e.e.status.textContent;
  assert.match(before, /writable runtime copy/); a.disk.bytes[160] = 42;
  e.e.stopBtn.click(); await until(() => e.e.atariDiscardDialog.open);
  e.e.atariDiscardCancel.click(); await flush();
  assert.equal(a.stops, 0); assert.equal(a.status.state, 'running');
  assert.equal(a.disk.bytes[160], 42); assert.equal(e.e.status.textContent, before);
  e.e.stopBtn.click(); await until(() => e.e.atariDiscardDialog.open);
  e.e.atariDiscardContinue.click(); await flush();
  assert.equal(a.stops, 1); assert.match(e.e.status.textContent, stopped);
});

test('a subsequent run restores current running guidance after Stop', async () => {
  const e = await ready(false); await start(e);
  e.e.stopBtn.click(); await flush(); assert.match(e.e.status.textContent, stopped);
  edit(e, 'new source'); const next = await start(e);
  assert.equal(next.status.state, 'running');
  assert.match(e.e.status.textContent, /Real browser emulation is running/);
  assert.equal(e.value('lastBuild.source'), 'new source');
});
