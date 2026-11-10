# Transactional browser storage handoff

Frozen source delta against d28fdd753d5d568a7a4b83c4bc0ab82d76e3d206, tree 52215f10343770c860d728c9dd63f15f437ff22c. Complete base has 4,796 tracked paths. Nineteen selected paths, five additions, no deletion. No original source/harness/failure evidence was overwritten. The local recovery remains partial; MANIFEST must be generated only in the complete reconstruction.

## Exact identities

- transactional-storage-improvements.patch: 6508556f4b9df8962dc59e0e7eec25db531d1bf8a2aae2c1d51254abfc4daa65
- change-set.json: 8a19b9da94266c69c4e7112a39e3fc9fe808f933b98c8536d85831647ca3b2fd
- prepare_transaction_candidate.py: 41b0cd7191cbb32c12a2014c7c4efc8e92ae1c7cda1a5b7e5ad1716577c17cab
- browser_council_transactional_ui_v4.mjs: 2e58fd1dfc4086a66d681b8f98351d70af4267075bd5bf4d4589a360884c8b84
- browser_transactional_storage_v1.mjs: a32da01eed29819043fa3368cd0b1196c17ad5a2120f1cfed647c827b7ff1172

## Required execution

1. Reconstruct the exact complete, clean d28 candidate with no remote. Apply `python control/prepare_transaction_candidate.py candidate control`. It verifies full base/tree/path count/manifest/before blobs, applies selected paths, regenerates MANIFEST, commits deterministically, checks no path removal and emits TRANSACTIONAL_STORAGE_CANDIDATE plus incremental bundle.
2. Run the unchanged complete product gate on the new head. New document-storage and transactional UI tests must be included through ordinary discovery. If this exact source-only gate is already running or passed, reuse its identity rather than repeat it.
3. Set COUNCIL_CANDIDATE_COMMIT and COUNCIL_CANDIDATE_TREE to the exact verified new full identities for all browser commands. Both scripts fail closed on missing/wrong identities and require frozen source hashes.
4. Run all three independently after the full gate passes, retaining failures and later independent evidence:
   - `node control/browser_council_transactional_ui_v4.mjs candidate`
   - `node control/browser_council_transactional_ui_v4.mjs candidate --fallback`
   - `node control/browser_transactional_storage_v1.mjs candidate`
5. Recheck manifest and tracked source identity after browser work. Every required check must pass before protected-preview publication, which remains parent-controlled. No public release, protection change, paid service, contest submission or video.

Existing Chrome flags and security boundaries are unchanged. UI modes retain 12-minute caps each. The focused storage suite has an 8-minute cap. The existing full workflow's 60-minute cap covers reconstruction, complete gate and browser work. UI reports use COUNCIL_FOLLOWUP_REPORT; focused storage uses COUNCIL_TRANSACTIONAL_STORAGE_REPORT.

## Evidence and review

Real browser baseline run 42921042372 completed its fixed 20 learning plus six project contexts without execution errors. Eight learning contexts failed: one immediate-reader-only case, three wrongly accepted stale Clears, and four wrong returned/terminal resurrection cases. One stale-project save replaced newer A with stale B and persisted into every fresh and post-retirement reader. The preceding observed-no-failure diagnostic did not erase these failures.

The new implementation uses a single authoritative IndexedDB transaction for read/validation/merge/conflict/write and resolves only on transaction completion. Both lesson and project wrappers preserve content validation, captured intent and explicit-load baselines. Async UI reads are intent-guarded. No emulator/disk-image storage implementation or renderer was changed; only the room caller now safely handles an unavailable IndexedDB getter for the existing Atari store.

Independent source review and separate selected-path reconstruction approved all 19 paths. Repository local checks include 350 UI fixture-consumer tests, independent 119 top-level affected subtests, 19 independent backend cases and six independent recovery UI races. Custom room/surface assertion counts overlap and must not be summed as a grand test total. Final browser-harness contracts pass 14/14, but this is not Chrome execution.

The UI successor preserves v3's first-use/focus/layout/canonical frame/native input/pause assertions. Fallback additionally exercises both new recovery UI surfaces with completed Chrome downloads, parsed recovery bytes, actual cancel/confirm and a project-save conflict proving no baseline grant. The focused genuine-IDB suite has 40 bounded contexts: the fixed 20 learning plus six project schedules, two uninstrumented merges and twelve migration/recovery/abort/corruption/version/lifecycle boundaries. See ACCEPTANCE.md and independent approval JSON files for exact scope.

## Migration and user-data boundary

Legacy bytes are retained unchanged and captured as recovery data. They are never a parallel authority or automatically reimported after initialization/Clear. Current learning Clear explicitly retains disclosed recovery copies. Observed old-version writes refuse mutation until the user exports/reviews copies and deliberately keeps current saved records; this acknowledgment changes metadata only, with generation/revision/observed-byte conflict checks. It does not import/delete records or grant a project baseline. Recovery history is bounded at eight copies and refuses rather than evicts.

Unmodified older tabs cannot cooperate with the new protocol, and stale legacy caches cannot guarantee immediate detection. Close/reload older workbench tabs before using upgraded storage. Recovery download start is not claimed as guaranteed saved; the UI asks the user to check it. No automatic old-client merge/restore, device-failure durability, site-data-eviction protection, screen-reader/device certification or general browser compatibility is claimed.

Fresh complete-gate, real-browser and deployment results remain pending. Preserve old failures as historical evidence.
