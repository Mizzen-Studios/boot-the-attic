// Deterministic DOM/promise tests of the actual optional lens, not browser QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGhostByteLens } from '../src/ghost-byte-lens.mjs';
const evidence = JSON.parse(await readFile(new URL('../artifacts/ghost-byte/wasm-evidence.json', import.meta.url)));
const measured = { ...evidence, original: { ...evidence.original, frame: new Uint8Array(92160) }, edited: { ...evidence.edited, frame: new Uint8Array(92160) } };
const source = await readFile(new URL('../src/examples/ghost-garden.asm', import.meta.url), 'utf8');
const defer = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
class Element {
  constructor(document, tag = '') { this.document = document; this.tag = tag; this.listeners = {}; this.textContent = ''; this.children = []; this.attrs = {}; this.hidden = false; }
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  click() { if (!this.disabled) for (const fn of this.listeners.click || []) fn(); }
  setAttribute(name, value) { this.attrs[name] = value; }
  append(node) { this.children.push(node); }
  replaceChildren(...nodes) { this.children = nodes; }
  focus() { this.document.activeElement = this; }
  setSelectionRange(start, end) { this.selection = [start, end]; }
  getContext() { return { createImageData: () => ({ data: new Uint8ClampedArray(92160) }), putImageData() {}, drawImage() {} }; }
}
function environment() {
  const nodes = {}, document = { getElementById: id => nodes[id] ||= new Element(document), createElement: tag => new Element(document, tag) };
  const original = { debugInfo: {}, source }, edited = { debugInfo: {}, source: source.replace('EQU 80', 'EQU 96') };
  let context = { original, edited, state: { machineId: 'gameboy', source: edited.source, revision: 0, build: edited, busy: false, buildCurrent: true } };
  const jobs = []; let focuses = 0;
  const lens = createGhostByteLens({ document, getContext: () => context, focusSource: () => focuses++, runProof: (pair, options) => { const d = defer(); jobs.push({ ...d, pair, options }); return d.promise; } });
  const change = (changes, outer = {}) => { context = { ...context, ...outer, state: { ...context.state, ...changes } }; lens.refresh(); };
  lens.refresh();
  return { nodes, document, lens, jobs, change, context: () => context, focuses: () => focuses };
}
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const allText = node => [node.textContent, ...node.children.map(allText)].join('\n');
const find = (node, text) => node.textContent === text ? node : node.children.map(c => find(c, text)).find(Boolean);
test('optional button needs a current compiled guide pair; clicks do not build or advance lesson', () => {
  const e = environment(); assert.equal(e.jobs.length, 0); assert.equal(e.nodes.ghostByteOpen.disabled, false);
  for (const changes of [{ busy: true }, { machineId: 'dos' }, { buildCurrent: false }, { source: 'unrelated' }, { build: { kind: 'imported' } }]) {
    const isolated = environment(); isolated.change(changes); assert.equal(isolated.nodes.ghostByteOpen.disabled, true); isolated.nodes.ghostByteOpen.click(); assert.equal(isolated.jobs.length, 0);
  }
  e.nodes.ghostByteOpen.click(); assert.equal(e.jobs.length, 1); assert.equal(e.jobs[0].pair.edited, e.context().edited);
  assert.equal(e.nodes.ghostByteLens.hidden, false); assert.match(e.nodes.ghostByteStatus.textContent, /fresh no-input/i);
});
test('recorded UI explains actual checkpoints, checksum and pixels without claiming live debug', async () => {
  const e = environment(); e.nodes.ghostByteOpen.click(); e.jobs[0].resolve(measured); await flush();
  const output = allText(e.nodes.ghostByteOutput);
  for (const match of [/definition emits no bytes/, /Line 118/, /\$3E \$50 → \$3E \$60/, /Two cartridge bytes/, /global-checksum/, /CPU register A: 80 → 96/, /170,532/, /108 RGBA pixels/, /16 pixels right/, /not a general debugger/, /No source, cartridge or frame is uploaded/]) assert.match(output, match);
  assert.match(e.nodes.ghostByteStatus.textContent, /Measured locally/);
  const jump = find(e.nodes.ghostByteOutput, 'Find the consuming instruction'); jump.click();
  assert.equal(e.focuses(), 1); assert.equal(e.document.activeElement, e.nodes.source);
  assert.match(e.context().state.source.slice(...e.nodes.source.selection), /ld a, START_X/);
});
test('source edits, machine/project/build changes, busy builds and imports cancel and reject late evidence', async () => {
  for (const changes of [{ revision: 1 }, { source: 'edited again' }, { machineId: 'nes' }, { build: { kind: 'imported' } }, { build: {} }, { busy: true }, { buildCurrent: false }]) {
    const e = environment(); e.nodes.ghostByteOpen.click(); e.change(changes);
    assert.equal(e.jobs[0].options.signal.aborted, true); assert.equal(e.nodes.ghostByteOutput.children.length, 0);
    e.jobs[0].resolve(measured); await flush(); assert.equal(e.nodes.ghostByteOutput.children.length, 0); assert.match(e.nodes.ghostByteStatus.textContent, /cleared/);
  }
});
test('close/cancel/reset-style dismissal, repeat clicks and reopening cannot resurrect stale output', async () => {
  const e = environment(); e.nodes.ghostByteOpen.click(); e.nodes.ghostByteOpen.click();
  assert.equal(e.jobs[0].options.signal.aborted, true); e.jobs[0].resolve(measured); await flush(); assert.equal(e.nodes.ghostByteOutput.children.length, 0);
  e.nodes.ghostByteCancel.click(); assert.equal(e.jobs[1].options.signal.aborted, true); assert.equal(e.document.activeElement, e.nodes.ghostByteOpen);
  e.jobs[1].resolve(measured); await flush(); assert.equal(e.nodes.ghostByteOutput.children.length, 0);
  e.nodes.ghostByteOpen.click(); e.nodes.ghostByteClose.click(); assert.equal(e.nodes.ghostByteLens.hidden, true); assert.equal(e.jobs[2].options.signal.aborted, true);
  e.nodes.ghostByteOpen.click(); e.lens.close(); assert.equal(e.jobs[3].options.signal.aborted, true); e.jobs[3].resolve(measured); await flush(); assert.equal(e.nodes.ghostByteLens.hidden, true);
  e.nodes.ghostByteOpen.click(); e.jobs[4].resolve(measured); await flush(); assert.ok(e.nodes.ghostByteOutput.children.length > 0);
  e.change({ revision: 2 }); assert.equal(e.nodes.ghostByteOutput.children.length, 0);
});
test('unsupported or failed replay never inserts fallback measured data', async () => {
  const e = environment(); e.nodes.ghostByteOpen.click(); e.jobs[0].reject(new Error('Unsupported canonical source')); await flush();
  assert.equal(e.nodes.ghostByteOutput.children.length, 0); assert.match(e.nodes.ghostByteStatus.textContent, /unavailable.*Unsupported canonical source.*No predicted results/); assert.equal(e.nodes.ghostByteCancel.hidden, true);
});
test('HTML/CSS keep accessible native controls, text alternatives, responsive pixels and no animation', async () => {
  const html = await readFile(new URL('../src/room.html', import.meta.url), 'utf8'), css = await readFile(new URL('../src/first-creation-guide.css', import.meta.url), 'utf8');
  assert.match(html, /id="ghostByteOpen"[^>]*aria-controls="ghostByteLens"[^>]*aria-describedby="ghostByteHint"/);
  assert.match(html, /id="ghostByteStatus" role="status" aria-live="polite"/);
  assert.match(css, /flex-wrap:wrap/); assert.match(css, /image-rendering:pixelated/); assert.match(css, /:focus-visible/);
});
