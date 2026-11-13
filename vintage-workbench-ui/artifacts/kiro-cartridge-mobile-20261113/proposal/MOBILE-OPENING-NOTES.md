# Mobile Opening – Implementation Notes

## Problem
At 390×378 (200% zoom equivalent), the opening screen shows ~489px of filter
controls before the shelf. No cartridge artwork is visible without scrolling.

## Approach
A small `library-filter-disclosure.mjs` helper manages DOM reparenting of the
four filter controls. On dialog widths ≤ 640px it:
- Injects a single `.gl-filter-row` div before the body's first child
- Moves the Search label into a `.gl-search-label` slot inside that row
- Moves Device, Type, Origin labels and Reset into a `<details>` panel
- Watches width via ResizeObserver (matchMedia fallback)
- On teardown (dialog close) restores all nodes to `.library-filters`

The CSS hides `.library-filters` and `.library-count-bar` on narrow, shows the
injected row, hides `.library-left-rail`, and tightens shelf top spacing.

Expected narrow DOM stack height at 390px wide (not browser-confirmed):
- Header ~52px (14px padding + h2 + eyebrow)
- Body top padding ~14px
- Search + Filters toggle row ~44px
- Shelf section top ~16px (margin 6px + padding 10px)
- Shelf heading row ~20px
- **Shelf starts ~146px from body top, ~~198px from dialog top**

This comfortably targets the ≤ y230 goal, though actual render depends on
font metrics, system-ui size, and scroll behavior the test suite cannot verify.

## Controls: single live instances
No controls are cloned. `library-filter-disclosure.mjs` moves existing DOM
nodes using `insertBefore` / `append`. IDs, event listeners, and values are
fully preserved. The existing hidden `.library-categories` nav buttons and
`#libraryList` are unaffected.

## Active filter state
`countActiveFilters()` in `game-library.mjs` reads live select/input values and
returns a count. `filterDisc.updateBadge(count, itemCount)` updates the
disclosure summary badge. Category selection sets the underlying selects
(existing behavior), so the badge reflects their state automatically.

## No-results recovery
When `itemCount === 0` and narrow, `.gl-no-results-clear` (injected into body,
outside the closed disclosure) is shown with a "Clear filters" button that
delegates to `#libraryReset` via `.click()`. This is always reachable without
opening the disclosure panel.

## Focus safety
- Initial open: `$('librarySearch').focus()` unchanged — search is in the
  visible row, so focus lands on a visible control.
- Narrow→wide resize: if `document.activeElement` is inside the (now-removed)
  disclosure, focus is moved to `#librarySearch`.
- Resizing never changes filter values or clears selection.
- Teardown on close restores nodes before focus restoration in `restoreFocus()`.

## Desktop unchanged
All CSS is scoped to `@container gl (max-width: 640px)` with `@media` fallbacks.
The `.library-filters` grid, left rail, layout, hero, source panel, and all
desktop behavior are entirely unaffected.

## Limitations and what is not verified
- **Pixel geometry is not browser-confirmed.** The y230 target is a calculated
  estimate based on padding/font-size values; a real browser render at 200% zoom
  with actual system-ui metrics may differ.
- The ResizeObserver stub in tests fires synchronously; real browsers fire
  asynchronously after layout. Focus safety in the resize path is tested
  structurally but not against a real layout engine.
- The matchMedia fallback path is not exercised by the test suite (only
  ResizeObserver path). Manual verification needed on browsers without RO.
- Container queries require a supporting browser; the `@media` fallback uses
  viewport width, not dialog width, which may differ if the dialog is not full-
  width.
- The `insertBefore` ordering on wide restore preserves relative label order
  but does not guarantee the exact original DOM index if the HTML is modified.

## Verification steps
1. Apply patch. Run `node --test vintage-workbench-ui/tests/test_library_mobile_opening.mjs`.
2. Open the dialog in a Chromium/Firefox DevTools mobile emulator at 390×844,
   200% zoom (effective ~390×422 CSS px for the dialog).
3. Confirm: Search field and "Filters" toggle visible immediately. Shelf with
   cartridge artwork visible without scrolling. First cartridge slot starts at
   or before ~230px from dialog top.
4. Open "Filters" disclosure: Device, Type, Origin selects and Reset present,
   functional, IDs intact. Category rail buttons in left rail absent (hidden).
5. Apply a Device filter. Close disclosure. Badge shows "1". Apply a search.
   Badge shows "2". Reset clears both. Badge hides.
6. Filter to no results. Confirm "No games match. Clear filters" button appears
   outside the closed disclosure. Click it — all filters clear.
7. Resize to 900px. Confirm filter grid reappears, disclosure row gone, all
   controls present in original grid layout. No duplicate selects.
8. Select a game. Resize narrow. Hero/actions visible after shelf. Resize wide.
   Same game still selected, source/file viewer intact.
9. Test with keyboard only: Tab reaches Search and Filters toggle. Enter opens
   disclosure. Tab reaches Device/Type/Origin/Reset inside. Escape closes.
10. Test forced-colors mode and reduced-motion in browser DevTools.
