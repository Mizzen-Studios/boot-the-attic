# Room surface contract repair · 15 November 2026

Test-only repair based on `fdfc7c1ef48964ebef04c3ce21d0cd33f803261d`.

## Changes

- Replace the obsolete seven-dialog/modal-Library assumption with explicit coverage of the six required native dialogs and the embedded Library section. Continue checking every native dialog's accessible references.
- Check the Library's accessible name and description, initial hidden state, opener relationship and non-modal semantics.
- Check the explicitly named default-palette CSS rules for embedded panel sizing, hidden display and paragraph contrast. Account for grouped selectors, source order, specificity and important declarations; omit conditional rules from this deliberately limited static calculation.
- Add 17 mutation regressions, including invalid ARIA references, modal sizing, hidden display, low contrast, lower-specificity overrides and forced-colors isolation.
- No runtime source, compiler, emulator, consent, storage or deployment configuration changes.

## Independent verification

The reviewer fetched the exact remote commit/tree and checked 175 materialized source/test files against their Git blob hashes. The baseline dialog test was separately fetched from that commit; it failed on its obsolete dialog-count assertion. The supplied two-file patch applied cleanly to those original bytes.

On Node v24.22.1:

- Both edited/new tests pass syntax checks.
- Direct contract verification: 77 static assertions pass.
- New regression file: 17 tests pass. The combined direct-contract and regression run reports 18 passed, zero failed/skipped/TODO.
- Focused integration: 103 passed, zero failed/skipped/TODO, with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-reporter=tap --test-concurrency=1`. Included files: `test_game_library_panel.mjs`, `test_library_alignment.mjs`, `test_library_embedded_room.cjs`, `test_library_mobile_opening.mjs`, `test_room_dialog_contracts.cjs` and `test_room_dialog_contract_regressions.cjs`.

These are static contracts and synthetic DOM tests, not rendered-browser or screen-reader acceptance. A preceding review run recorded an intermittent compact Library timing failure on unchanged runtime source; this passing integration run does not establish that issue is fixed. DOS/native broad-suite verification was not repeated.

## Publication integrity and limits

This is a partial, hash-verified materialization, not a full clean-checkout product-gate pass. The required complete `ci/run_dev_checks.py` aggregate and full staged-file manifest updater were not run because the complete repository/assets are not materialized here. The existing manifest inventory matches all 5,431 non-manifest remote blobs. Only the two test hashes and this new note are added/updated; all existing metadata and unrelated file hashes are preserved.

Publication uses the existing complete remote tree, replacing only these tests, this note and `MANIFEST.json`. The resulting complete remote tree is independently checked against that expected file map before an expected-head, non-force main update. Hosted Actions are not enabled: there is no `.github/workflows` content, and absent checks are not a CI pass. No protected preview deployment, live Kiro request, purchase, public release or competition submission is included.
