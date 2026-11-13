/**
 * test_game_library_panel.mjs
 * Tests for the embedded-panel lifecycle of createGameLibrary.
 * Uses an adapted fake DOM (section-based, no showModal/close/dialog.open).
 * Preserves all original test_game_library.mjs tests; these are new additions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GAME_LIBRARY} from '../src/game-library-catalog.mjs';
import {createGameLibrary} from '../src/game-library.mjs';

const sources = new Map();
for (const item of GAME_LIBRARY)
  sources.set(item.id, await readFile(new URL('../src/' + item.sourcePath.slice(2), import.meta.url), 'utf8'));

const settle = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
const gate = () => { let resolve; return {promise: new Promise(r => resolve = r), get resolve() { return resolve; }}; };

// ── Minimal fake DOM for section-based panel ──────────────────────────────
class FakeElement {
  constructor(owner, id = '') {
    this.owner = owner; this.id = id;
    this.listeners = {}; this.children = [];
    this.dataset = {}; this.attrs = {};
    this.value = ''; this.disabled = false;
    // Panel uses hidden attribute, not dialog.open
    this.hidden = true;
    this.textContent = ''; this.className = '';
    this.classList = {
      _classes: new Set(),
      add: c => this.classList._classes.add(c),
      remove: c => this.classList._classes.delete(c),
      contains: c => this.classList._classes.has(c),
    };
  }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  dispatchEvent(event) { for (const fn of this.listeners[event.type] || []) fn(event); return true; }
  fire(type, extra = {}) { this.dispatchEvent({type, target: this, preventDefault() {}, ...extra}); }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  focus() { this.owner.activeElement = this; }
  // Section has no showModal/close — these must NOT be called
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  querySelectorAll(sel) {
    const results = [];
    const walk = node => {
      for (const child of node.children || []) {
        if (typeof child === 'object' && child !== null) {
          const matchClass = sel.startsWith('.') && (child.className || '').split(' ').includes(sel.slice(1).split('[')[0]);
          const matchAttr = sel.includes('[data-cat]') && child.dataset?.cat !== undefined;
          if (matchClass || matchAttr) results.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return results;
  }
  remove() {
    for (const el of Object.values(this.owner._els)) {
      el.children = el.children.filter(c => c !== this);
    }
  }
  // Fake closest for classList manipulation
  closest(sel) {
    if (sel === '#workbenchScreen') return this.owner._workbench;
    return null;
  }
}

function panelFixture(fetchSource = async path => {
  const item = GAME_LIBRARY.find(x => x.sourcePath === path);
  return sources.get(item.id);
}) {
  const doc = {
    queue: [],
    listeners: {},
    _els: {},
    _workbench: null,
    activeElement: null,
    addEventListener(name, fn) { (this.listeners[name] ??= []).push(fn); },
    dispatchEvent(event) { for (const fn of this.listeners[event.type] || []) fn(event); return true; },
    createElement() { return new FakeElement(this); },
    getElementById(id) {
      if (!this._els[id]) this._els[id] = new FakeElement(this, id);
      return this._els[id];
    },
  };

  // The panel element: a section, starts hidden
  const panel = doc.getElementById('gameLibraryPanel');
  panel.hidden = true;

  // Workbench: has classList for library-open tracking
  doc._workbench = new FakeElement(doc, 'workbenchScreen');
  // Make panel.closest('#workbenchScreen') return the workbench
  panel.closest = sel => sel === '#workbenchScreen' ? doc._workbench : null;

  // Set initial select values
  for (const id of ['libraryMachine', 'libraryKind', 'libraryOriginFilter'])
    doc.getElementById(id).value = 'all';

  doc.activeElement = doc.getElementById('libraryOpen');

  let openCount = 0, closeCount = 0;
  const ui = createGameLibrary({
    document: doc,
    fetchSource,
    onOpen: () => openCount++,
    onClose: () => closeCount++,
  });

  return {
    doc, ui,
    panel,
    $ : id => doc.getElementById(id),
    get openCount() { return openCount; },
    get closeCount() { return closeCount; },
    flush: () => { while (doc.queue.length) doc.queue.shift()(); },
  };
}

// ── Panel lifecycle: open/close ─────────────────────────────────────────────

test('panel: open sets hidden=false and aria-expanded=true on button', () => {
  const f = panelFixture();
  assert.equal(f.panel.hidden, true);
  f.ui.open();
  assert.equal(f.panel.hidden, false);
  assert.equal(f.$('libraryOpen').attrs['aria-expanded'], 'true');
  assert.equal(f.openCount, 1);
});

test('panel: close sets hidden=true and aria-expanded=false', () => {
  const f = panelFixture();
  f.ui.open();
  f.ui.close();
  assert.equal(f.panel.hidden, true);
  assert.equal(f.$('libraryOpen').attrs['aria-expanded'], 'false');
  assert.equal(f.closeCount, 1);
});

test('panel: open is idempotent', () => {
  const f = panelFixture();
  f.ui.open();
  f.ui.open();
  assert.equal(f.openCount, 1);
});

test('panel: close is idempotent', () => {
  const f = panelFixture();
  f.ui.open();
  f.ui.close();
  f.ui.close();
  assert.equal(f.closeCount, 1);
});

test('panel: library-open class added/removed on workbench', () => {
  const f = panelFixture();
  f.ui.open();
  assert.ok(f.doc._workbench.classList._classes.has('library-open'));
  f.ui.close();
  assert.ok(!f.doc._workbench.classList._classes.has('library-open'));
});

test('panel: open focuses librarySearch', () => {
  const f = panelFixture();
  f.ui.open();
  assert.equal(f.doc.activeElement, f.$('librarySearch'));
});

test('panel: close cancels in-flight source fetch', async () => {
  const pending = gate();
  const f = panelFixture(() => pending.promise);
  f.ui.open();
  const p = f.ui.select('ghost-garden');
  f.ui.close();
  pending.resolve(sources.get('ghost-garden'));
  await p;
  assert.equal(f.$('libraryCopy').disabled, true);
  assert.equal(f.$('librarySource').value, '');
});

test('panel: close restores opener focus on explicit close', () => {
  const f = panelFixture();
  const opener = f.$('libraryOpen');
  f.doc.activeElement = opener;
  f.ui.open();
  f.ui.close();
  assert.equal(f.doc.activeElement, opener);
});

test('panel: setOpen false with restoreFocus:false does not steal focus', () => {
  const f = panelFixture();
  const someEl = f.$('source');
  f.ui.open();
  f.doc.activeElement = someEl;
  f.ui.setOpen(false, {restoreFocus: false});
  assert.equal(f.doc.activeElement, someEl);
});

// ── Stale fetch guard uses panel.hidden, not dialog.open ───────────────────

test('panel: stale fetch after close cannot enable copy', async () => {
  const pending = gate();
  const f = panelFixture(() => pending.promise);
  f.ui.open();
  const p = f.ui.select('ghost-garden');
  f.ui.close();
  pending.resolve(sources.get('ghost-garden'));
  await p;
  assert.equal(f.$('libraryCopy').disabled, true);
});

test('panel: older selection fetch cannot overwrite newer selection', async () => {
  const pending = gate();
  const f = panelFixture(path =>
    path.includes('ghost-garden') ? pending.promise : Promise.resolve(sources.get('lantern-patrol')));
  f.ui.open();
  const p = f.ui.select('ghost-garden');
  await f.ui.select('lantern-patrol');
  pending.resolve(sources.get('ghost-garden'));
  await p;
  assert.equal(f.$('librarySource').value, sources.get('lantern-patrol'));
});

// ── Copy handoff: committing flag prevents cancel ─────────────────────────

test('panel: successful ordinary copy closes panel and focuses source', async () => {
  const f = panelFixture();
  let request;
  f.doc.addEventListener('second-life:library-copy', e => {
    request = e.detail;
    request.handled = true;
  });
  f.ui.open();
  await f.ui.select('ghost-garden');
  f.$('libraryCopy').fire('click');
  assert.equal(typeof request, 'object');
  request.complete(true);
  await settle();
  // Panel must be closed after successful copy
  assert.equal(f.panel.hidden, true);
  // closeFocus was set to 'source'
  assert.equal(f.doc.activeElement, f.$('source'));
});

test('panel: guided SNEK copy fires remix-start exactly once and does not cancel', async () => {
  const f = panelFixture();
  let request, starts = 0;
  f.doc.addEventListener('second-life:library-copy', e => { request = e.detail; request.handled = true; });
  f.doc.addEventListener('second-life:library-remix-start', () => starts++);
  f.ui.open();
  await f.ui.select('nes-snek');
  f.$('libraryRemixCopy').fire('click');
  request.complete(true);
  await settle();
  assert.equal(starts, 1);
  assert.equal(f.panel.hidden, true);
});

test('panel: successful-load acknowledgement preserves the internal reveal handoff', async () => {
  const f=panelFixture();let request;
  f.doc.addEventListener('second-life:library-copy',e=>{request=e.detail;request.handled=true;});
  f.ui.open();await f.ui.select('ghost-garden');f.$('libraryCopy').fire('click');
  request.didLoad();f.ui.setOpen(false,{restoreFocus:false});request.complete(true);await settle();
  assert.equal(f.panel.hidden,true);assert.equal(f.$('libraryCopy').disabled,true);
  assert.equal(f.doc.activeElement,f.$('source'));
});

test('panel: tab-switch (setOpen false) before copy complete cancels it', async () => {
  const f = panelFixture();
  let request;
  f.doc.addEventListener('second-life:library-copy', e => {
    request = e.detail;
    request.handled = true;
  });
  f.ui.open();
  await f.ui.select('ghost-garden');
  f.$('libraryCopy').fire('click');
  // Switching to another view closes the panel
  f.ui.setOpen(false, {restoreFocus: false});
  // Now stillCurrent() must be false
  assert.equal(request.stillCurrent(), false);
});

test('panel: no dialog methods (showModal/close as dialog) are called', () => {
  const f = panelFixture();
  // Patch: if showModal or close (the dialog variant) were called, fail.
  f.panel.showModal = () => { throw new Error('showModal must not be called on a section'); };
  // Note: close() is a method on the controller, not the element.
  // The element.close would only matter on a dialog.
  // We verify open/close works without throwing.
  assert.doesNotThrow(() => f.ui.open());
  assert.doesNotThrow(() => f.ui.close());
});

// ── onOpen/onClose hooks ────────────────────────────────────────────────────

test('panel: onOpen fires on open, onClose fires on close', () => {
  const f = panelFixture();
  assert.equal(f.openCount, 0);
  f.ui.open();
  assert.equal(f.openCount, 1);
  f.ui.close();
  assert.equal(f.closeCount, 1);
});

test('panel: switching panels (setOpen false from outside) calls onClose', () => {
  const f = panelFixture();
  f.ui.open();
  f.ui.setOpen(false, {restoreFocus: false});
  assert.equal(f.closeCount, 1);
  assert.equal(f.panel.hidden, true);
});
