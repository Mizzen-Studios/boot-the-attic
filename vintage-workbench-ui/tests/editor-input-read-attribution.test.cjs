'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { ready } = require('./test_room_ui.cjs');

// Wraps controller.project and controller.dirty (found anywhere on the prototype chain)
// and tallies each read by the top stack frames of the caller. Measurement only.
const INSTRUMENT = `
globalThis.readLog = { project: {}, dirty: {} };
globalThis.readTotals = { project: 0, dirty: 0 };
(function () {
  function find(name) {
    for (let o = controller; o; o = Object.getPrototypeOf(o)) {
      const d = Object.getOwnPropertyDescriptor(o, name);
      if (d) return d;
    }
    return null;
  }
  for (const name of ['project', 'dirty']) {
    const d = find(name);
    if (!d || !d.get) throw new Error('controller.' + name + ' is not an accessor; attribution needs a getter');
    const original = d.get;
    Object.defineProperty(controller, name, {
      configurable: true,
      get() {
        readTotals[name]++;
        const frames = new Error().stack.split('\\n').slice(2, 5).map(s => s.trim()).join(' < ');
        readLog[name][frames] = (readLog[name][frames] || 0) + 1;
        return original.call(this);
      }
    });
  }
})();
`;

function resetReads(e) {
  e.value("readLog={project:{},dirty:{}};readTotals={project:0,dirty:0};0");
}
function readReport(e) {
  return JSON.parse(e.value('JSON.stringify({totals:readTotals,log:readLog})'));
}
function report(t, label, r) {
  t.diagnostic(`${label}: project reads=${r.totals.project}, dirty reads=${r.totals.dirty}`);
  for (const kind of ['project', 'dirty']) {
    Object.entries(r.log[kind])
      .sort((a, b) => b[1] - a[1])
      .forEach(([site, n]) => t.diagnostic(`  ${kind} x${n} <- ${site}`));
  }
}

test('one source input event: attribute project/dirty reads by caller and assert freshness', async (t) => {
  const e = await ready(false);
  e.value(`controller.updateWorkspace([{id:'a',path:'main.asm',source:'plain'},{id:'b',path:'other.inc',source:'other'}],{entryFileId:'a',activeFileId:'a'});workspaceWorkbench.openFile('a')`);
  e.e.ideFindScope.value = 'workspace';
  e.e.ideFindText.value = 'needle';
  e.e.ideFindText.fire('input');
  assert.equal(e.e.ideWorkspaceResults.children.length, 0, 'no match before the edit');
  await e.value('controller.save()');
  assert.equal(e.value('controller.dirty'), false, 'precondition: clean after workspace setup');

  e.value(INSTRUMENT);

  // Event 1: a real input on the main source element.
  resetReads(e);
  const rev0 = e.value('documentRevision');
  e.e.source.value = 'first needle';
  e.e.source.fire('input');
  const r1 = readReport(e);
  report(t, 'event 1', r1);

  // Freshness, checked with no manual sync() call.
  assert.equal(e.value('documentRevision'), rev0 + 1, 'one revision bump per edit');
  assert.equal(e.value("workspaceWorkbench.getFile('a').source"), 'first needle');
  assert.equal(e.value('controller.dirty'), true);
  assert.equal(e.e.dirtyBadge.textContent, 'UNSAVED');
  assert.equal(e.e.dirtyBadge.dataset.dirty, 'true');
  assert.equal(e.e.ideWorkspaceResults.children.length, 1, 'workspace search reflects the edit synchronously');
  assert.ok(r1.totals.project > 0 && r1.totals.project <= 45, 'first edit budget: '+r1.totals.project+' project reads');
  assert.ok(r1.totals.dirty <= 20, 'first edit budget: '+r1.totals.dirty+' dirty reads');

  // Event 2: a second distinct edit must not see event 1 state.
  resetReads(e);
  e.e.source.value = 'second text';
  e.e.source.fire('input');
  const r2 = readReport(e);
  report(t, 'event 2', r2);
  assert.ok(r2.totals.project > 0 && r2.totals.project <= 45, 'second edit budget: '+r2.totals.project+' project reads');
  assert.ok(r2.totals.dirty <= 20, 'second edit budget: '+r2.totals.dirty+' dirty reads');
  assert.equal(e.value('documentRevision'), rev0 + 2);
  assert.equal(e.value("workspaceWorkbench.getFile('a').source"), 'second text');
  assert.equal(e.e.dirtyBadge.textContent, 'UNSAVED');
  assert.equal(e.e.ideWorkspaceResults.children.length, 0, 'search drops the stale match synchronously');
});
