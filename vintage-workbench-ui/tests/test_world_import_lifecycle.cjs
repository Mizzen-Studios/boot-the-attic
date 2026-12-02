'use strict';
// Deterministic integration regression, not browser or native runtime acceptance.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {environment, respond, flush, until} = require('./test_room_ui.cjs');
const gb = fs.readFileSync(path.join(__dirname, '../src/examples/ghost-garden.asm'), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
async function ready() {
  const e = environment();
  respond(e.requests[0], gb);
  await flush();
  e.e.foundryToggle.click();
  e.e.worldMode.value = 'world';
  e.e.worldMode.fire('change');
  e.e.foundryPrepare.click();
  await flush();
  assert.equal(e.e.foundryReview.hidden, false);
  return e;
}
function snapshot(e) {
  const state = plain(e.value('spriteFoundry.snapshot()'));
  return {
    world: state.world, pixels: state.pixels, prepared: state.prepared,
    reviewHidden: e.e.foundryReview.hidden, reviewSource: e.e.foundrySource.value,
    worldStatus: e.e.worldStatus.textContent, foundryStatus: e.e.foundryStatus.textContent,
    source: e.e.source.value,
  };
}
async function payload(e) {
  const {serializeWorldDrawing} = await import('../src/world-foundry-core.mjs');
  const world = plain(e.value('spriteFoundry.snapshot().world'));
  world.start = 34;
  return serializeWorldDrawing(world, Array(64).fill(2));
}
const closures = {
  'close button': e => e.e.foundryClose.click(),
  Escape: e => e.e.foundryPanel.fire('keydown', {key: 'Escape', stopPropagation() {}}),
  'support-panel switch': async e => {
    // Start here is a tab inside Learning. Learning loads lazily, so wait for it before choosing the tab.
    e.e.learningToggle.click();
    await until(() => e.e.learningPanel.hidden === false);
    e.e.learningTabStart.click();
    assert.equal(e.e.creationGuide.hidden, false);
  },
};
for (const [label, close] of Object.entries(closures)) {
  for (const outcome of ['success', 'rejection']) {
    test(`world import cancelled by ${label} stays cancelled after reopening: delayed ${outcome}`, async () => {
      const e = await ready();
      const data = await payload(e);
      const before = snapshot(e);
      let resolve, reject;
      const read = new Promise((yes, no) => { resolve = yes; reject = no; });
      const input = {files: [{size: data.length, text: () => read}], value: 'pending-world'};
      e.e.worldImport.fire('change', {target: input});
      await close(e);
      assert.equal(e.e.foundryPanel.hidden, true);
      e.e.foundryToggle.click();
      assert.equal(e.e.foundryPanel.hidden, false);
      if (outcome === 'success') resolve(data);
      else reject(new Error('obsolete read failure'));
      await flush();
      assert.deepEqual(snapshot(e), before, 'cancelled completion must not replace art, source review or current status');
      assert.equal(input.value, '', 'completed file input can be selected again');
      // Cancellation must not poison a later explicit import or either undo stack.
      e.e.worldImport.fire('change', {target: {files: [{size: data.length, text: async () => data}], value: 'fresh-world'}});
      await flush();
      assert.equal(e.value('spriteFoundry.snapshot().world.start'), 34);
      assert.ok(plain(e.value('spriteFoundry.snapshot().pixels')).every(v => v === 2));
      e.e.worldUndo.click();
      e.e.foundryUndo.click();
      assert.deepEqual(plain(e.value('spriteFoundry.snapshot().world')), before.world);
      assert.deepEqual(plain(e.value('spriteFoundry.snapshot().pixels')), before.pixels);
      assert.equal(e.e.source.value, before.source);
    });
  }
}
