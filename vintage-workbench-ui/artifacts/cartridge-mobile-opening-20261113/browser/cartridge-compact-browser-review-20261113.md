# Compact Library opening: independent browser review

Status: accepted within the manual scope below. Final resize-focus repair was independently rechecked on 2026-11-13 at approximately 11:44 UTC. No remaining blocker was found in this scope.

Reviewed locally in the native browser, using normal browser resizing and 200% zoom. This is a follow-up to the earlier mechanical narrow-layout acceptance. The earlier version was not game-first on opening because its first artwork began around y614px.

## Opening hierarchy

At 390 × 378 effective CSS pixels, the new Search and Filters row occupies y96.5–140.5. Search measures 231.27 × 44px; Filters measures 74.73 × 44px. The shelf section begins at y154.5, and the first cartridge artwork begins at y201.46 and ends at y361.46. Two 120 × 160px cartridges are clearly recognizable without scrolling. This meets the approximately y230 first-art target and is a material improvement over the prior filter-form opening.

Initial focus is Search, the Library scrollTop is zero, and page clientWidth equals scrollWidth at 390px. The retained native Search label is accessible despite its visually hidden caption. The opening screenshot shows the source catalog, not a mocked interface.

## Passed interactions

- Filters opens a 300 × 198.5px scroll-bounded panel at y144.5–343. Device, Type, Origin, Reset and the category rail are the same actual nodes, not cloned controls. Each ID appears once.
- The supported DOM accessibility snapshot names Search, Device, Type, Origin and all category/reset controls. The browser's AX serialization omits the names for controls moved inside the details element, while the DOM snapshot and actual visual labels are intact. No full screen-reader claim is made.
- Keyboard Tab from the Filters summary enters Device. All native selects remain operable; Game Boy returns 3 entries, plus Type=Examples returns Ghost Garden, and incompatible Origin=Existing licensed games returns zero.
- The collapsed summary shows and exposes the current active-filter count. The shelf count uses role=status and aria-live=polite.
- Zero results displays a visible Clear filters button outside the collapsed disclosure. Clear resets all native filter values, removes the query, restores 21 entries and focuses Search. A separate nonexistent search query also recovers through Clear.
- Signal Quest produces seven entries. Its category state and two underlying active native filters survive compact-to-wide and close/reopen transitions. The compact disclosure is closed on reopening and Search receives focus. No duplicate controls appear.
- Reset inside the panel restores all 21 entries. Explicit SNEK selection retains its illustration, coherent title/source detail and heading focus. Narrow Copy remains 314 × 48px.
- Close and Escape restore focus to Library. On close, the injected compact row is removed; reopen reconstructs one row correctly.
- Desktop at 1180 × 757 remains unchanged: large selected game feature, taxonomy rail, native filter row and Copy fully visible at y425.47–475.47. No compact filter row remains on desktop.
- The narrow source disclosure still displays the real 1056-character LICENSE.txt text with Zorchenhimer copyright; outer width remains 390px.
- Dirty-source copy protection still refuses replacement and preserves the temporary sentinel. After restoring the exact original clean source, explicit copy creates SNEK - My copy with main.asm, LICENSE.txt, LICENSING.md and README.txt. No save/build/run/upload was performed.

## Resize regression found

A focused category could remain below the bounded panel after wide-to-narrow resize. The first correction adjusted scroll only at narrow activation. Normal gradual browser zoom then shrank the panel further while keeping focus offscreen. The reviewer reported both reproductions to the implementation owner. The final correction rechecks visibility on each narrow resize. The complete 100% → 110% → 125% → 150% → 175% → 200% sequence now passes: the focused Signal Quest button remains visible at y182.02–226.02 inside the clipped filter panel; Device remains visible at y184.17–228.17. Selected filter values and focused node identities are retained. The panel scrolls as needed rather than leaving focus offscreen.

A fresh final opening recheck remains unchanged: first artwork y201.46–361.46, Search focus, closed disclosure, scrollTop zero, no page overflow, shelf bottom y440.05 and detail top y454.05 (14px gap). Desktop was restored to 1180 × 757 at normal 100% zoom; Copy stays fully visible and no compact row remains.

## Evidence

The following final app-only captures accompany this private-repository report:

- `cartridge-compact-opening-final.jpg`: final opening after all fixes.
- `cartridge-compact-category-focus-final.jpg`: focused category visible after stepped zoom.
- `cartridge-compact-device-focus-final.jpg`: focused native select visible after stepped zoom.
- `cartridge-compact-desktop-final.jpg`: final restored desktop.

The captures are excluded from the Space patch bundle. Superseded defect captures are not acceptance evidence. Scope is the supported flat fallback, ordinary resize/zoom and manual UI interactions. Physical phones, touch, screen readers, forced colors, 3D WebGL and a separate readable mode remain untested. This is a local candidate review, not publication or hosted-preview acceptance.

## Source identity after final recheck

- `src/game-library.mjs`: `902d721b476f4b97631557cd4e750f7280f828b2440046bf2c57ded1c7c0139a`
- `src/library-filter-disclosure.mjs`: `cc859889da23ae1b839cdf959baea77ef32cc944d97299906d1a271ba6d5ebc6`
- `src/game-library.css`: `84b929d0a104b43103e0b6e99cba26898ea83cf9813ba004bb66b8b0fbc15e7b`
- `src/room.html`: `c798edb49e5dc87c88cd0ccbb1a38e6f16a53bb832d7690b76fa31902153876d`

The earlier 899/900px monitor-boundary checks were not repeated in this compact-only follow-up; the 780px wide state and 1180px desktop were rechecked. The browser was returned to its normal desktop size and zoom after completion.
