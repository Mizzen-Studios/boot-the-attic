# Cartridge Club and World Foundry integration, 13 November 2026

Private checkpoint based on `d5b09bb5638785651573d559a33a42bbef738254`.
No competition submission, production promotion, billing change or paid service was made.

## What changed

- Cartridge Club replaces the Library presentation with charcoal, cream and burnt-orange styling, original illustrated cartridges, categories and a selected-game feature. The same 21 real catalogue entries and seven devices remain. Illustration labels distinguish cover art from gameplay.
- Search, device, type and origin controls use actual catalogue metadata. Reset recovers an empty search. Source and licence tabs show the exact four files that travel in an editable project.
- Selecting, filtering and reading never open a project. Explicit copy actions still use the existing guarded bridge and unique-workspace flow. Pending source/copy actions are invalidated on close, changed selection and filtering.
- World Foundry now provides a labelled editor simulation with keyboard/touch movement, wall/locked-exit feedback, signal collection, victory and Restart/End. Editing, closing or changing composition invalidates it. The original source-review/apply/build flow remains separate.

## Authorship

[Kiro's Library record](KIRO-CARTRIDGE-CLUB-RUN.md) identifies four genuine requests: three completions and one confirmed output-limit partial. Actual reference pixels were included in the final three. Kiro authored the substantive UI, controller, geometric artwork, markup and tests. Literal prompts and answers are preserved.

[The World record](KIRO-WORLD-PLAYTEST-RUN.md) identifies the genuine Kiro engine and tests. The engine is byte-identical to its response. The assistant authored the panel/lifecycle integration and additional checks; three generated test routes required correction. No fake specialist or browser test is presented as genuine model work.

## Narrow Library integration corrections

The first two proposals were not accepted as release quality. Review found native-dialog visibility/height, source-preview semantics, filter state and hierarchy defects, which were returned to Kiro. The final response still required these engineer-reviewed repairs:

1. Correct XML escaping, including Futoshiki inequality text, and validate all 42 SVGs with an XML parser. Unknown IDs cannot call inherited object properties or embed markup.
2. Move the wrapper's inline style to the external stylesheet for the existing CSP. Repair a duplicate HTML ID, malformed category icon and invalid list semantics.
3. Keep the actual hero-art DOM child when a selected entry is filtered away, so selecting again can render art.
4. Restore search reset in the guided SNEK entry action. Native unmatched filters do not falsely mark the Library category selected.
5. Put dark cover-title text on a cream plate for legibility. Preserve native hidden behavior, contrast, focus outlines and reduced-motion/forced-color support.
6. Native-browser review still found clipped copy actions in Kiro’s final layout. Move optional guidance to the footer, make source files a native disclosure, place metadata after the shelf, remove the duplicate visual list and explicitly order narrow layouts shelf-before-detail. Compact the header and controls without replacing Kiro’s design or artwork. Prevent narrow scroll sections from shrinking into overlap, and keep initial search focus instead of auto-scrolling past the shelf.
7. Extend fake DOM fixtures for the newly used query/removal operations. Retain old behavioral assertions and add independent regressions for selectors, prototype keys, SVG validity and hero-mount preservation.

Exact final-versus-Kiro corrections and tested-source hashes accompany the integration evidence. No historical raw response was rewritten to match final source.

## Checks and evidence boundary

- The combined affected Node run passed **280 tests**, zero failures/skips, across Library, seven-target catalogue behavior, guarded copy/remix/room flows, World Foundry/import lifecycle and new playtest suites.
- The focused Library run passed 65 checks; the first 64 were independently repeated by a reviewer. These overlap the 280 and are not additional coverage counts.
- All 42 small/large catalogue cover SVGs parsed as XML.
- The World suites include actual ca65/ld65 builds and JSNES execution: 400 moves agree with the editor simulation for native position, signals, victory, restart and all 192 map bytes. This is NES equivalence, not all-seven-target equivalence.
- Actual native-browser checks ran through normal controls in the supported flat fallback. This browser could not initialize WebGL, so no rendered 3D-room acceptance is claimed. Desktop at 1180×757, actual 899/900px monitor boundaries and 390×378 effective CSS at 200% zoom passed. Shelf-before-detail flow, no page overflow, full-width Copy, initial Search focus, source disclosure, Close/Escape, unsaved-edit blocking and an explicit four-file SNEK copy were checked. This is not physical-phone or separate Readable-toggle acceptance. Hosted acceptance is recorded after deployment.

A complete checkout was unavailable. The normal clean-checkout aggregate, complete corresponding-source archive audit and physical/mobile-device gate are **not** claimed passed. Baseline files that were available were checked against their Git blob identities; the complete parent tree and manifest remain the authority for unavailable unchanged files. Test-generated DOS historical captures were excluded from the publication delta. No hosted GitHub CI success is implied by these local tests.

## Publication contract

The reviewed delta is applied to the full fresh parent Git tree, preserving every unchanged path, mode, blob and manifest digest, including unavailable files. The expected complete tree is computed independently before the leased, non-forced main update and compared again afterward.

The protected preview retains every intended prior input, including `learning-state.mjs` and `learning-studio.css` that the older listing omitted. All changed runtime bytes are uploaded with verified hashes. Nine unchanged archive references and fifteen unchanged security-overlay inputs retain verified continuity. Protection must remain enabled for all deployments; no production target or public bypass is used.
