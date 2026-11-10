# Independent transactional storage review

Verdict: APPROVED for local integration and real-browser acceptance of the exact source hashes below. No blocking source finding remains. This is not a full product-gate, browser acceptance, deployment or publication result.

## Scope and independence

Reviewed the new shared IndexedDB helper, learning/project wrappers, asynchronous room/learning UI, recovery export/acknowledgment, migration/Clear wording and related tests. I did not edit production code or owner tests. My additional tests and this report live only in the isolated evidence directory. No actual user data, network writes, Git staging, manifest regeneration, commit or publication was performed. No local AGENTS.md was found; the supplied instructions and repository CONTRIBUTING workflow were followed. Historical source baseline is d28fdd753d5d568a7a4b83c4bc0ab82d76e3d206. The partial recovery checkout is not a complete release candidate.

## Findings resolved before approval

1. The initial learning UI eagerly read the IndexedDB getter during construction. A throwing getter bypassed recovery handling. The learning UI now defers lookup to the storage helper. The pre-existing Atari constructor also read that getter eagerly; the parent-approved room-only capability guard supplies null on failure, and the test now invokes the real unchanged Atari constructor. Neither native disk-store implementation changed.
2. An explicit real IndexedDB transaction abort may have a null transaction.error. The helper now returns TRANSACTION_ABORTED for that case while preserving request/validation/quota causes. The independent regression and owner regression pass without weakening the browser assertion.
3. The first browser corrupt-current fixture omitted generation metadata, and its Clear input lacked a valid token. It only exercised early input rejection. The corrected fixture preserves a valid envelope, corrupts only the domain payload, and uses the previously captured valid Clear token.
4. Legacy-change refusal initially had no usable in-app recovery decision. The parent added a narrowly scoped export-plus-confirm acknowledgment. Review verified that it changes only accepted legacy metadata/revision, retains original and acknowledged raw copies, preserves the current payload, and never grants a project save baseline.

## Verified design

- One readwrite transaction reads, validates, compares intent and writes. Promise success is on transaction completion, not request success. Request failure, callback failure, close and explicit abort roll back.
- Save input and project expected baseline are captured before asynchronous work. Listing does not grant overwrite authority; only an accepted explicit Load or committed Save does.
- Learning Clear captures a generation/revision snapshot before confirmation and compares both transactionally. Clear writes an empty authoritative value with a retained initialization marker. It neither deletes nor silently remigrates legacy bytes.
- Migration is concurrent-initialization safe. Valid legacy content is copied once, exact raw bytes are retained, and corrupt/foreign/oversize input does not silently initialize or overwrite authority. New stores have no localStorage mutation fallback.
- Observed old-client changes remain separate and refuse writes until a deliberate recovery decision. Acknowledgment rechecks generation, revision and exact observed raw bytes. It keeps all previously acknowledged raw copies, with an eight-copy limit that refuses rather than evicts. Failed/aborted acknowledgment does not promote success or a baseline.
- Recovery downloads are described as started, not guaranteed saved; the user is told to check the download before deciding. Corrupt pre-migration bytes can be exported without obtaining an acceptance token.
- Late reads, closed/reopened dialogs, changed editor/runtime intent and Save/Clear completions are guarded. Recovery prechecks cannot download or confirm after dismissal. Approved transactions may finish, but do not reopen dismissed UI.
- Clear's label, confirmation and result explicitly distinguish current records from retained recovery copies. Source editing/export/native execution stays independent of document persistence.

## Tests actually executed by this reviewer

Final configured-profile command ran these seven repository files serially: test_document_storage.mjs, test_learning_state.mjs, test_learning_storage.mjs, test_project_storage.mjs, test_transactional_ui.cjs, test_room_ui.cjs and test_learning_ui.cjs. Result: 119/119 top-level Node subtests passed, zero failed/cancelled/skipped/TODO. The custom room runner also reports its 157 deterministic integration cases; this is not an additional 157 Node subtests.

