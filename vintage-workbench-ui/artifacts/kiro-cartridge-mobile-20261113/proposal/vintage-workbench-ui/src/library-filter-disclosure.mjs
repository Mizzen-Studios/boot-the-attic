/**
 * library-filter-disclosure.mjs
 * Manages the narrow (<= 640px) Search + Filters disclosure layout.
 *
 * Responsibilities:
 *  - Watch dialog/container width via ResizeObserver (matchMedia fallback).
 *  - On narrow: inject .gl-filter-row (Search label + <details> disclosure)
 *    before .library-body's first child; move Device/Type/Origin/Reset
 *    label+control nodes into .gl-filters-panel inside the disclosure.
 *  - On wide: restore all moved nodes to .library-filters; remove injected row.
 *  - Update summary active-filter badge whenever filters change.
 *  - Expose updateBadge() for game-library.mjs to call after render().
 *  - Never clone controls; always move single live nodes.
 *  - On resize from narrow→wide: if focus is inside closed disclosure, move
 *    focus to Search. On resize from wide→narrow: no automatic focus change.
 *  - On dialog close: if narrow, return moved nodes to .library-filters (so
 *    state is clean for next open), close disclosure silently.
 *
 * Usage:
 *   import {createFilterDisclosure} from './library-filter-disclosure.mjs';
 *   const disc = createFilterDisclosure({document, dialogEl});
 *   // After each render():
 *   disc.updateBadge(activeFilterCount);
 *   // On dialog close:
 *   disc.teardown();
 *   // On dialog open (after teardown or first open):
 *   disc.setup();
 */

const NARROW_PX = 640;

