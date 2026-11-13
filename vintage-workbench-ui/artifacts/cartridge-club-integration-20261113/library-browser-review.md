# Cartridge Club: independent browser acceptance

Reviewed 2026-11-13, with the final narrow-layout recheck completed at approximately 10:39 UTC. This review accepts the final local candidate within the tested scope below. No remaining release-blocking visual or functional issue was found in that scope. Hosted-preview acceptance is a separate next step.

## Candidate and method

- Local URL: `http://127.0.0.1:8781/room.html`.
- Checkout: `vintage-workbench-ui`.
- Native Chromium was controlled through supported native-browser controls. The app was served from the normal native terminal. The reviewer did not edit application source, publish, build a game, or upload review screenshots.
- The actual selected Cartridge Club reference image was inspected, not just its description. The implementation retains its charcoal shell, cream collectible cartridges, orange primary action, olive selection, taxonomy rail, selected-game feature and cartridge shelf. Illustrations are explicitly labelled as cover illustrations.

## Layout passed

- Desktop at 1180 × 757 CSS pixels: compact header and filters, single taxonomy rail, large selected cartridge, coherent title/description/licence, and both actions visible without scrolling. The editable-copy action occupies x887.19–1115, y425.47–475.47. The source preview is an expandable disclosure rather than an always-open code box displacing the actions. The cartridge shelf is reached by scrolling; there is no duplicate visible text list.
- Actual workbench monitor boundary checks: viewport 1000px produced monitor 900px; viewport 999px produced monitor 899.09375px. Both retained readable Library content, visible copy actions and no horizontal page overflow. Evidence images were captured before the final narrow-only sizing/focus repair.
- Final narrow check used normal window resizing to a 780px browser viewport and normal 200% browser zoom. Read-only DOM geometry measured 390 ×378 effective CSS pixels. Screenshots are 390 ×379 raster pixels because of device rounding. This is narrow/zoom evidence, not physical-mobile or device-emulation evidence.
- At 390px, initial opening and reopening focus Search and start the Library scroll area at scrollTop 0. Search, device/type/origin filters and reset remain usable.
- The narrow shelf section has intrinsic height 285.55px. In the unscrolled geometry it ends at y856.97; selected detail begins at y876.97, a 20px gap. The previously collapsed shelf and hero overlap are fixed. The shelf precedes detail visually and scrolls horizontally within its own area.
- Narrow editable-copy action is 314 ×48px and fills the 314px content width. Source-file buttons are 44px high and wrap into two rows. The source textarea remains bounded, with internal scrolling for long source lines. Page clientWidth and scrollWidth both 390px.

## Functionality and keyboard behavior passed

- Default SNEK selection has its illustration, real description, source and licence. Explicit SNEK shelf selection preserves its SVG and focuses the selected title. Automatic selection does not jump past browsing controls.
- Search for a nonexistent title produces 0 of 21 entries, an empty state and no stale selected detail/art. Reset restores 21 of 21; explicit SNEK selection restores the illustration and enabled copy action.
- Native Type=Examples returns 7 original examples. Native Origin=Existing licensed games returns 7 entries. Signal Quest category returns 7 entries. Selecting the Game Boy Signal Quest updates title/art and selected shelf state coherently.
- The four source buttons show distinct real bundled files: main.asm 32350 characters; LICENSE.txt 1056; LICENSING.md 5166; README.txt 2242. The narrow recheck independently reopened the source disclosure and switched from main.asm to LICENSE.txt, verifying the displayed Zorchenhimer copyright/MIT grant.
- Close and Escape close the native dialog and restore focus to Library. The final recheck confirmed both paths, plus reopen→Search at scrollTop 0.
- Browsing/filtering/closing left the source-editor text byte-identical in the functional pass.
- A deliberate temporary unsaved-source edit caused Open editable copy to refuse replacement with a useful message and preserve that edit. After restoring clean source, explicit copy succeeded, closed Library, created SNEK - My copy, and exposed main.asm, LICENSE.txt, LICENSING.md and README.txt with real SNEK source. No automatic save/build/run/upload was observed. Test state was cleared by reloading afterward.

## Final local screenshot evidence

- `cartridge-final-desktop-accepted.jpg`: final desktop opening, 1180 ×757.
- `cartridge-monitor900.jpg`: actual 900px monitor boundary.
- `cartridge-monitor899.jpg`: actual 899.09375px monitor boundary.
- `cartridge-final-390-opening.jpg`: focused Search and initial top-of-dialog state.
- `cartridge-final-390-shelf.jpg`: full-height cartridge shelf without hero overlap.
- `cartridge-final-390-actions.jpg`: full-width guided/editable copy actions and safety text.
- `cartridge-final-390-license.jpg`: wrapped file controls and actual licence text in a bounded viewer.

Screenshot paths above are relative to the adjacent `browser/` directory. Earlier failed candidates are preserved in the integration history and are not final acceptance evidence. No account/dashboard screenshots are included.

## Limits and remaining coverage

- This browser cannot initialize WebGL, so the app used its supported flat fallback. The readable-view toggle was disabled in that fallback. This report does not accept the 3D room or a separately enabled readable mode.
- DevTools is blocked by organization policy. No bypass, debugging-protocol device emulation, sandbox Chromium retry or Simular QA was used.
- No physical phone, touch gesture, screen reader, forced-colors mode or reduced-motion mode was tested. Narrow visual order differs from DOM order: the detail is before the shelf in the accessibility tree. The controls remain named and keyboard reachable, but this is not a full accessibility certification.
- The independent manual pass did not exercise every game, source-load error/race, native emulator, all seven native builds, persistent-storage state, or the guided-remix completion workflow. Automated/native test results are separately owned by the integration team and are not represented here as reviewer-run tests.
- Parallel World editor playtest acceptance is recorded separately in `world-browser-review.md` with its exact manual scope and limitations.

## File identity after final recheck

- `src/room.html`: `55fc65917ca4086afc84ac3647580b8cb0064cde537d6e65c2d004f6b591b47f`
- `src/game-library.mjs`: `bee3f8a9365c4bae968db2439f0ae0e22b8ae2556d6fbb1ad41c4498b066125c`
- `src/game-library.css`: `1700d15ae9b1bb06101468c24ab2e11ffca7e420729a38fb1265ec3ef7babcd5`
- `src/game-library-art.mjs`: `12a84e87dbd5ea3698388794baebeac26426fe17bbf23e74c21b83bcc92b9e2b`

Publication identity and hosted equivalence must be verified by the integration/publishing owner.