Independent tests: 19/19 backend protocol cases and 6/6 recovery UI race cases passed. These cover transactional merge/Clear conflicts, failed-commit baseline safety, migration rollback, generation replacement, immutable recovery data, old-client refusal, recovery CAS/input capture, pending commit/abort, history limits, unavailable/blocked/versionchange/reopen behavior, callback validation, and both domains' close/reopen/abort recovery flows.

Relevant logs and test artifacts:
- independent-final-affected-suites.log
- independent-transactional-review.mjs / independent-transactional-review.log
- independent-recovery-ui.cjs / independent-recovery-ui.log
- independent-final-source-hashes.json
- independent-evidence-hashes.json

Source hashes were checked before and after the final verification and were unchanged. An earlier independent harness attempt assumed a nonexistent record map could be accessed; its failure is retained in independent-review-harness-failure.log and was fixed in the harness, not production. It is not a product defect or a passing test.

## Browser fixture review and remaining gates

Reviewed the complete transactional browser fixture design: fixed 20 learning plus 6 project contention contexts, separate uninstrumented merges, genuine held transactions, original/fresh/post-retirement reads, actual request-success-then-abort, migration/recovery and malformed/future-version boundaries. The final reviewed method has 40 bounded contexts, including generation-reset and eight-copy recovery-history-cap refusal. The corrupt pre-migration recovery fixture also checks exact raw export and refusal without an initialized acceptance token. No remaining assertion-design blocker was found. The browser worker owns final source pins and execution. This reviewer did not run Chrome or certify those results. Independently ran the 11 fixture-preservation/observer/expression-parse tests: all passed. Reviewed unpinned storage fixture SHA-256: 796ab4e33bf05b71b45d5d5eb4111d91471a9c5f38223bcb46aac96a7dd8b063. A pin-only finalization is still required by its own checks. UI identity manifest ui-file-hashes.json SHA-256: 622e8362d183691490e3bcdd22ce7755ac9e33fcbff609c2364fd96c53ab9e0c; source hashes agree with this review.

The full clean-commit offline gate, exact complete candidate tree and real-browser UI/native/storage acceptance still must pass separately. The original failing browser reports remain valid historical failures and were not altered or reclassified. Native Atari/DOS disk-store bytes were verified equal to the d28 baseline. There was no renderer optimization.

Limits remain explicit: unmodified older clients cannot cooperate transactionally; cached legacy views cannot guarantee immediate detection. Close/reload older tabs before using the upgraded authority. Site-data deletion/eviction, device failure, guaranteed download completion, broad browser/device compatibility, and automatic merge/restore of old-client source are not proved or promised.

## Reviewed SHA-256 identities

- src/document-storage.mjs: e01fd31a380125e4b0c7eecfc9c639517e40f9ac8653852f771edbc1b1029ad5
- src/learning-state.mjs: 76bc0fc21f00caadcc0f1f09ae19ca39bf353d3b9679a60e49db8f97afdcdf52
- src/project-storage.mjs: 0fee7872ce26d885513ba985aca56e5f544b2d5a4842bbfc8704ae8c4023e6a2
- src/learning-workbench.mjs: ab773778ce551cb493307e61bf2aa959fb9e12d7e9cbd3dba52a50c7ef548863
- src/room.js: c51ca2a0833d3400bf639d2f6cd934d25eb47f3122224b1a806b5640bdf61184
- src/room.html: d0e86028080eadd0aa9978e884cf501ad6f49b1a0eeca5ce3e4a8d75bf5d4bf5
- BROWSER-PROJECT-STORAGE.md: 91190f906d0e6039bb0e1f149da9984c634f0f1be71eaf0a081f6bdc3aaddb24
- LEARNING-WORKBENCH.md: 862b61f1afcc6fb09c4f0a13c977b7d3be76e4ebd3496b48a8cb4d46306bff19
- src/emulators/atari800-disk-store.mjs: 588b44e2edac0aef83c6637c407f4a6bca8fc266d12cf510c660eb62629c3339
- src/emulators/dos-disk-store.mjs: 74550d254ffd3a503b5055de976967896b2bfe0c0903351f7cdb2a27fd9a571d
- LEARNING-COURSES.md: f436e356b96773b899a0ba1039ed93e0049725ad39dbbe46a2af5ae458ab938f
