'use strict';
// Production room/controller/Learning modules with deterministic DOM/runtime doubles.
// These checks do not establish real-browser rendering, disk I/O or Kiro acceptance.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {ready, respond, flush, edit, until, openLearning} = require('./test_room_ui.cjs');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const select = (e, id) => { e.e.learningSelect.value = id; e.e.learningSelect.fire('change'); };
const c64Program = () => new Uint8Array([1,8,11,8,10,0,158,50,48,54,49,0,0,0,120,76,13,8]);

test('combined room retains seven targets, separate DOS workspace and all three support panels', () => {
  const html = read('room.html');
  assert.equal([...html.matchAll(/data-machine="/g)].length, 7);
  for (const id of ['learningPanel','creationGuide','kiroPanel','ideFullscreen','ideSplit',
    'c64Boot','c64InputMode','c64JoystickPort','c64Mute','atariDiskSave','atariDiskExport']) {
    assert.equal([...html.matchAll(new RegExp('id="' + id + '"', 'g'))].length, 1, id);
  }
  assert.match(html, /href="\/browser-dos.html" target="_blank" rel="noopener noreferrer"/);
  assert.match(read('learning-workbench.css'), /modern-workbench\.ide-compact\.learning-open/);
});

test('Shelf machine choice with Learning open preserves both dirty ATR and dirty source through separate cancellations', async () => {
  const e = await ready(false, {c64Ready:true});
  e.machine('atari').click(); respond(e.requests.at(-1), '.segment "CODE"\nloop: jmp loop'); await flush();
  const bytes = new Uint8Array(16 + 720 * 128); bytes.set([0x96,2,0x80,0x16,128,0]);
  e.e.programFile.fire('change', {target:{files:[{name:'learning.atr',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
  await until(() => e.value('lastBuild?.filename') === 'learning.atr');
  e.e.atariDiskWritable.checked = true; e.e.nativeRunBtn.click();
  await until(() => e.instances.length === 1 && !e.value('starting'));
  const a = e.instances[0]; a.disk.bytes[160] = 91; edit(e, 'keep edited Atari source');
  const requests = e.requests.length;
  await openLearning(e); select(e, 'c64-background');
  // Learning follows the computer on the shelf and never asks to switch it. Another computer's lesson is not offered,
  // and a forced choice of it is ignored. The switch below is the learner's own native shelf choice.
  assert.ok(e.e.learningSelect.children.length > 0);
  assert.ok(e.e.learningSelect.children.every(option => option.value !== 'c64-background'));
  assert.notEqual(e.e.learningSelect.value, 'c64-background');
  assert.equal(a.stops, 0); assert.equal(e.requests.length, requests);
  assert.equal(e.value('controller.current'), 'atari');
  assert.equal(e.e.atariDiscardDialog.open, false); assert.equal(e.e.switchDialog.open, false);
  e.machine('c64').click(); await until(() => e.e.atariDiscardDialog.open);
  e.e.atariDiscardCancel.click(); await flush();
  assert.equal(a.disk.bytes[160], 91); assert.equal(a.stops, 0);
  assert.equal(e.e.source.value, 'keep edited Atari source');
  e.machine('c64').click(); await until(() => e.e.atariDiscardDialog.open);
  e.e.atariDiscardContinue.click(); await until(() => e.e.switchDialog.open);
  e.e.cancelSwitch.click(); await flush();
  assert.equal(e.value('controller.current'), 'atari'); assert.equal(a.stops, 0);
  assert.equal(a.disk.bytes[160], 91); assert.equal(e.e.source.value, 'keep edited Atari source');
  assert.equal(e.diskSaves.length, 0); assert.equal(e.storage.size, 0);
  assert.equal(e.value('learningWorkbench.snapshot().complete'), false);
});

test('C64 firmware and imported native frames never earn compiled Learning evidence', async () => {
  const e = await ready(false, {c64Ready:true});
  e.machine('c64').click(); const source = read('examples/firefly-field.asm');
  respond(e.requests.at(-1), source); await flush();
  await openLearning(e); select(e, 'c64-background');
  e.e.learningPrediction.value = '0'; e.e.learningPrediction.fire('change');e.e.learningAction.click();
  e.e.c64Boot.click(); await until(() => e.instances.length === 1 && !e.value('starting'));
  e.instances[0].frame({width:392,height:272}); await flush();
  assert.equal(e.value('learningWorkbench.snapshot().original'), null);
  assert.equal(e.e.source.value, source); assert.equal(e.builds.length, 0);
  e.e.c64InputMode.value = 'keyboard'; e.e.c64InputMode.fire('change');
  assert.equal(e.instances[0].status.inputMode, 'keyboard');
  assert.equal(e.e.c64JoystickPort.disabled, true);
  const program = c64Program();
  e.e.programFile.fire('change', {target:{files:[{name:'OWN.prg',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});
  await until(() => e.value('lastBuild?.kind') === 'imported');
  e.e.nativeRunBtn.click(); await until(() => e.instances.length === 2 && !e.value('starting'));
  e.instances[1].frame({width:392,height:272}); await flush();
  assert.equal(e.value('learningWorkbench.snapshot().original'), null);
  assert.equal(e.value('learningWorkbench.snapshot().edited'), null);
  assert.equal(e.value('learningWorkbench.snapshot().complete'), false);
  assert.equal(e.e.source.value, source); assert.equal(e.storage.size, 0);
});

test('C64 Learning handoff remains local and clears explicit Kiro sharing while retaining input options', async () => {
  const e = await ready(false, {c64Ready:true});
  e.machine('c64').click(); respond(e.requests.at(-1), read('examples/firefly-field.asm')); await flush();
  await openLearning(e); select(e, 'c64-background');
  const requests = e.requests.length, source = e.e.source.value;
  e.e.kiroIncludeSource.checked = e.e.kiroIncludeDiagnostics.checked = e.e.kiroShare.checked = true;
  e.e.learningKiro.click();
  assert.equal(e.requests.length, requests); assert.equal(e.e.kiroMode.value, 'learn');
  for (const id of ['kiroIncludeSource','kiroIncludeDiagnostics','kiroShare']) assert.equal(e.e[id].checked, false);
  assert.equal(e.e.kiroSend.disabled, true); assert.equal(e.e.source.value, source);
  assert.equal(e.e.c64Options.hidden, false); assert.equal(e.e.learningPanel.hidden, true);
  assert.equal(e.e.kiroPanel.hidden, false); assert.equal(e.storage.size, 0);
});