export function createFilterDisclosure({document, dialogEl}) {
  // Elements we expect to find; validated in setup()
  let filtersGrid = null;   // .library-filters
  let bodyEl = null;        // .library-body
  let searchLabel = null;   // first <label> in .library-filters (wraps #librarySearch)
  let deviceLabel = null;   // Device label+select
  let typeLabel = null;     // Type label+select
  let originLabel = null;   // Origin label+select
  let resetBtn = null;      // #libraryReset

  // Injected DOM nodes
  let filterRow = null;     // .gl-filter-row
  let disc = null;          // <details class="gl-filters-disc">
  let panel = null;         // .gl-filters-panel inside disc
  let badge = null;         // .gl-active-badge span
  let noResultsClear = null;// .gl-no-results-clear div

  let isNarrow = false;
  let observer = null;
  let mmql = null;

  // ── Build the compact filter row DOM ─────────────────────────────────
  function buildFilterRow() {
    filterRow = document.createElement('div');
    filterRow.className = 'gl-filter-row';

    // Search label slot (will hold the moved search label)
    const searchSlot = document.createElement('div');
    searchSlot.className = 'gl-search-label';
    filterRow.append(searchSlot);

    // <details> disclosure
    disc = document.createElement('details');
    disc.className = 'gl-filters-disc';

    const summary = document.createElement('summary');
    summary.setAttribute('aria-label', 'More filters');

    const summaryText = document.createElement('span');
    summaryText.textContent = 'Filters';

    badge = document.createElement('span');
    badge.className = 'gl-active-badge';
    badge.setAttribute('aria-label', '0 active filters');
    badge.setAttribute('hidden', '');
    badge.setAttribute('aria-hidden', 'true');

    summary.append(summaryText, badge);
    disc.append(summary);

    panel = document.createElement('div');
    panel.className = 'gl-filters-panel';
    disc.append(panel);

    // No-results clear (injected into body, shown when items === 0)
    noResultsClear = document.createElement('div');
    noResultsClear.className = 'gl-no-results-clear';
    noResultsClear.setAttribute('role', 'status');
    noResultsClear.setAttribute('aria-live', 'polite');
    const noResultsMsg = document.createElement('span');
    noResultsMsg.textContent = 'No games match.';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.textContent = 'Clear filters';
    // clearBtn click delegates to #libraryReset
    clearBtn.addEventListener('click', () => {
      const reset = dialogEl.querySelector('#libraryReset');
      if (reset) reset.click();
    });
    noResultsClear.append(noResultsMsg, clearBtn);

    filterRow.append(disc);
    return {filterRow, searchSlot};
  }

  // ── Activate narrow layout ────────────────────────────────────────────
  function activateNarrow() {
    if (isNarrow) return;
    isNarrow = true;

    if (!filtersGrid || !bodyEl) return;

    const {filterRow: row, searchSlot} = buildFilterRow();

    // Move search label into searchSlot
    if (searchLabel && searchLabel.parentNode === filtersGrid) {
      searchSlot.append(searchLabel);
    }

    // Move Device, Type, Origin labels into panel
    for (const lbl of [deviceLabel, typeLabel, originLabel]) {
      if (lbl && lbl.parentNode === filtersGrid) {
        panel.append(lbl);
      }
    }

    // Move Reset button into panel
    if (resetBtn && resetBtn.parentNode === filtersGrid) {
      panel.append(resetBtn);
    }

    // Insert filter row before first child of body
    bodyEl.insertBefore(row, bodyEl.firstChild);

    // Insert no-results clear after filter row
    bodyEl.insertBefore(noResultsClear, row.nextSibling);

    // Close any open disc on initial narrow activation
    disc.removeAttribute('open');
  }

  // ── Deactivate narrow layout (restore wide) ───────────────────────────
  function deactivateNarrow() {
    if (!isNarrow) return;
    isNarrow = false;

    if (!filtersGrid || !bodyEl) return;

    // If focus is inside the closed disclosure, move it to Search
    if (disc && !disc.open) {
      const focused = document.activeElement;
      if (focused && disc.contains && disc.contains(focused)) {
        const search = dialogEl.querySelector('#librarySearch');
        if (search) search.focus();
      }
    }

    // Return search label to filtersGrid (as first child)
    if (searchLabel && filterRow) {
      filtersGrid.insertBefore(searchLabel, filtersGrid.firstChild);
    }

    // Return Device, Type, Origin to filtersGrid
    for (const lbl of [deviceLabel, typeLabel, originLabel]) {
      if (lbl) {
        // Insert before reset button if present, else append
        const existingReset = filtersGrid.querySelector('.library-reset-btn');
        if (existingReset) {
          filtersGrid.insertBefore(lbl, existingReset);
        } else {
          filtersGrid.append(lbl);
        }
      }
    }

    // Return reset button to filtersGrid
    if (resetBtn) {
      filtersGrid.append(resetBtn);
    }

    // Remove injected row and no-results clear from body
    if (filterRow && filterRow.parentNode === bodyEl) {
      bodyEl.removeChild(filterRow);
    }
    if (noResultsClear && noResultsClear.parentNode === bodyEl) {
      bodyEl.removeChild(noResultsClear);
    }

    filterRow = null;
    disc = null;
    panel = null;
    badge = null;
    noResultsClear = null;
  }

  // ── Measure dialog width ──────────────────────────────────────────────
  function checkWidth(width) {
    if (width <= NARROW_PX) {
      activateNarrow();
    } else {
      deactivateNarrow();
    }
  }

  // ── ResizeObserver callback ───────────────────────────────────────────
  function onResize(entries) {
    for (const entry of entries) {
      const w = entry.contentBoxSize
        ? entry.contentBoxSize[0].inlineSize
        : entry.contentRect.width;
      checkWidth(w);
    }
  }

  // ── Public: setup (call on dialog open) ──────────────────────────────
  function setup() {
    filtersGrid = dialogEl.querySelector('.library-filters');
    bodyEl      = dialogEl.querySelector('.library-body');
    if (!filtersGrid || !bodyEl) return;

    // Collect the four label children of filtersGrid in order
    const labels = Array.from(filtersGrid.querySelectorAll('label'));
    searchLabel = labels[0] ?? null; // Search
    deviceLabel = labels[1] ?? null; // Device
    typeLabel   = labels[2] ?? null; // Type
    originLabel = labels[3] ?? null; // Origin
    resetBtn    = filtersGrid.querySelector('.library-reset-btn');

    // Measure current width immediately
    const initialWidth = dialogEl.getBoundingClientRect
      ? dialogEl.getBoundingClientRect().width
      : (dialogEl.offsetWidth || window.innerWidth);
    checkWidth(initialWidth);

    // ResizeObserver on dialog element
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize);
      observer.observe(dialogEl);
    } else {
      // matchMedia fallback
      mmql = window.matchMedia(`(max-width: ${NARROW_PX}px)`);
      const handler = e => checkWidth(e.matches ? 0 : NARROW_PX + 1);
      mmql.addEventListener('change', handler);
      mmql._glHandler = handler;
    }
  }

  // ── Public: teardown (call on dialog close) ───────────────────────────
  function teardown() {
    if (observer) { observer.disconnect(); observer = null; }
    if (mmql) {
      if (mmql._glHandler) mmql.removeEventListener('change', mmql._glHandler);
      mmql = null;
    }
    deactivateNarrow();
    // Reset collected refs
    filtersGrid = deviceLabel = typeLabel = originLabel = resetBtn = null;
    searchLabel = bodyEl = null;
  }

  // ── Public: updateBadge ───────────────────────────────────────────────
  /**
   * Update the active-filter badge on the disclosure summary.
   * Call after every render() with the count of non-default filter values.
   * Also controls the no-results clear visibility.
   * @param {number} activeCount  Number of active non-default filters
   * @param {number} itemCount    Number of items currently shown
   */
  function updateBadge(activeCount, itemCount) {
    if (!badge) return;
    if (activeCount > 0) {
      badge.textContent = String(activeCount);
      badge.setAttribute('aria-label', `${activeCount} active filter${activeCount !== 1 ? 's' : ''}`);
      badge.removeAttribute('hidden');
    } else {
      badge.setAttribute('hidden', '');
    }
    // No-results clear: show outside panel when narrow and zero items
    if (noResultsClear) {
      noResultsClear.style.display = (isNarrow && itemCount === 0) ? 'flex' : 'none';
    }
  }

  // ── Public: closePanel ────────────────────────────────────────────────
  /**
   * Close the disclosure panel (e.g. when user picks a category inside it).
   */
  function closePanel() {
    if (disc) disc.removeAttribute('open');
  }

  return Object.freeze({setup, teardown, updateBadge, closePanel});
}
