# V5 compact project recovery navigation correction

## Retained failed evidence

Candidate `aa2757764a460a3b2d2e6a32c15fc230352c891d`, tree `0d5067e0d36e2287023dfca1a0ceb0d51311e70d`, hosted run [42925695098](https://github.com/Mizzen-Studios/second-life-retro-workbench/actions/runs/42925695098): the full gate passed 162/162, real3D UI passed, focused real IndexedDB passed 40/40, and fallback native/learning recovery passed. Fallback project recovery failed at v4 line424 before opening its project dialog: `Not visibly hittable: #ideProjectsOpen`. Project recovery assertions after that point were not executed, and remain unverified by that run.

The original v4 script remains byte-identical, SHA256 `2e58fd1dfc4086a66d681b8f98351d70af4267075bd5bf4d4589a360884c8b84`. Raw and parsed failed evidence remain under `second-life-acceptance-validation-20261110/evidence/run-42925695098.log` and `transaction-run42925695098/browser-reports.json`. V5 does not relabel this failure as passed.

## Source-backed cause and navigation

This scenario creates a fresh 640×480 fallback room. It clicks Full workspace, then v4 incorrectly tried Open saved project while its containing Explorer was still collapsed. The last recorded diagnostic was from before the Full workspace click, so it does not independently establish the post-click full-window state. V5 now explicitly awaits and records that state rather than inferring it from an older diagnostic.

The exact candidate's existing source establishes the navigation:

- `modern-workbench.mjs:111–136,352–353`: workbench width below900 selects compact mode, initially closes Files, and the Files button toggles files-peek plus its aria-expanded state.
- `modern-workbench.css:59`: compact Explorer is display:none until files-peek; while Files is open, the editor workspace is display:none.
- `room.html:24,32–37`: Open saved project is inside the Files Explorer and Files is a visible navigation button.
- `room.html:65–66`, `modern-workbench.mjs:194,292`, `workspace-workbench.css:13`: Save is inside the initially hidden Run pane. Run is a separate visible navigation button.

The inspected navigation files match the exact candidate tree blobs:

- modern-workbench.mjs: `96e8d3085dfef95911183f3c1376265e5513c0ff`
- modern-workbench.css: `536c4c0ff1b1bed3b4c56b4e67594a6b2dbc9648`
- workspace-workbench.css: `0eca0e01528abfbef29e2db97cd46346cffc9206`

V5 adds the actual user path: Full workspace → Files → Open saved project. After recovery, rename in Files, close Files to reveal the editor, edit source, then open Run → Save. The latter two missing transitions were unreached in v4 and would otherwise also target hidden controls. All three use the original native CDP pointer click and unmodified geometry/visibility/hit-testing helper. Each transition requires the actual expected pane/ARIA state; no forced class/style, hidden handler activation, retry, arbitrary sleep, or altered viewport is used.

This is a harness navigation correction, not evidence of a source-product recovery defect. If the actual navigation or subsequent recovery assertions fail, V5 remains failed. Only hosted execution can verify the corrected path.

## Preserved requirements and limits

All existing recovery data, full downloaded-file equality, cancel/confirm, unchanged source/current payload/legacy bytes, and actual UI no-implicit-overwrite-baseline assertions remain. All original real3D, fallback native/input, first-use and lesson checks remain. Frozen storage v1 is unchanged. Source hashes, exact commit/tree validation, Chrome flags, twelve-minute cap and failure-retention behavior are unchanged. Workspace diagnostics now safely record pane state even if startup DOM is only partially parsed.

Seventeen local contract tests pass, including preservation, real-pointer navigation ordering and partial-DOM diagnostic safety. These use source inspection/orchestration doubles and are not browser acceptance. Independent method review and a new hosted fallback run on the unchanged exact candidate are required before claiming the missing project recovery coverage passed. No product files were edited and no browser/remote operation was performed here.

## Frozen independent method approval

The independent reviewer approved exact V5 SHA256 `7af74aeb182216d5a542b4cbf58ae3b937722aa4c82dd6aacfdfd54afb366998`, reviewed the complete diff, independently reran17/17 contract tests, and checked compact pane semantics with a source-driven DOM-state trace. The reviewer verified unchanged pointer helpers, recovery/download/conflict assertions, original V4/storage identities, and product source freeze. This approves the correction method, not its unexecuted browser result. V5 is now frozen; any further change requires a new artifact. The parent owns authorization/scheduling of the bounded fallback-only continuation on the same exact candidate.
