# Embedded Library browser review

Final status at 2026-11-13 15:17 UTC: PASS within the bounded local review. All four identified blockers were repaired and rendered rechecked. This is a local, real Chrome flat-fallback review, not a hosted, physical-mobile, screen-reader, 3D, or complete release-gate claim.

## Candidate and method

Source: `/workspace/scratch/2f2c1efc0427/embedded-library-20261113/repository/vintage-workbench-ui`. Served unchanged `serve.py` through normal native terminal at `http://127.0.0.1:8796/room.html`. Browser tab30. Native window resizing and normal browser zoom only; no device emulation. No publication or product-source edits by reviewer. Test copies were separate, unsaved workspaces in this disposable localhost origin.

## Observed passes

- Library is a real section, direct workbench child, with truthful expanded activity button, no open dialog/backdrop. Initial Search focus. Desktop1169×745 has340×393 Library alongside the actual source editor. First cartridge is183px into panel; illustration is labelled.
- Reciprocal Learning, Guide, Create and Library navigation works. Initial Kiro route collapsed source/activity to0px due legacy fallback grid specificity. Integrator repaired it; rendered recheck shows Kiro390×393 in column4, source431×393, rows48/393/28/32, and real Library return works.
- Run and Output leave Library. Files originally left it open; repaired and rechecked to close Library and focus source. Escape/Close returns focus to Library activity button.
- Empty search exposes Clear filters immediately,0of21 result count, active filter count1. Clear restores21 entries and Search focus. Native Device=NES, Type=Playable games, Origin=Existing licensed games yields1of21 SNEK, active count3, matching licensed category. Controls retain native labels and44px height.
- Actual source tabs main.asm, LICENSE.txt, LICENSING.md and README.txt display distinct appropriate readonly content. Browsing leaves original source equal.
- Ordinary explicit SNEK copy opens unique `SNEK - My copy`, four files and source focus. No automatic build/save. Adding temporary unsaved marker blocks the next copy with explicit unchanged-edits status; marker remains. Restoring original text and guided copy opens `SNEK - My copy2`, Library hidden, `remixAction` focused and genuine Make SNEK your own guide. Marker absent.
- Source and caret0/0 survive Library search/browse/Close. Query survives reopen.
- Actual workbench width900.00px uses340px side Library with source visible. At899.09px, compact class switches to embedded899×333 main pane with horizontal activity tabs. Device focus stays visible across this boundary. No document horizontal overflow.
- Full workspace at effective390×372 (200% normal zoom) shows embedded Library after100px IDE chrome. Search44px, first shelf art~285px page/185px into panel. Reopen resets Library scroll0, closes filters, focuses Search. Document scrollWidth/clientWidth390.

## Blockers found and repair status

1. Kiro legacy fallback grid collapse: repaired and rendered pass.
2. Files did not close/cancel Library: repaired and rendered pass. Async cancellation races are covered by integrator actual-room tests, not manually delayed in this browser review.
3. Full-workspace transition could focus offscreen Library Search when scrolled into detail/filter content. Repaired with nearest reveal. Actual recheck from explicit SNEK title focus and scroll673 changes to visible Search with scroll14; Search rectangle113.375–157.375 lies in body113.375–685.
4. At390×372/200%, normal monitor had128.5px usable root height at y154, while embedded Library started y254 and was270px tall, ending524, clipped at282.5. Repaired by automatically using the existing truthful Full workspace mode when flat monitor clientHeight is under320px. Actual reopening now sets Restore monitor and aria-pressed=true, shows44px Search and shelf art, with no horizontal document overflow. Restore monitor closes Library, keeps SNEK query and focuses visible46px Library activity button. Reopen re-enlarges. Escape and Close leave the expanded IDE mode (matching other support panels), close Library and return activity focus. Repeated reopen preserves query. Normal393px monitor remained side-panel layout.

## Final integrated recheck

- Device remained visible and focused through stepped200%→100% resize.
- Native screen→Fit game→Edit code returns to visible Library Search with selected query retained. This was a navigation-only check with no running game; the separate isolated Fit report covers actual live NES playback and touch focus.
- Browser restored100%,1169×745; tab30 is original reviewed local app with Search focused. No runtime, native file chooser, or pending modal. Temporary marker was removed, and reload restored the original unsaved Ghost Garden example.
- Authenticated read-only team label at `https://vercel.com/ols-ols4` explicitly read `OlsOls4 Hobby` at2026-11-13 15:16UTC. No billing/settings changes or account screenshot retained.
- Final screenshots: `embedded-library-final-desktop.jpg`, `embedded-library-final-compact.jpg`, and `embedded-library-final-full-focus.jpg`.

## Local screenshots

- `embedded-library-initial.jpg`: initial desktop side panel.
- `embedded-library-kiro-before.jpg`: original Kiro collapse, before repair.
- `embedded-library-empty.jpg`: repaired desktop empty state.
- `embedded-library-selected.jpg`: explicit SNEK selection.
- `embedded-library-full-compact.jpg`: usable full workspace390×372.
- `embedded-library-normal-compact-before.jpg`: normal-monitor clipping.
- `embedded-library-compact-focus-before.jpg`: clipped normal-monitor Device focus.
- `embedded-library-899.jpg`:899.09px responsive threshold.

All screenshots reside beside this report. No screenshot uploads made.
