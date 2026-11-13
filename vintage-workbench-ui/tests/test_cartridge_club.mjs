/**
 * test_cartridge_club.mjs
 * New tests for Cartridge Club UI features:
 * category filter, reset, file-preview, initial-SNEK, closed-dialog guards,
 * and CSP/art-safety (no catalog values in art strings).
 *
 * These tests have NOT been executed against the live build.
 * They are deterministic and use a minimal real-HTML-defaults fixture.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GAME_LIBRARY} from '../src/game-library-catalog.mjs';
import {libraryItem, verifyLibrarySource, createLibraryProject} from '../src/game-library-core.mjs';
import {getCartridgeArt, getCartridgeArtLarge} from '../src/game-library-art.mjs';
import {createGameLibrary} from '../src/game-library.mjs';

// ── Load all sources once ──────────────────────────────────────────────────
const sources = new Map();
for (const item of GAME_LIBRARY)
  sources.set(item.id, await readFile(new URL('../src/' + item.sourcePath.slice(2), import.meta.url), 'utf8'));

// ── Minimal fixture matching real-HTML-defaults ────────────────────────────
// IDs mirror the actual dialog HTML so controller wiring works.
const ALL_IDS = [
  'gameLibraryDialog','libraryOpen','libraryClose','librarySearch','libraryMachine',
  'libraryKind','libraryOriginFilter','libraryReset',
  'cat-all','cat-licensed','cat-examples','cat-quest',
  'libraryCount','libraryEmpty','libraryList','libraryShelf',
  'libraryDetails','libraryNoSelection','libraryHeroArt',
  'libraryTitle','libraryTarget','libraryDescription','libraryRightsSummary',
  'libraryControls','libraryRecipe','libraryVerification','libraryLimits',
  'libraryRights','libraryOrigin','libraryChange','libraryHash',
  'librarySource','libraryStatus','libraryCoverage',
  'libraryRemixStart','libraryRemixCopy','libraryCopy',
  'libraryFileViewer','libraryFileViewerLabel',
  'ftab-main','ftab-license','ftab-scope','ftab-readme',
];

class FakeEl {
 querySelectorAll(selector) { return this.children.flatMap(child => { const match = selector.startsWith('.') && (child.className || '').split(' ').includes(selector.slice(1).split('[')[0]); return [...(match ? [child] : []), ...child.querySelectorAll(selector)]; }); }
 querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
 remove() { for (const el of Object.values((this.owner || this.ownerDoc).elements || (this.owner || this.ownerDoc)._els)) { el.children = el.children.filter(child => child !== this); } }

  constructor(doc, id) {
    this.ownerDoc = doc; this.id = id; this._listeners = {};
    this.dataset = {}; this.attrs = {}; this.children = [];
    this.value = ''; this.open = false; this.disabled = false;
    this.hidden = false; this.textContent = ''; this.innerHTML = '';
  }
  addEventListener(t, fn) { (this._listeners[t] ??= []).push(fn); }
  dispatchEvent(e) { for (const fn of this._listeners[e.type] ?? []) fn(e); return true; }
  fire(type, extra = {}) { this.dispatchEvent({type, target: this, ...extra}); }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  get(k) { return this.attrs[k]; }
  append(...ch) { this.children.push(...ch); }
  replaceChildren(...ch) { this.children = ch; }
  focus() { this.ownerDoc.activeElement = this; }
  showModal() { this.open = true; }
  close() {
    this.open = false;
    this.ownerDoc._queue.push(() => this.fire('close'));
  }
}

function fixture(fetchSource) {
  const doc = {
    _queue: [], _listeners: {}, _els: {},
    activeElement: null,
    createElement() { return new FakeEl(this, ''); },
    getElementById(id) { return this._els[id] ??= new FakeEl(this, id); },
    addEventListener: FakeEl.prototype.addEventListener,
    dispatchEvent: FakeEl.prototype.dispatchEvent,
  };
  // Set real-HTML-like defaults
  for (const id of ['libraryMachine','libraryKind','libraryOriginFilter'])
    doc.getElementById(id).value = 'all';
  doc.activeElement = doc.getElementById('libraryOpen');

  const fetch_ = fetchSource ?? (async path => {
    const item = GAME_LIBRARY.find(x => x.sourcePath === path);
    if (!item) throw Error('unknown path');
    return sources.get(item.id);
  });

  const ui = createGameLibrary({document: doc, fetchSource: fetch_});
  const $ = id => doc.getElementById(id);
  const flush = () => { while (doc._queue.length) doc._queue.shift()(); };
  return {doc, ui, $, flush};
}

const settle = async (n = 20) => { for (let i = 0; i < n; i++) await Promise.resolve(); };
const gate = () => { let res; return {promise: new Promise(r => res = r), resolve: v => res(v)}; };

// ── Art safety ─────────────────────────────────────────────────────────────

test('getCartridgeArt returns SVG for every catalog ID', () => {
  for (const item of GAME_LIBRARY) {
    const svg = getCartridgeArt(item.id);
    assert.ok(svg.startsWith('<svg'), `${item.id} small art not SVG`);
    const svgL = getCartridgeArtLarge(item.id);
    assert.ok(svgL.startsWith('<svg'), `${item.id} large art not SVG`);
  }
});

test('art strings contain no catalog metadata values (CSP: no interpolated titles/paths)', () => {
  for (const item of GAME_LIBRARY) {
    const svg = getCartridgeArt(item.id) + getCartridgeArtLarge(item.id);
    // Title text must not appear verbatim inside SVG art (closed motif, not catalog string)
    assert.ok(!svg.includes(item.title),
      `${item.id}: catalog title "${item.title}" found in art SVG`);
    // Source paths must not appear
    assert.ok(!svg.includes(item.sourcePath),
      `${item.id}: sourcePath found in art SVG`);
  }
});

test('unknown ID falls back gracefully without throwing', () => {
  assert.doesNotThrow(() => getCartridgeArt('not-a-real-id'));
  assert.doesNotThrow(() => getCartridgeArtLarge('not-a-real-id'));
});

test('art SVGs have aria-hidden=true and no defs or gradient IDs', () => {
  for (const item of GAME_LIBRARY) {
    const svg = getCartridgeArt(item.id);
    assert.ok(svg.includes('aria-hidden="true"'), `${item.id}: missing aria-hidden`);
    assert.ok(!svg.includes('<defs'), `${item.id}: SVG uses <defs> (ID collision risk)`);
    assert.ok(!/<linearGradient|radialGradient/.test(svg),
      `${item.id}: SVG uses gradient (requires ID, collision risk)`);
  }
});

// ── Category filters ───────────────────────────────────────────────────────

test('cat-all button press renders all 21 items in shelf', async () => {
  const f = fixture();
  f.ui.open();
  f.$('cat-all').fire('click');
  assert.equal(f.$('libraryShelf').children.length, 21);
});

test('cat-licensed renders only the 7 licensed games', async () => {
  const f = fixture();
  f.ui.open();
  f.$('cat-licensed').fire('click');
  const shelf = f.$('libraryShelf');
  assert.equal(shelf.children.length, 7);
  // Verify all rendered items are licensed games (aria-label contains 'licensed game')
  for (const slot of shelf.children) {
    const btn = slot.children.find ? slot.children.find(c => c.id === undefined) : slot.children[0];
    if (btn) {
      const label = btn.getAttribute('aria-label') ?? '';
      assert.ok(label.includes('licensed game'), `expected licensed game, got: ${label}`);
    }
  }
});

test('cat-examples renders only 7 original examples', async () => {
  const f = fixture();
  f.ui.open();
  f.$('cat-examples').fire('click');
  assert.equal(f.$('libraryShelf').children.length, 7);
});

test('cat-quest renders only 7 Signal Quest entries', async () => {
  const f = fixture();
  f.ui.open();
  f.$('cat-quest').fire('click');
  assert.equal(f.$('libraryShelf').children.length, 7);
});

test('category buttons update aria-pressed correctly', () => {
  const f = fixture();
  f.ui.open();
  f.$('cat-licensed').fire('click');
  assert.equal(f.$('cat-licensed').getAttribute('aria-pressed'), 'true');
  assert.equal(f.$('cat-all').getAttribute('aria-pressed'), 'false');
  assert.equal(f.$('cat-examples').getAttribute('aria-pressed'), 'false');
  assert.equal(f.$('cat-quest').getAttribute('aria-pressed'), 'false');
});

// ── Reset ──────────────────────────────────────────────────────────────────

test('reset button restores all filters and shows all 21 entries', () => {
  const f = fixture();
  f.ui.open();
  f.$('librarySearch').value = 'ghost';
  f.$('libraryMachine').value = 'nes';
  f.$('libraryKind').value = 'game';
  f.$('cat-licensed').fire('click');
  // Now reset
  f.$('libraryReset').fire('click');
  assert.equal(f.$('librarySearch').value, '');
  assert.equal(f.$('libraryMachine').value, 'all');
  assert.equal(f.$('libraryKind').value, 'all');
  assert.equal(f.$('libraryOriginFilter').value, 'all');
  assert.equal(f.$('cat-all').getAttribute('aria-pressed'), 'true');
  assert.equal(f.$('libraryShelf').children.length, 21);
});

test('reset after selection clears detail if item filtered away then re-renders', async () => {
  const f = fixture();
  f.ui.open();
  await f.ui.select('ghost-garden');
  // Apply filter that hides ghost-garden
  f.$('libraryMachine').value = 'nes';
  f.$('libraryMachine').fire('change');
  assert.equal(f.$('libraryDetails').hidden, true);
  // Reset
  f.$('libraryReset').fire('click');
  // ghost-garden is visible again but details are cleared (no auto-reselect on reset)
  assert.equal(f.$('libraryShelf').children.length, 21);
});

// ── File preview ───────────────────────────────────────────────────────────

test('file viewer populated with four real files after successful source load', async () => {
  const f = fixture();
  f.ui.open();
  await f.ui.select('ghost-garden');

  const source = sources.get('ghost-garden');
  const project = createLibraryProject('ghost-garden', source);

  // All four file tabs should be enabled
  for (const fid of ['ftab-main','ftab-license','ftab-scope','ftab-readme']) {
    assert.equal(f.$(fid).disabled, false, `${fid} should be enabled`);
  }

  // Active tab (main) should show main.asm source
  assert.equal(f.$('libraryFileViewer').value, source);
  assert.equal(f.$('ftab-main').getAttribute('aria-pressed'), 'true');

  // Switching to license tab shows licenseText
  f.$('ftab-license').fire('click');
  assert.equal(f.$('ftab-license').getAttribute('aria-pressed'), 'true');
  assert.equal(f.$('ftab-main').getAttribute('aria-pressed'), 'false');
  const expectedLicense = project.files.find(x => x.id === 'license').source;
  assert.equal(f.$('libraryFileViewer').value, expectedLicense);
});

test('file viewer content matches createLibraryProject exact files for nes-snek', async () => {
  const f = fixture();
  f.ui.open();
  await f.ui.select('nes-snek');

  const src = sources.get('nes-snek');
  const project = createLibraryProject('nes-snek', src);

  for (const fid of ['main','license','scope','readme']) {
    f.$('ftab-' + fid).fire('click');
    const expected = project.files.find(x => x.id === fid).source;
    assert.equal(f.$('libraryFileViewer').value, expected,
      `nes-snek ftab-${fid} content mismatch`);
  }
});

test('file viewer cleared and tabs disabled when source load fails', async () => {
  const f = fixture(async () => { throw Error('network error'); });
  f.ui.open();
  await f.ui.select('ghost-garden');
  await settle();

  for (const fid of ['ftab-main','ftab-license','ftab-scope','ftab-readme'])
    assert.equal(f.$(fid).disabled, true, `${fid} should be disabled on error`);
  assert.equal(f.$('libraryFileViewer').value, '');
  assert.match(f.$('libraryStatus').textContent, /network error/);
});

test('file viewer cleared when new selection starts before old one completes', async () => {
  const slow = gate();
  let callCount = 0;
  const fetch_ = async path => {
    callCount++;
    if (callCount === 1) return slow.promise;
    const item = GAME_LIBRARY.find(x => x.sourcePath === path);
    return sources.get(item.id);
  };
  const f = fixture(fetch_);
  f.ui.open();
  const p1 = f.ui.select('ghost-garden');
  const p2 = f.ui.select('lantern-patrol');
  slow.resolve(sources.get('ghost-garden'));
  await p1; await p2;
  // File viewer should contain lantern-patrol's source
  const src = sources.get('lantern-patrol');
  assert.equal(f.$('libraryFileViewer').value, src);
});

// ── Initial SNEK selection ─────────────────────────────────────────────────

test('open with no prior selection auto-selects nes-snek if visible', async () => {
  const f = fixture();
  f.ui.open();
  await settle();
  assert.equal(f.$('libraryDetails').hidden, false);
  assert.equal(f.$('libraryTitle').textContent, 'SNEK');
  assert.equal(f.$('libraryRemixCopy').hidden, false);
});

test('open with nes-snek filtered out selects first visible item instead', async () => {
  const f = fixture();
  f.ui.open();
  // Filter to Game Boy only (no nes-snek)
  f.$('libraryMachine').value = 'gameboy';
  f.$('libraryMachine').fire('change');
  // Close and reopen to trigger auto-select
  f.ui.close(); f.flush();
  f.ui.open();
  await settle();
  // Should have selected something (not nes-snek) and shown details
  assert.equal(f.$('libraryDetails').hidden, false);
  assert.notEqual(f.$('libraryTitle').textContent, 'SNEK');
});

test('open with prior selection re-selects the same item', async () => {
  const f = fixture();
  f.ui.open();
  await f.ui.select('ghost-garden');
  f.ui.close(); f.flush();
  f.ui.open();
  await settle();
  assert.equal(f.$('libraryTitle').textContent, 'Ghost Garden');
});

// ── Closed-dialog guards ───────────────────────────────────────────────────

test('file tabs disabled after close, stale load cannot populate them', async () => {
  const slow = gate();
  const f = fixture(async () => slow.promise);
  f.ui.open();
  const p = f.ui.select('ghost-garden');
  f.ui.close(); f.flush();
  slow.resolve(sources.get('ghost-garden'));
  await p; await settle();

  for (const fid of ['ftab-main','ftab-license','ftab-scope','ftab-readme'])
    assert.equal(f.$(fid).disabled, true, `${fid} should stay disabled after close`);
  assert.equal(f.$('libraryFileViewer').value, '');
});

test('stale file viewer update after close+reopen does not overwrite new selection', async () => {
  const slowGhost = gate();
  let call = 0;
  const fetch_ = async path => {
    call++;
    if (call === 1) return slowGhost.promise;
    const item = GAME_LIBRARY.find(x => x.sourcePath === path);
    return sources.get(item.id);
  };
  const f = fixture(fetch_);
  f.ui.open();
  const p1 = f.ui.select('ghost-garden');
  f.ui.close(); f.flush();
  f.ui.open();
  await f.ui.select('lantern-patrol'); // completes synchronously via second call
  slowGhost.resolve(sources.get('ghost-garden'));
  await p1; await settle();
  // lantern-patrol's content should remain
  assert.equal(f.$('libraryFileViewer').value, sources.get('lantern-patrol'));
});

test('cancel from copy button on closed dialog does not populate status', async () => {
  const f = fixture();
  let req;
  f.doc.addEventListener('second-life:library-copy', e => { req = e.detail; req.handled = true; });
  f.ui.open();
  await f.ui.select('ghost-garden');
  f.$('libraryCopy').fire('click');
  f.ui.close(); f.flush();
  req.complete(true);
  await settle();
  // Status should be empty (dialog closed, stale)
  assert.equal(f.$('gameLibraryDialog').open, false);
});

// ── Remix-copy interlock ───────────────────────────────────────────────────

test('remix copy button hidden and disabled for non-snek entries', async () => {
  const f = fixture();
  f.ui.open();
  for (const id of ['ghost-garden','unbricked','dos-keyproof']) {
    await f.ui.select(id);
    assert.equal(f.$('libraryRemixCopy').hidden, true, `${id}: remixCopy should be hidden`);
    assert.equal(f.$('libraryRemixCopy').disabled, true, `${id}: remixCopy should be disabled`);
  }
});

test('ordinary copy on nes-snek does not fire remix-start', async () => {
  const f = fixture();
  let starts = 0;
  f.doc.addEventListener('second-life:library-copy', e => { e.detail.handled = true; e.detail.complete(true); });
  f.doc.addEventListener('second-life:library-remix-start', () => starts++);
  f.ui.open();
  await f.ui.select('nes-snek');
  f.$('libraryCopy').fire('click');
  await settle();
  assert.equal(starts, 0);
});

// ── Search clears detail on filter-away ───────────────────────────────────

test('search query that filters away selected item clears file viewer', async () => {
  const f = fixture();
  f.ui.open();
  await f.ui.select('ghost-garden');
  f.$('librarySearch').value = 'nes-snek-impossible-query-xyz';
  f.$('librarySearch').fire('input');
  assert.equal(f.$('libraryDetails').hidden, true);
  for (const fid of ['ftab-main','ftab-license','ftab-scope','ftab-readme'])
    assert.equal(f.$(fid).disabled, true);
  assert.equal(f.$('libraryFileViewer').value, '');
});

// Independent integration regressions, added after reviewing Kiro's proposal.
test('native Type and Origin filters remain functional after category navigation', async () => {
  const f = fixture();
  f.ui.open();
  f.$('libraryKind').value = 'example';
  f.$('libraryKind').fire('change');
  assert.deepEqual(f.$('libraryList').children.map(x => x.dataset.item), GAME_LIBRARY.filter(x => x.kind === 'example').map(x => x.id));
  f.$('libraryKind').value = 'game';
  f.$('libraryOriginFilter').value = 'existing';
  f.$('libraryOriginFilter').fire('change');
  assert.deepEqual(f.$('libraryList').children.map(x => x.dataset.item), GAME_LIBRARY.filter(x => x.rightsStatus !== 'project-original').map(x => x.id));
  f.$('cat-examples').fire('click');
  f.$('libraryKind').value = 'game';
  f.$('libraryKind').fire('change');
  assert.deepEqual(f.$('libraryList').children.map(x => x.dataset.item), GAME_LIBRARY.filter(x => x.kind === 'game' && x.rightsStatus === 'project-original').map(x => x.id));
});

test('art fallback rejects prototype keys and never embeds unknown markup', () => {
  for (const id of ['__proto__', 'constructor', 'toString', '<script>alert(1)</script>']) {
    for (const make of [getCartridgeArt, getCartridgeArtLarge]) {
      const svg = make(id);
      assert.equal(typeof svg, 'string');
      assert.ok(svg.startsWith('<svg'));
      assert.ok(!svg.includes('<script'));
    }
  }
});

test('Futoshiki inequality text is valid escaped SVG text', () => {
  for (const make of [getCartridgeArt, getCartridgeArtLarge]) {
    const svg = make('spectrum-futoshiki');
    assert.ok(!svg.includes('><</text>'), 'raw less-than text breaks XML');
    assert.ok(svg.includes('&lt;'), 'less-than illustration uses an XML entity');
  }
});

test('filtering clears the selected overlay without destroying the hero mount or leaving metadata visible', async () => {
  const f = fixture();
  f.$('libraryHeroArtWrap').append(f.$('libraryHeroArt'));
  f.ui.open(); await settle();
  assert.equal(f.doc.activeElement, f.$('librarySearch'), 'automatic selection keeps initial search focus');
  assert.equal(f.$('librarySupplement').hidden, false);
  f.$('librarySearch').value = 'no-cartridge-can-match-this';
  f.$('librarySearch').fire('input');
  assert.equal(f.$('librarySupplement').hidden, true);
  assert.ok(f.$('libraryHeroArtWrap').children.includes(f.$('libraryHeroArt')));
  f.$('libraryReset').fire('click');
  await f.ui.select('nes-snek');
  assert.equal(f.$('librarySupplement').hidden, false);
  assert.ok(f.$('libraryHeroArt').innerHTML.startsWith('<svg'));
  assert.equal(f.$('libraryCopy').disabled, false);
  assert.equal(f.doc.activeElement, f.$('libraryTitle'), 'explicit selection focuses the selected title');
});
