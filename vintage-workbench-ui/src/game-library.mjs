/**
 * game-library.mjs
 * Cartridge Club UI controller.
 * Public API: createGameLibrary({document, fetchSource}) → {open, close, select}
 * All metadata via textContent/value. SVG art via innerHTML on dedicated containers only.
 */
import {GAME_LIBRARY} from './game-library-catalog.mjs';
import {libraryItem, searchLibrary, verifyLibrarySource, createLibraryProject} from './game-library-core.mjs';
import {getCartridgeArt, getCartridgeArtLarge} from './game-library-art.mjs';
import {createFilterDisclosure} from './library-filter-disclosure.mjs';

export function createGameLibrary({
  document,
  fetchSource = async path => {
    const r = await fetch(path, {credentials: 'same-origin'});
    if (!r.ok) throw Error(`Source unavailable (${r.status}).`);
    return r.text();
  },
}) {
  const $ = id => document.getElementById(id);
  const dialog = $('gameLibraryDialog');

  let intent = 0, selected = null, source = null, projectFiles = null;
  let busy = false, opener = null, closeFocus = null, activeFileTab = 'main';
  const filterDisc = createFilterDisclosure({document, dialogEl: dialog});

  function setText(idOrEl, v) {
    const el = typeof idOrEl === 'string' ? $(idOrEl) : idOrEl;
    if (el) el.textContent = String(v ?? '');
  }
  function setArt(id, svg) {
    const el = $(id);
    if (el) el.innerHTML = svg;
  }

  // ── Category definitions ───────────────────────────────────────────────
  const CATEGORIES = [
    {id: 'cat-all',      label: 'Library',           filter: {kind: 'all',     origin: 'all',      prefix: null}},
    {id: 'cat-licensed', label: 'Licensed games',    filter: {kind: 'game',    origin: 'existing', prefix: null}},
    {id: 'cat-examples', label: 'Original examples', filter: {kind: 'example', origin: 'original', prefix: null}},
    {id: 'cat-quest',    label: 'Signal Quest',      filter: {kind: 'game',    origin: 'original', prefix: null}},
  ];
  let activeCatId = 'cat-all';

  // Valid select IDs and their allowed values — unknown IDs are rejected.
  const SELECT_ALLOWED = {
    'libraryKind':         new Set(['all', 'game', 'example']),
    'libraryOriginFilter': new Set(['all', 'existing', 'original']),
  };

  function activeCatFilter() {
    return CATEGORIES.find(c => c.id === activeCatId)?.filter ?? {kind: 'all', origin: 'all', prefix: null};
  }

  /**
   * getActiveItems — reads kind/origin from the native <select> values directly.
   * Category buttons set those selects when clicked; manual select changes update
   * or clear the active category pressed state consistently.
   * No title-prefix filter: Signal Quest items are identified by kind+origin alone.
   */
  function getActiveItems() {
    // Read actual select values; validate before use
    const kindEl   = $('libraryKind');
    const originEl = $('libraryOriginFilter');
    const rawKind   = kindEl?.value   ?? 'all';
    const rawOrigin = originEl?.value ?? 'all';
    const kind   = SELECT_ALLOWED['libraryKind'].has(rawKind)   ? rawKind   : 'all';
    const origin = SELECT_ALLOWED['libraryOriginFilter'].has(rawOrigin) ? rawOrigin : 'all';

    return searchLibrary({
      query:     $('librarySearch').value,
      machineId: $('libraryMachine').value,
      kind,
      origin,
    });
  }

  // ── Cancel/close ───────────────────────────────────────────────────────
  function cancel() {
    intent++;
    busy = false;
    $('libraryCopy').disabled = true;
    const rb = $('libraryRemixCopy');
    if (rb) rb.disabled = true;
  }
  function close() { cancel(); dialog.close(); }
  function restoreFocus() {
    if (dialog.open) return;
    cancel();
    filterDisc.teardown();
    (closeFocus || opener)?.focus();
    closeFocus = null;
  }

  // ── File viewer ────────────────────────────────────────────────────────
  const FILE_TABS = ['main', 'license', 'scope', 'readme'];
  const TAB_EL = id => $('ftab-' + id);

  function clearFileViewer() {
    projectFiles = null;
    activeFileTab = 'main';
    for (const fid of FILE_TABS) {
      const el = TAB_EL(fid);
      if (el) { el.disabled = true; el.setAttribute('aria-pressed', 'false'); }
    }
    const v = $('libraryFileViewer');
    if (v) v.value = '';
    setText('libraryFileViewerLabel', 'Select a cartridge to load files.');
  }

  function populateFileViewer(files) {
    projectFiles = files;
    for (const fid of FILE_TABS) {
      const el = TAB_EL(fid);
      if (el) {
        const found = files.find(f => f.id === fid);
        el.disabled = !found;
        el.setAttribute('aria-pressed', (fid === activeFileTab && found) ? 'true' : 'false');
      }
    }
    showFileTab(activeFileTab);
  }

  function showFileTab(fid) {
    if (!projectFiles) return;
    activeFileTab = fid;
    for (const tid of FILE_TABS) {
      const el = TAB_EL(tid);
      if (el) el.setAttribute('aria-pressed', tid === fid ? 'true' : 'false');
    }
    const entry = projectFiles.find(f => f.id === fid);
    const v = $('libraryFileViewer');
    if (v) v.value = entry ? entry.source : '';
    setText('libraryFileViewerLabel', entry ? entry.path + ' — read only' : '—');
  }

  /**
   * Inject a positioned title overlay div over a cartridge button.
   * Title text is set via textContent — never innerHTML from catalog data.
   * @param {HTMLElement} btn   The .cartridge-btn element
   * @param {string}      title Catalog title string (plain text)
   * @param {boolean}     large Whether to use hero overlay class
   */
  function injectTitleOverlay(btn, title, large = false) {
    const wrap = document.createElement('div');
    wrap.className = large ? 'cartridge-hero-title-overlay' : 'cartridge-title-overlay';
    wrap.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = title; // safe: textContent, never innerHTML
    wrap.append(span);
    btn.append(wrap);
  }

  // ── Count active non-default filters (for disclosure badge) ────────────
  function countActiveFilters() {
    const search = $('librarySearch')?.value ?? '';
    const machine = $('libraryMachine')?.value ?? 'all';
    const kind = $('libraryKind')?.value ?? 'all';
    const origin = $('libraryOriginFilter')?.value ?? 'all';
    return (search.trim().length > 0 ? 1 : 0) +
           (machine !== 'all' ? 1 : 0) +
           (kind !== 'all' ? 1 : 0) +
           (origin !== 'all' ? 1 : 0);
  }

  // ── Render ─────────────────────────────────────────────────────────────
  function render() {
    const items = getActiveItems();
    setText('libraryCount', `${items.length} of ${GAME_LIBRARY.length} entries`);
    // Update shelf count badge (narrow shelf heading)
    const shelfCount = $('glShelfCount');
    if (shelfCount) shelfCount.textContent = `${items.length} of ${GAME_LIBRARY.length} entries`;
    const emptyEl = $('libraryEmpty');
    if (emptyEl) emptyEl.hidden = items.length > 0;
    // Update disclosure badge and no-results clear
    filterDisc.updateBadge(countActiveFilters(), items.length);

    // Hidden category buttons (aria-hidden nav, tabindex=-1) — keep aria-pressed in sync
    for (const cat of CATEGORIES) {
      const btn = $(cat.id);
      if (btn) btn.setAttribute('aria-pressed', cat.id === activeCatId ? 'true' : 'false');
    }

    // Visible rail buttons — sync aria-pressed and update counts
    const railBtns = dialog.querySelectorAll('.library-cat-rail-btn[data-cat]');
    for (const rb of railBtns) {
      const catId = rb.dataset.cat;
      rb.setAttribute('aria-pressed', catId === activeCatId ? 'true' : 'false');
      // Count for this category
      const catDef = CATEGORIES.find(c => c.id === catId);
      if (catDef) {
        const countEl = rb.querySelector('[data-rail-count]');
        if (countEl) {
          // Temporarily set selects to cat filter values, count, then restore
          const kindEl   = $('libraryKind');
          const originEl = $('libraryOriginFilter');
          const prevKind   = kindEl?.value;
          const prevOrigin = originEl?.value;
          if (kindEl)   kindEl.value   = catDef.filter.kind;
          if (originEl) originEl.value = catDef.filter.origin;
          const catItems = searchLibrary({
            query: '', machineId: 'all',
            kind:   catDef.filter.kind,
            origin: catDef.filter.origin,
          });
          countEl.textContent = String(catItems.length);
          if (kindEl)   kindEl.value   = prevKind;
          if (originEl) originEl.value = prevOrigin;
        }
      }
    }

    // Shelf — single instance, full-width
    const shelf = $('libraryShelf');
    if (shelf) {
      shelf.replaceChildren();
      for (const item of items) {
        const slot = document.createElement('div');
        slot.className = 'cartridge-slot';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cartridge-btn';
        btn.dataset.item = item.id;
        btn.setAttribute('aria-pressed', String(selected === item.id));
        btn.setAttribute('aria-label', item.title + ', ' + item.machine);
        btn.innerHTML = getCartridgeArt(item.id);
        // Title overlay: textContent only, no unescaped catalog data in HTML
        injectTitleOverlay(btn, item.title, false);
        btn.addEventListener('click', () => select(item.id));

        const tl = document.createElement('span');
        tl.className = 'cartridge-slot-title';
        tl.setAttribute('aria-hidden', 'true');
        tl.textContent = item.title;

        const sl = document.createElement('span');
        sl.className = 'cartridge-slot-system';
        sl.setAttribute('aria-hidden', 'true');
        sl.textContent = item.machine;

        slot.append(btn, tl, sl);
        shelf.append(slot);
      }
    }

    // Left-rail list
    const list = $('libraryList');
    if (list) {
      list.replaceChildren();
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'library-card';
        btn.dataset.item = item.id;
        btn.setAttribute('aria-pressed', String(selected === item.id));
        btn.setAttribute('aria-label',
          item.title + ', ' + item.machine + ', ' +
          (item.rightsStatus === 'project-original'
            ? (item.kind === 'game' ? 'original quest' : 'original example')
            : 'licensed game'));

        const thumb = document.createElement('span');
        thumb.className = 'card-thumb';
        thumb.setAttribute('aria-hidden', 'true');
        thumb.innerHTML = getCartridgeArt(item.id);

        const wrap = document.createElement('span');
        wrap.className = 'card-text';

        const ct = document.createElement('span');
        ct.className = 'card-title';
        ct.textContent = item.title;

        const cm = document.createElement('span');
        cm.className = 'card-meta';
        cm.textContent = item.machine + ' · ' + (
          item.rightsStatus === 'project-original'
            ? (item.kind === 'game' ? 'Quest' : 'Example')
            : 'Licensed');

        wrap.append(ct, cm);
        btn.append(thumb, wrap);
        btn.addEventListener('click', () => select(item.id));
        list.append(btn);
      }
    }

    // Clear details if selected item filtered away
    if (selected && !items.some(x => x.id === selected)) {
      cancel();
      selected = null; source = null; projectFiles = null;
      const d = $('libraryDetails');
      if (d) d.hidden = true;
      const supplement = $('librarySupplement');
      if (supplement) supplement.hidden = true;
      const ns = $('libraryNoSelection');
      if (ns) ns.hidden = false;
      clearFileViewer();
      setText('libraryStatus', '');
      // Also clear the hero art overlay so stale art isn't visible
      const heroWrap = $('libraryHeroArtWrap');
      if (heroWrap) heroWrap.querySelector('.cartridge-hero-title-overlay')?.remove();
      setArt('libraryHeroArt', '');
    }
  }

  // ── Select ─────────────────────────────────────────────────────────────
  async function select(id, {focus = true} = {}) {
    cancel();
    const current = ++intent;
    selected = id; source = null; projectFiles = null;

    // Guard: reject unknown ids (not in catalogue own-property lookup)
    let item;
    try { item = libraryItem(id); } catch (_) { return; }

    render();

    const detailsEl = $('libraryDetails');
    const noSel = $('libraryNoSelection');
    if (detailsEl) detailsEl.hidden = false;
    const supplement = $('librarySupplement');
    if (supplement) supplement.hidden = false;
    if (noSel) noSel.hidden = true;

    const remixBtn = $('libraryRemixCopy');
    if (remixBtn) { remixBtn.hidden = id !== 'nes-snek'; remixBtn.disabled = true; }

    // Render large hero art then inject title overlay (textContent, never innerHTML)
    setArt('libraryHeroArt', getCartridgeArtLarge(id));
    // Remove any previous overlay from the wrap container
    const heroWrap = $('libraryHeroArtWrap');
    if (heroWrap) {
      const prev = heroWrap.querySelector('.cartridge-hero-title-overlay');
      if (prev) prev.remove();
      // The art div itself is inside heroWrap; append overlay as sibling
      const overlayBtn = document.createElement('div');
      overlayBtn.className = 'cartridge-hero-title-overlay';
      overlayBtn.setAttribute('aria-hidden', 'true');
      const overlaySpan = document.createElement('span');
      overlaySpan.textContent = item.title; // safe textContent
      overlayBtn.append(overlaySpan);
      heroWrap.append(overlayBtn);
    }

    setText('libraryTitle', item.title);
    setText('libraryTarget', item.machine + ' · ' + item.language);
    setText('libraryDescription', item.description);
    setText('libraryRightsSummary',
      (item.rightsStatus === 'project-original' ? 'Original · ' : 'Licensed · ') +
      item.sourceLicense.split(';')[0].trim());
    setText('libraryControls',    item.controls    ?? '');
    setText('libraryRecipe',      item.recipe      ?? '');
    setText('libraryVerification',item.verification ?? '');
    setText('libraryLimits',      item.limits      ?? '');
    setText('libraryRights',
      'Source: ' + item.sourceLicense + '. Assets: ' + item.assetLicense + '.');
    setText('libraryOrigin',
      item.origin + '. ' + item.author +
      (item.upstreamURL
        ? '\nUpstream: ' + item.upstreamURL + '\nRevision: ' + item.upstreamRevision
        : ''));
    setText('libraryChange',
      item.change.explanation +
      '\n\nFrom:\n' + item.change.fromText +
      '\n\nTo:\n' + item.change.toText);
    setText('libraryHash',
      'Catalog revision ' + (item.revision ?? '—') + ' · SHA-256 ' + item.sourceSha256);

    const srcEl = $('librarySource');
    if (srcEl) srcEl.value = '';
    clearFileViewer();

    const titleEl = $('libraryTitle');
    if (titleEl && focus) titleEl.focus();

    setText('libraryStatus', 'Loading and checking the pinned local source…');

    try {
      const loaded = await fetchSource(item.sourcePath);
      await verifyLibrarySource(id, loaded);
      if (current !== intent || !dialog.open) return;

      source = loaded;
      const srcEl2 = $('librarySource');
      if (srcEl2) srcEl2.value = source;

      const project = createLibraryProject(id, source);
      if (current !== intent || !dialog.open) return;

      populateFileViewer(project.files);

      $('libraryCopy').disabled = false;
      const rb2 = $('libraryRemixCopy');
      if (rb2) rb2.disabled = id !== 'nes-snek';

      setText('libraryStatus', 'Source ready. Read it or open your own editable copy.');
    } catch (error) {
      if (current === intent && dialog.open) {
        setText('libraryStatus', error.message);
        clearFileViewer();
      }
    }
  }

  // ── Open ───────────────────────────────────────────────────────────────
  function open() {
    if (dialog.open) return;
    opener = document.activeElement;
    closeFocus = null;
    document.dispatchEvent(new CustomEvent('second-life:library-open'));
    render();
    dialog.showModal();
    // Setup narrow disclosure after showModal so dialog has layout width
    filterDisc.setup();
    $('librarySearch').focus();
    if (selected) {
      select(selected, {focus: false});
    } else {
      const items = getActiveItems();
      const snek = items.find(x => x.id === 'nes-snek');
      if (snek) select('nes-snek', {focus: false});
      else if (items.length > 0) select(items[0].id, {focus: false});
    }
  }

  // ── Copy ───────────────────────────────────────────────────────────────
  async function copy(guided = false) {
    if (busy || source === null || !selected || (guided && selected !== 'nes-snek')) return;
    busy = true;
    const current = ++intent;
    $('libraryCopy').disabled = true;
    const rb = $('libraryRemixCopy');
    if (rb) rb.disabled = true;
    setText('libraryStatus', 'Preparing your separate copy…');

    try {
      const item = libraryItem(selected);
      const verifiedSource = source;
      const project = createLibraryProject(selected, source);

      const result = await new Promise((resolve, reject) => {
        const detail = {
          project,
          stillCurrent: () => current === intent && dialog.open,
          handled: false,
          complete: resolve,
          fail: reject,
        };
        document.dispatchEvent(new CustomEvent('second-life:library-copy', {detail}));
        if (!detail.handled)
          reject(Error('The workbench is not ready. Close the library and try again.'));
      });

      if (current !== intent || !dialog.open) return;

      if (result === true) {
        closeFocus = $(guided ? 'remixAction' : 'source');
        dialog.close();
        if (guided) {
          document.dispatchEvent(new CustomEvent('second-life:library-remix-start', {
            detail: {item, source: verifiedSource},
          }));
        }
      } else {
        setText('libraryStatus', 'Nothing changed. Your current work is still open.');
      }
    } catch (error) {
      if (current === intent && dialog.open) setText('libraryStatus', error.message);
    } finally {
      if (current === intent) {
        busy = false;
        $('libraryCopy').disabled = source === null;
        const rb2 = $('libraryRemixCopy');
        if (rb2) rb2.disabled = source === null || selected !== 'nes-snek';
      }
    }
  }

  // ── Bootstrap ──────────────────────────────────────────────────────────
  const seen = new Set();
  for (const item of GAME_LIBRARY) {
    if (!seen.has(item.machineId)) {
      seen.add(item.machineId);
      const opt = document.createElement('option');
      opt.value = item.machineId;
      opt.textContent = item.machine;
      $('libraryMachine').append(opt);
    }
  }

  // Compute counts from catalog at startup; never hardcode
  const existing = GAME_LIBRARY.filter(x => x.rightsStatus !== 'project-original');
  const originals = GAME_LIBRARY.filter(x => x.rightsStatus === 'project-original' && x.kind === 'example');
  const quests    = GAME_LIBRARY.filter(x => x.rightsStatus === 'project-original' && x.kind === 'game');
  const systems   = new Set(existing.map(x => x.machine));
  setText('libraryCoverage',
    `${existing.length} existing licensed games across ${systems.size} device${systems.size !== 1 ? 's' : ''}` +
    (systems.size ? ': ' + [...systems].join(', ') : '') +
    `. ${originals.length} original example${originals.length !== 1 ? 's' : ''} and ${quests.length} native Signal Quest version${quests.length !== 1 ? 's' : ''} cover all devices.` +
    ' More existing titles need their own rights and build checks.');

  // ── Wire events ────────────────────────────────────────────────────────
  $('librarySearch').addEventListener('input', render);
  $('libraryMachine').addEventListener('change', render);
  $('libraryKind').addEventListener('change', syncCatFromSelects);
  $('libraryOriginFilter').addEventListener('change', syncCatFromSelects);

  const resetBtn = $('libraryReset');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      $('librarySearch').value = '';
      $('libraryMachine').value = 'all';
      $('libraryKind').value = 'all';
      $('libraryOriginFilter').value = 'all';
      activeCatId = 'cat-all';
      render();
    });
  }

  // Hidden chip buttons (aria-hidden nav) — click syncs state and delegates to rail
  for (const cat of CATEGORIES) {
    const btn = $(cat.id);
    if (btn) {
      btn.addEventListener('click', () => {
        activeCatId = cat.id;
        const f = cat.filter;
        const kindEl   = $('libraryKind');
        const originEl = $('libraryOriginFilter');
        if (kindEl)   kindEl.value   = f.kind;
        if (originEl) originEl.value = f.origin;
        render();
      });
    }
  }

  // Visible rail buttons — drive category state + sync hidden selects
  const railBtnsAll = dialog.querySelectorAll('.library-cat-rail-btn[data-cat]');
  for (const rb of railBtnsAll) {
    rb.addEventListener('click', () => {
      const catId = rb.dataset.cat;
      const catDef = CATEGORIES.find(c => c.id === catId);
      if (!catDef) return;
      activeCatId = catId;
      const kindEl   = $('libraryKind');
      const originEl = $('libraryOriginFilter');
      if (kindEl)   kindEl.value   = catDef.filter.kind;
      if (originEl) originEl.value = catDef.filter.origin;
      render();
    });
  }

  // Manual select changes: update or clear active category pressed state consistently
  function syncCatFromSelects() {
    const kindEl   = $('libraryKind');
    const originEl = $('libraryOriginFilter');
    const kind   = kindEl?.value   ?? 'all';
    const origin = originEl?.value ?? 'all';
    // Find a category that exactly matches the current select values
    const match = CATEGORIES.find(c => c.filter.kind === kind && c.filter.origin === origin);
    activeCatId = match ? match.id : null;
    render();
  }

  // Re-wire the existing change listeners to also sync category state
  // (the original $(...).addEventListener('change', render) calls remain below
  //  but we replace them with syncCatFromSelects which calls render internally)

  for (const fid of FILE_TABS) {
    const el = TAB_EL(fid);
    if (el) el.addEventListener('click', () => showFileTab(fid));
  }

  $('libraryOpen').addEventListener('click', open);
  $('libraryClose').addEventListener('click', close);
  $('libraryCopy').addEventListener('click', () => copy(false));
  const remixCopyBtn = $('libraryRemixCopy');
  if (remixCopyBtn) remixCopyBtn.addEventListener('click', () => copy(true));

  $('libraryRemixStart').addEventListener('click', () => {
    $('librarySearch').value = '';
    const kindEl   = $('libraryKind');
    const originEl = $('libraryOriginFilter');
    const machineEl = $('libraryMachine');
    if (machineEl) machineEl.value = 'all';
    if (kindEl)    kindEl.value    = 'all';
    if (originEl)  originEl.value  = 'all';
    activeCatId = 'cat-all';
    select('nes-snek');
  });

  dialog.addEventListener('close', restoreFocus);
  dialog.addEventListener('cancel', cancel);

  return Object.freeze({open, close, select});
}

if (typeof document !== 'undefined' && document.getElementById('gameLibraryDialog'))
  createGameLibrary({document});
