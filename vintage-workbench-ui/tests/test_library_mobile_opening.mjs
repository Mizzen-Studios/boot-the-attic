/**
 * test_library_mobile_opening.mjs
 * Focused tests for the narrow disclosure layout (library-filter-disclosure.mjs).
 *
 * Covers:
 *  - Narrow initial collapse (controls move, search stays accessible)
 *  - Active filter badge state and count
 *  - Single control instances (no duplicates after setup/teardown cycles)
 *  - Resize and focus safety (focus not left in closed disclosure on wide restore)
 *  - Close/reopen idempotency
 *  - No-results clear outside closed panel
 *  - matchMedia fallback path
 *  - ResizeObserver path
 *
 * Does NOT claim rendered pixel geometry — that requires a real browser.
 * Static structural tests only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFilterDisclosure} from '../src/library-filter-disclosure.mjs';

// ── Minimal fake DOM ───────────────────────────────────────────────────────
// More realistic than the existing fixture: supports insertBefore, contains,
// parentNode tracking, and a basic ResizeObserver stub.

// Integration repair: the original proposal referenced this missing selector matcher.
function selMatch(node, selector) {
  const parts = selector.trim().split(/\s+/);
  const simple = (n, token) => token.startsWith('#') ? n.id === token.slice(1)
    : token.startsWith('.') ? (n.className || '').split(/\s+/).includes(token.slice(1))
    : n.tagName.toLowerCase() === token.toLowerCase();
  if (!simple(node, parts.pop())) return false;
  let parent = node.parentNode;
  while (parts.length) {
    const token = parts.pop();
    while (parent && !simple(parent, token)) parent = parent.parentNode;
    if (!parent) return false;
    parent = parent.parentNode;
  }
  return true;
}

class FakeNode {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDoc = doc;
    this.children = [];
    this.parentNode = null;
    this.className = '';
    this.textContent = '';
    this._attrs = {};
    this._listeners = {};
    this.style = {};
    this.type = '';
    this.open = false; // for <details>
  }

  querySelector(sel) {
    return this._qsa(sel)[0] ?? null;
  }

  querySelectorAll(sel) {
    return this._qsa(sel);
  }

  _qsa(sel) {
    const results = [];
    const matchNode = (n) => {
      if (selMatch(n, sel)) results.push(n);
      for (const c of n.children) matchNode(c);
    };
    for (const c of this.children) matchNode(c);
    return results;
  }

  contains(node) {
    if (node === this) return true;
    for (const c of this.children) if (c.contains(node)) return true;
    return false;
  }

  get firstChild() { return this.children[0] ?? null; }
  get nextSibling() { return this.parentNode?.children[this.parentNode.children.indexOf(this) + 1] ?? null; }
  get open() { return this.hasAttribute('open'); }
  set open(value) { value ? this.setAttribute('open', '') : this.removeAttribute('open'); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(value) { value ? this.setAttribute('hidden', '') : this.removeAttribute('hidden'); }

  insertBefore(node, ref) {
    if (node.parentNode) node.parentNode._detach(node);
    node.parentNode = this;
    if (ref === null || ref === undefined) {
      this.children.push(node);
    } else {
      const idx = this.children.indexOf(ref);
      if (idx === -1) this.children.push(node);
      else this.children.splice(idx, 0, node);
    }
    return node;
  }

  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') continue; // skip text for simplicity
      if (n.parentNode) n.parentNode._detach(n);
      n.parentNode = this;
      this.children.push(n);
    }
  }

  removeChild(node) {
    this._detach(node);
    return node;
  }

  _detach(node) {
    const idx = this.children.indexOf(node);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      node.parentNode = null;
    }
  }

  setAttribute(k, v) { this._attrs[k] = String(v); }
  getAttribute(k) { return this._attrs[k] ?? null; }
  removeAttribute(k) { delete this._attrs[k]; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this._attrs, k); }

  addEventListener(t, fn) { (this._listeners[t] ??= []).push(fn); }
  removeEventListener(t, fn) {
    if (this._listeners[t]) this._listeners[t] = this._listeners[t].filter(f => f !== fn);
  }
  click() { this._fire('click'); }
  _fire(type, extra = {}) {
    for (const fn of this._listeners[type] ?? []) fn({type, target: this, ...extra});
  }

  focus() { this.ownerDoc.activeElement = this; }

  getBoundingClientRect() { return {width: this.ownerDoc._mockWidth ?? 800, height: 600}; }
}

class FakeDoc {
  constructor() {
    this._mockWidth = 800;
    this._els = new Map();
    this.activeElement = null;
    this._listeners = {};
    this._roCallbacks = [];
  }

  createElement(tag) {
    const n = new FakeNode(tag, this);
    return n;
  }

  getElementById(id) {
    if (!this._els.has(id)) {
      const n = new FakeNode('div', this);
      n.id = id;
      this._els.set(id, n);
    }
    return this._els.get(id);
  }

  addEventListener(t, fn) { (this._listeners[t] ??= []).push(fn); }

  // Simulate ResizeObserver firing
  fireResize(width) {
    this._mockWidth = width;
    for (const cb of this._roCallbacks) {
      cb([{contentBoxSize: [{inlineSize: width}], contentRect: {width}}]);
    }
  }
}

// Stub ResizeObserver scoped to doc
function makeResizeObserverStub(doc) {
  return class StubRO {
    constructor(cb) { doc._roCallbacks.push(cb); this._cb = cb; }
    observe() {}
    disconnect() { doc._roCallbacks = doc._roCallbacks.filter(c => c !== this._cb); }
  };
}

// Build a dialog element with the minimum structure createFilterDisclosure needs:
// .library-body > .library-filters > [label×4, .library-reset-btn]
function makeDialogFixture(doc) {
  const dialog = doc.createElement('dialog');
  dialog.getBoundingClientRect = () => ({width: doc._mockWidth ?? 800});

  const body = doc.createElement('div');
  body.className = 'library-body';

  const filters = doc.createElement('div');
  filters.className = 'library-filters';

  // Four labels: Search, Device, Type, Origin
  const labelData = [
    {text: 'Search', inputId: 'librarySearch', inputType: 'input'},
    {text: 'Device', inputId: 'libraryMachine', inputType: 'select'},
    {text: 'Type',   inputId: 'libraryKind',   inputType: 'select'},
    {text: 'Origin', inputId: 'libraryOriginFilter', inputType: 'select'},
  ];
  const labels = [];
  for (const ld of labelData) {
    const lbl = doc.createElement('label');
    lbl.textContent = ld.text;
    const inp = doc.createElement(ld.inputType);
    inp.id = ld.inputId;
    inp.value = 'all';
    doc._els.set(ld.inputId, inp);
    lbl.append(inp);
    filters.append(lbl);
    labels.push(lbl);
  }

  const resetBtn = doc.createElement('button');
  resetBtn.id = 'libraryReset';
  resetBtn.className = 'library-reset-btn';
  doc._els.set('libraryReset', resetBtn);
  filters.append(resetBtn);

  body.append(filters);
  dialog.append(body);

  return {dialog, body, filters, labels, resetBtn};
}

// ── Helper: count how many times a node appears in a subtree ──────────────
function countOccurrences(root, node) {
  let count = 0;
  function walk(n) {
    if (n === node) count++;
    for (const c of n.children) walk(c);
  }
  walk(root);
  return count;
}

// ── Tests ──────────────────────────────────────────────────────────────────

test('setup() on narrow width injects .gl-filter-row into body', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const row = body.querySelector('.gl-filter-row');
  assert.ok(row, '.gl-filter-row should be injected into .library-body');
});

test('setup() on narrow width moves Device/Type/Origin labels into .gl-filters-panel', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body, labels} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const panel = body.querySelector('.gl-filters-panel');
  assert.ok(panel, '.gl-filters-panel should exist');
  // Device, Type, Origin (labels[1..3]) should be in panel, not in filters
  assert.ok(panel.children.includes(labels[1]), 'Device label should be in panel');
  assert.ok(panel.children.includes(labels[2]), 'Type label should be in panel');
  assert.ok(panel.children.includes(labels[3]), 'Origin label should be in panel');
  // Search (labels[0]) should NOT be in panel
  assert.ok(!panel.children.includes(labels[0]), 'Search label should NOT be in panel');
});

test('setup() on narrow width moves Search label into .gl-search-label slot', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body, labels} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const slot = body.querySelector('.gl-search-label');
  assert.ok(slot, '.gl-search-label should exist');
  assert.ok(slot.children.includes(labels[0]), 'Search label should be inside .gl-search-label');
});

test('setup() on narrow width moves Reset button into .gl-filters-panel', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body, filters, resetBtn} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const panel = body.querySelector('.gl-filters-panel');
  assert.ok(panel.children.includes(resetBtn), 'Reset button should be in panel');
  assert.ok(!filters.children.includes(resetBtn), 'Reset button should NOT remain in .library-filters');
});

test('single control instances: each label appears exactly once in dialog after setup()', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, labels, resetBtn} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  for (const lbl of labels) {
    assert.equal(countOccurrences(dialog, lbl), 1, 'Each label must appear exactly once');
  }
  assert.equal(countOccurrences(dialog, resetBtn), 1, 'Reset button must appear exactly once');
});

test('teardown() restores all labels back to .library-filters', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, filters, labels, resetBtn} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();
  disc.teardown();

  for (const lbl of labels) {
    assert.ok(filters.children.includes(lbl),
      `${lbl.textContent} label should be back in .library-filters after teardown`);
  }
  assert.ok(filters.children.includes(resetBtn), 'Reset should be back in .library-filters after teardown');
});

test('teardown() removes .gl-filter-row from body', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();
  disc.teardown();

  const row = body.querySelector('.gl-filter-row');
  assert.equal(row, null, '.gl-filter-row should be removed after teardown');
});

test('single instances preserved after setup/teardown/setup cycle', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, labels, resetBtn} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();
  disc.teardown();
  disc.setup();

  for (const lbl of labels) {
    assert.equal(countOccurrences(dialog, lbl), 1, 'Each label exactly once after two setup cycles');
  }
  assert.equal(countOccurrences(dialog, resetBtn), 1, 'Reset exactly once after two setup cycles');
});

test('setup() on wide width does NOT inject .gl-filter-row', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 800;
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const row = body.querySelector('.gl-filter-row');
  assert.equal(row, null, '.gl-filter-row should NOT exist on wide layout');
});

test('setup() on wide width leaves labels in .library-filters', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 800;
  const {dialog, filters, labels, resetBtn} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  for (const lbl of labels) {
    assert.ok(filters.children.includes(lbl), `${lbl.textContent} should stay in filters on wide`);
  }
  assert.ok(filters.children.includes(resetBtn), 'Reset should stay in filters on wide');
});

test('ResizeObserver: narrow→wide transition removes .gl-filter-row and restores labels', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  global.ResizeObserver = makeResizeObserverStub(doc);
  const {dialog, body, filters, labels, resetBtn} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  // Confirm narrow state
  assert.ok(body.querySelector('.gl-filter-row'), 'Should be narrow initially');

  // Simulate resize to wide
  doc.fireResize(900);

  assert.equal(body.querySelector('.gl-filter-row'), null, '.gl-filter-row removed on wide');
  for (const lbl of labels) {
    assert.ok(filters.children.includes(lbl), `${lbl.textContent} restored to filters`);
  }
  assert.ok(filters.children.includes(resetBtn), 'Reset restored to filters');

  delete global.ResizeObserver;
});

test('ResizeObserver: wide→narrow transition injects .gl-filter-row', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 800;
  global.ResizeObserver = makeResizeObserverStub(doc);
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  assert.equal(body.querySelector('.gl-filter-row'), null, 'Wide initially, no row');

  doc.fireResize(390);

  assert.ok(body.querySelector('.gl-filter-row'), '.gl-filter-row injected on resize to narrow');

  delete global.ResizeObserver;
});

test('focus safety: narrow→wide retains the actual visible filter control', () => {
  const doc = new FakeDoc(); doc._mockWidth = 390;
  global.ResizeObserver = makeResizeObserverStub(doc);
  try {
    const {dialog} = makeDialogFixture(doc);
    const disc = createFilterDisclosure({document: doc, dialogEl: dialog}); disc.setup();
    const device = doc.getElementById('libraryMachine'); device.focus();
    doc.fireResize(900);
    assert.equal(doc.activeElement, device);
    assert.ok(dialog.querySelector('.library-filters').contains(device));
    disc.teardown();
  } finally { delete global.ResizeObserver; }
});

test('no-results clear is injected into body on narrow setup', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const clear = body.querySelector('.gl-no-results-clear');
  assert.ok(clear, '.gl-no-results-clear should be in body on narrow');
});

test('updateBadge shows badge when activeCount > 0', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  disc.updateBadge(2, 5);
  const badge = dialog.querySelector('.gl-active-badge');
  assert.ok(badge, 'badge should exist');
  assert.equal(badge.hasAttribute('hidden'), false, 'badge should be visible when count > 0');
  assert.equal(badge.textContent, '2');
});

test('updateBadge hides badge when activeCount is 0', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  disc.updateBadge(2, 5);
  disc.updateBadge(0, 21);
  const badge = dialog.querySelector('.gl-active-badge');
  assert.ok(badge.hasAttribute('hidden'), 'badge should be hidden when count is 0');
});

test('updateBadge shows no-results clear when narrow and itemCount is 0', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  disc.updateBadge(1, 0);
  const clear = body.querySelector('.gl-no-results-clear');
  assert.equal(clear?.hidden, false, 'no-results recovery must be visible without an inline style');
});

test('updateBadge hides no-results clear when items exist', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  disc.updateBadge(0, 21);
  const clear = body.querySelector('.gl-no-results-clear');
  assert.equal(clear?.hidden, true, 'no-results recovery must be hidden when items exist');
});

test('teardown() removes .gl-no-results-clear from body', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog, body} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  assert.ok(body.querySelector('.gl-no-results-clear'), 'clear present before teardown');
  disc.teardown();
  assert.equal(body.querySelector('.gl-no-results-clear'), null, 'clear removed after teardown');
});

test('no-results clear button click delegates to #libraryReset', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog} = makeDialogFixture(doc);

  let resetClicked = false;
  const resetBtn = doc.getElementById('libraryReset');
  resetBtn.addEventListener('click', () => { resetClicked = true; });

  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const clearBtn = dialog.querySelector('.gl-no-results-clear button');
  assert.ok(clearBtn, 'Clear button should exist');
  clearBtn.click();
  assert.ok(resetClicked, 'Clear button click should delegate to #libraryReset');
});

test('updateBadge is a no-op before setup() without throwing', () => {
  const doc = new FakeDoc();
  const {dialog} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  assert.doesNotThrow(() => disc.updateBadge(3, 0));
});

test('teardown() is a no-op before setup() without throwing', () => {
  const doc = new FakeDoc();
  const {dialog} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  assert.doesNotThrow(() => disc.teardown());
});

test('multiple teardown() calls without throwing (idempotent)', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();
  assert.doesNotThrow(() => { disc.teardown(); disc.teardown(); });
});

test('disclosure is closed initially on narrow setup (not open by default)', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const details = dialog.querySelector('.gl-filters-disc');
  assert.ok(details, 'details element should exist');
  assert.ok(!details.hasAttribute('open'), 'disclosure should be closed by default');
});

test('closePanel() removes open attribute from disclosure', () => {
  const doc = new FakeDoc();
  doc._mockWidth = 390;
  const {dialog} = makeDialogFixture(doc);
  const disc = createFilterDisclosure({document: doc, dialogEl: dialog});
  disc.setup();

  const details = dialog.querySelector('.gl-filters-disc');
  details.setAttribute('open', '');
  disc.closePanel();
  assert.ok(!details.hasAttribute('open'), 'closePanel should close the disclosure');
});

// Independent integration regressions for issues found in the unchanged proposal.
function integrationFixture(width = 390, observer = true) {
  const doc = new FakeDoc(); doc._mockWidth = width;
  if (observer) doc.defaultView = {ResizeObserver: makeResizeObserverStub(doc)};
  const fixture = makeDialogFixture(doc);
  const rail = doc.createElement('nav'); rail.className = 'library-cat-rail';
  const category = doc.createElement('button'); category.textContent = 'Signal Quest'; rail.append(category);
  fixture.body.append(rail);
  const afterRail = doc.createElement('section'); fixture.body.append(afterRail);
  const disc = createFilterDisclosure({document: doc, dialogEl: fixture.dialog});
  return {...fixture, doc, rail, category, afterRail, disc};
}

test('integration: real category rail moves once and restores exact sibling order', () => {
  const f = integrationFixture(); f.disc.setup();
  assert.equal(f.rail.parentNode, f.dialog.querySelector('.gl-filters-panel'));
  assert.equal(countOccurrences(f.dialog, f.category), 1);
  f.disc.teardown();
  assert.equal(f.rail.parentNode, f.body); assert.equal(f.rail.nextSibling, f.afterRail);
  f.disc.setup(); assert.equal(countOccurrences(f.dialog, f.category), 1);
});

test('integration: pre-rendered filter and empty counts survive setup and reopen', () => {
  const f = integrationFixture(); f.disc.updateBadge(3, 0); f.disc.setup();
  for (let i = 0; i < 3; i++) {
    assert.equal(f.dialog.querySelector('summary').getAttribute('aria-label'), 'Filters, 3 active filters');
    assert.equal(f.dialog.querySelector('.gl-active-badge').textContent, '3');
    assert.equal(f.dialog.querySelector('.gl-no-results-clear').hidden, false);
    f.disc.teardown(); f.disc.setup();
  }
});

test('integration: repeated setup retains one observer and each live control once', () => {
  const f = integrationFixture(); f.disc.setup(); f.disc.setup(); f.disc.setup();
  assert.equal(f.doc._roCallbacks.length, 1);
  assert.equal(f.dialog.querySelectorAll('.gl-filter-row').length, 1);
  for (const node of [...f.labels, f.resetBtn, f.rail]) assert.equal(countOccurrences(f.dialog, node), 1);
  f.disc.teardown(); assert.equal(f.doc._roCallbacks.length, 0);
});

test('integration: wide to narrow retains focused Device inside an open panel', () => {
  const f = integrationFixture(900); f.disc.setup();
  const device = f.doc.getElementById('libraryMachine'); device.focus(); f.doc.fireResize(390);
  assert.equal(f.doc.activeElement, device);
  assert.equal(f.dialog.querySelector('.gl-filters-disc').open, true);
  assert.ok(f.dialog.querySelector('.gl-filters-panel').contains(device));
});

test('integration: narrow to wide returns removed summary and recovery focus to Search', () => {
  for (const selector of ['summary', '.gl-no-results-clear button']) {
    const f = integrationFixture(); f.disc.updateBadge(1, 0); f.disc.setup();
    f.dialog.querySelector(selector).focus(); f.doc.fireResize(900);
    assert.equal(f.doc.activeElement, f.doc.getElementById('librarySearch'));
    assert.equal(f.dialog.querySelector('.gl-filter-row'), null);
  }
});

test('integration: collapsing a focused category returns focus to native summary', () => {
  const f = integrationFixture(); f.disc.setup();
  f.dialog.querySelector('.gl-filters-disc').open = true; f.category.focus(); f.disc.closePanel();
  assert.equal(f.doc.activeElement, f.dialog.querySelector('summary'));
  assert.equal(f.dialog.querySelector('.gl-filters-disc').open, false);
});

test('integration: queued observer after teardown and zero size never rebuild stale UI', () => {
  const f = integrationFixture(900); f.disc.setup(); const queued = f.doc._roCallbacks[0];
  f.doc.fireResize(0); assert.equal(f.dialog.querySelector('.gl-filter-row'), null);
  f.disc.teardown(); queued([{contentRect: {width: 390}}]);
  assert.equal(f.dialog.querySelector('.gl-filter-row'), null);
});

test('integration: object-shaped ResizeObserver content box retains count across layout changes', () => {
  const f = integrationFixture(900); f.disc.updateBadge(2, 0); f.disc.setup();
  f.doc._roCallbacks[0]([{contentBoxSize: {inlineSize: 390}}]);
  assert.equal(f.dialog.querySelector('summary').getAttribute('aria-label'), 'Filters, 2 active filters');
  assert.equal(f.dialog.querySelector('.gl-no-results-clear').hidden, false);
});

test('integration: matchMedia fallback changes layout and removes its listener', () => {
  const f = integrationFixture(900, false); let listener = null, removed = null;
  f.doc.defaultView = {matchMedia: () => ({addEventListener: (type, fn) => { listener = fn; }, removeEventListener: (type, fn) => { removed = fn; }})};
  // Construct after assigning the fallback window.
  const disc = createFilterDisclosure({document: f.doc, dialogEl: f.dialog});
  disc.setup(); assert.equal(typeof listener, 'function');
  f.doc._mockWidth = 390; listener(); assert.ok(f.dialog.querySelector('.gl-filter-row'));
  disc.teardown(); assert.equal(removed, listener);
});

test('integration: clear recovery restores Search after its own button is hidden', () => {
  const f = integrationFixture(); f.disc.setup(); f.disc.updateBadge(1, 0);
  f.resetBtn.addEventListener('click', () => f.disc.updateBadge(0, 21));
  const clear = f.dialog.querySelector('.gl-no-results-clear button'); clear.focus(); clear.click();
  assert.equal(f.dialog.querySelector('.gl-no-results-clear').hidden, true);
  assert.equal(f.doc.activeElement, f.doc.getElementById('librarySearch'));
});

test('integration: visibility uses hidden state without CSP-blocked inline styles', () => {
  const f = integrationFixture(); f.disc.setup(); f.disc.updateBadge(1, 0); f.disc.updateBadge(0, 21);
  const walk = node => { assert.deepEqual(node.style, {}); for (const child of node.children) walk(child); };
  walk(f.dialog);
});


test('integration: wide to narrow scrolls a focused category into the bounded panel', () => {
  const f = integrationFixture(900); f.disc.setup();
  const createElement = f.doc.createElement.bind(f.doc);
  f.doc.createElement = tag => {
    const node = createElement(tag);
    node.getBoundingClientRect = () => ({top: 145, bottom: 343, width: 300});
    return node;
  };
  f.category.getBoundingClientRect = () => ({top: 550, bottom: 594, width: 200});
  f.category.focus(); f.doc.fireResize(390);
  const panel = f.dialog.querySelector('.gl-filters-panel');
  assert.equal(f.doc.activeElement, f.category);
  assert.equal(f.dialog.querySelector('.gl-filters-disc').open, true);
  assert.equal(panel.scrollTop, 255, 'only the bounded panel scrolls to the focused control');
  assert.equal(f.body.scrollTop, undefined, 'outer Library does not scroll');
});


test('integration: gradual narrow resizes keep focused controls visible through native nearest scroll', () => {
  const f = integrationFixture(900); f.disc.setup();
  const calls = [];
  f.category.scrollIntoView = options => calls.push(options);
  f.category.focus();
  for (const width of [630, 600, 520, 450, 390]) f.doc.fireResize(width);
  assert.equal(calls.length, 5);
  for (const options of calls) assert.deepEqual(options, {block: 'nearest', inline: 'nearest', behavior: 'auto'});
  f.disc.teardown(); f.doc.fireResize(380); assert.equal(calls.length, 5);
});
