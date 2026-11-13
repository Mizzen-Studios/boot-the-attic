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


import {createLibraryBridge} from '../src/game-library-bridge.mjs';
for (const guided of [false,true]) test('actual bridge reveal preserves '+(guided?'guided':'ordinary')+' successful copy boundary',async()=>{
 const f=panelFixture();let loaded=0,starts=0;
 createLibraryBridge({document:f.doc,readSaved:async()=>[],getState:()=>({machineId:'nes',revision:0,runtimeEpoch:0,writeVersion:0,busy:false}),getProjects:()=>[],dirtyFor:()=>false,load:()=>{loaded++;return {loaded:true};},prepareMedia:async()=>({approved:true}),resumeMedia:()=>{},reveal:()=>f.ui.setOpen(false,{restoreFocus:false}),onMessage:()=>{},releaseKeyboard:()=>{}});
 f.doc.addEventListener('second-life:library-remix-start',()=>starts++);
 f.ui.open();await f.ui.select('nes-snek');f.$(guided?'libraryRemixCopy':'libraryCopy').fire('click');await settle();
 assert.equal(loaded,1);assert.equal(f.panel.hidden,true);assert.equal(starts,guided?1:0);
 if(!guided)assert.equal(f.doc.activeElement,f.$('source'));
});
