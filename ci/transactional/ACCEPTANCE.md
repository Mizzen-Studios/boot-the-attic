# Transactional browser acceptance

This is a new acceptance suite for a reviewed new candidate. It does not alter the product or the frozen v3/minimal-observer scripts and reports.

## Why a new candidate is required

Run42914966218 passed UI/native behavior but failed persistence assertions. Run42921042372 then proved writer-side defects in the old implementation: eight of twenty learning contexts failed, several post-clear writes resurrected records in every fresh/post-retirement view, stale clears sometimes succeeded, and one of six source-project contexts accepted and retained a stale same-slot edit. Those results remain failed evidence under `second-life-acceptance-validation-20261110/evidence/`.

The replacement implementation uses real IndexedDB transactions. A passing new run would validate only the new immutable candidate and observed schedules; it would not retroactively pass the old version or establish physical-disk durability.

## Required runs and identity

The validator supplies full, syntax-checked `COUNCIL_CANDIDATE_COMMIT` and `COUNCIL_CANDIDATE_TREE` environment values. Both scripts compare Git identity and clean tracked source before and after the run and enforce the reviewed source SHA256 pins embedded at freeze. Missing identities or empty/unfrozen pin tables fail closed.

1. `node browser_council_transactional_ui_v4.mjs <complete candidate>`
2. `node browser_council_transactional_ui_v4.mjs <complete candidate> --fallback`
3. `node browser_transactional_storage_v1.mjs <complete candidate>`

All three are required. The focused suite replaces the old localStorage/Web Locks fixture, not the UI/native checks. UI invocations retain the twelve-minute hard cap. The focused suite has an eight-minute hard cap and twenty-second individual operations. All Chrome flags remain the previously validated ordinary headless flags, with a new temporary profile. No GPU/security overrides, dependencies or external writes are added. The fallback recovery UI tests permit only their synthetic local downloads into fresh per-context temporary directories.

## Preserved UI/native acceptance

The v3 canonical source-backed RGBA oracle, first-use focus/layout/contrast checks, click-only input helper and the native lesson before saving and runtime after saving remain byte-identical. Local preservation tests enforce this.

The UI save/cancel-clear/clear integration now reads the actual committed learning snapshot through the production transactional API. It requires correct completion evidence, cancellation leaving records and revision unchanged, a committed clear with increasing revision and empty records, source unchanged, and no writes to the legacy localStorage key. Real3D and intentional fallback remain separate. Generated physical keys are tested only in actual3D. Programmatic click-only activation is not assistive-technology certification.

Two additional, separately labeled fallback-only recovery UI scenarios seed synthetic authority from a separate connection, then open fresh room instances. Actual export controls must produce a Chrome completed-download event and an on-disk JSON file whose full labeled snapshot equals an independently read recovery snapshot. No Blob interception or substitute file is used. The actual cancel dialog leaves authority, revision, copies and open source unchanged. Confirm commits metadata only, preserves original/accepted backup bytes, and never imports older records. The project room has never Loaded or Saved the target slot: after acknowledgment, actual native text insertion, rename and UI Save to that existing slot must reject, keeping the saved document and newly edited open source. This proves the room’s own project-storage instance did not acquire an implicit overwrite baseline.

## Forty real-IDB contexts

All scenarios are declared as not-started before execution. Failed expectations stay failed; independent contexts continue after cleanup. No retry-until-green or consistency sleeps exist.

- Twenty linked learning contexts preserve the original three correctness schedules: two saves merge, stale clear conflicts, clear then later save cannot resurrect.
- Three distinct-slot project contexts preserve both complete source documents.
- Three stale-loaded-same-slot contexts reject B's conflicting edit and retain A's newer source.
- Two separately labeled uninstrumented merges use production concurrency without lifecycle observers, one learning and one project.
- Twelve independent boundaries cover migration/old-client recovery, corrupt legacy learning/project data, corrupt authoritative learning/project payloads, native abort after a successful put request for learning/project writes, abort during migration, explicit unavailable-capability injection, actual unsupported database version, old-generation clear refusal after record recreation, and full recovery archive refusal.

Each connection is genuinely separate. Deterministic contention uses a real readwrite transaction held active by fixture-owned requests. The barrier inspects its own initial record, since an external read correctly waits behind the active write transaction. A forwarding transaction observer returns the exact native transaction object and adds only complete/abort listeners. It issues no extra requests inside production transactions. Production calls must remain pending behind the barrier and settle only after their native transaction terminal event. The uninstrumented contexts ensure observers are not all of the evidence.

Authoritative records are checked immediately in the original pages, then a fresh same-origin page in the same context, and after all earlier connections/tabs retire. Learning snapshots and full source-project documents must match exact expected committed values. An unrelated legacy sentinel must remain unchanged. A new isolated browser context is never substituted for a same-context reopen check.

## Boundary precision

Actual abort injection attaches to the real native put request and aborts its real transaction after request success. The production promise must reject with TRANSACTION_ABORTED, no partial data may appear, and fresh views retain the prior committed record. The source's explicit-abort/null-error classification was corrected during review; the test does not fabricate AbortError or relax commit expectations.

Corrupt-current fixtures first capture a complete valid envelope/token and then alter only the domain value. This exercises real domain validation, including Clear's transactional check, rather than accidentally failing only token/envelope shape validation. Corrupt legacy bytes remain exportable verbatim but cannot mint a valid acceptance token or initialize authoritative records.

Migration preserves exact original raw bytes. Later observed old-client writes cause normal writes/clear to refuse with LEGACY_CHANGED. Recovery exposes labeled original/current/prior copies. Stale acknowledgment refuses changed bytes. An explicit valid acknowledgment commits metadata only, retains current payload and backups, and grants no project overwrite baseline. Old tabs close/reopen before final exact views, matching the documented boundary; the suite does not claim old renderer caches or unknown old-client writes are reconciled.

The archive-capacity case retains eight accepted copies and original data, then requires refusal of a ninth replacement without deleting any prior copy or the currently observed legacy bytes. Generation-reset verifies an old clear token cannot clear a newly created record just because its numeric revision matches.

Unavailable storage is an explicitly injected missing-capability case using the public factory option, not a claim about a real user permission denial. Unsupported-version refusal uses a real higher-version IndexedDB database and verifies its data survives.

## Evidence and limits

UI report prefix: `COUNCIL_FOLLOWUP_REPORT=`.
Focused report prefix: `COUNCIL_TRANSACTIONAL_STORAGE_REPORT=`.
Focused per-scenario checkpoints: `COUNCIL_TRANSACTIONAL_STORAGE_SCENARIO=`.

Fourteen local tests pass, covering forwarding semantics, generated script syntax, boundary precision, real-download helper requirements and byte-preservation of native/UI assertions. They use orchestration doubles and do not establish browser success. Hosted execution remains pending. The signed-off source hashes are pinned. Independent final method approval covers both exact scripts and all14 tests, which the reviewer reran. This is not executed browser acceptance.


## Frozen artifact identities

- UI v4: `2e58fd1dfc4086a66d681b8f98351d70af4267075bd5bf4d4589a360884c8b84`
- Focused storage v1: `a32da01eed29819043fa3368cd0b1196c17ad5a2120f1cfed647c827b7ff1172`

No further harness or source edits are planned before the exact-candidate hosted run. Original v3 and both diagnostic script hashes remain unchanged.
