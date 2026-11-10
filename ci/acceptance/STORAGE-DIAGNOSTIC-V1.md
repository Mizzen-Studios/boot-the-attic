# Focused storage diagnosis, not acceptance

## Exact scope and retained evidence

Candidate: `d28fdd753d5d568a7a4b83c4bc0ab82d76e3d206`, tree `52215f10343770c860d728c9dd63f15f437ff22c`.

The previous hosted run, `42914966218`, passed the 160-test full gate and the v3 UI/native/input scenarios in both actual WebGL and intentional no-scene fallback. It failed the independent persistence fixtures:

- Actual WebGL invocation: after queued saves, tab A immediately reported only `ghost-position`, rather than `ghost-position` and `nes-palette`.
- Intentional fallback invocation: after clear then save, tab A immediately reported `ghost-height`, `ghost-position`, and `nes-palette`, rather than only `nes-palette`.

Those failures remain failures. The v3 script, earlier scripts, product files and prior evidence are unchanged. This separate diagnostic neither reruns nor certifies the UI, assistive technology, native emulator, WebGL, all-machine support, or protected deployment.

The existing fixture did await the production promises and did run in a fresh storage-isolated browser context, so a missing await or prior UI storage contamination is not an established explanation. Its single post-operation reader was insufficient to distinguish stale observer data from a real stale read-modify-write.

## Invocation and boundaries

`node browser_storage_diagnostic_v1.mjs /absolute/complete/repository`

Run only on the already authorized hosted runner. The script requires preinstalled Node 22+, its global WebSocket, Python and Chrome. It checks the exact Git commit, tree, clean tracked state and both persistence/catalog module hashes before execution, and rechecks after. No dependencies, downloads, source changes, browser takeover or external writes occur.

The Chrome flags are unchanged: `--headless`, `--no-first-run`, `--no-default-browser-check`, `--remote-debugging-port=0`, a fresh temporary `--user-data-dir`, and `about:blank`. No security or GPU override is present. The script serves the same complete candidate on loopback and opens `licences.html` pages at 640×480 with reduced motion, importing the actual persistence module. It creates no fake room or scene. A rendering mode is intentionally not claimed, because these module fixtures do not instantiate the room.

Internal hard cap: six minutes. Startup, CDP operations and queue predicates: twenty seconds each. Maximum 400 retained events per tab and 6,000 streamed events. A cap overflow is explicit and fails evidence collection. Fixture records and an unrelated storage sentinel exist only in temporary contexts. The diagnostic does not use or clear a user's browser storage.

## Instrumentation and chronology

Before module import, forwarding observers wrap native `Storage.prototype.getItem`, `setItem`, `removeItem` and the native Web Locks `request` method. They record only the learning key and the fixture sentinel. They do not replace the storage backend, change return values, suppress native exceptions, add storage reads at lock acquisition, or yield inside production callbacks. They preserve the original callback return value and return the exact original lock-request promise.

Records include per-tab sequence, operation label, request ID, wall time, `performance.timeOrigin + performance.now()`, visibility, exact read/write values, native callback entry/return/throw, request-promise fulfillment/rejection, fixture-promise results including returned completion records, and `storage` events' old/new values. Event handlers do not reread storage. Callback return is not mislabeled as release: the native request's eventual settlement is identified as a post-release marker. Ordering within a tab and actual lock lifecycle are stronger evidence than small differences between cross-tab clocks or CDP arrival times.

Each tab retains events in memory and also streams them to the controller. A pre-retirement harvest protects against binding delivery timing. The observer itself has unavoidable overhead, so a clean diagnostic execution does not prove the race cannot occur.

Four scenarios are collected once each:

1. Original linked three-phase sequence: queued saves, stale-baseline clear, then clear followed by save. It preserves original phase ordering and original reads/awaits. No extra snapshots, fresh pages or sampling delays occur between phases. Original expected-versus-actual assertions are retained nonfatally to collect evidence. Any later stages reached after a failure are explicitly marked exploratory continuation, not a pass or retry of that failed stage.
2. Independent queued saves in a fresh empty context.
3. Independent stale-baseline clear, with the two initial records seeded through the production save API before B opens. Both initial views must agree as an explicit setup condition. A failed setup is not repaired by waiting.
4. Independent clear followed by save, with three initial records seeded in the same deliberate way.

Independent single-phase scenarios collect A and B snapshots immediately after the original assertion block, then a fresh same-origin reader in the same browser context. A fixed 1,000 ms later sample is diagnostic only, never a wait-until-pass predicate. The linked sequence defers this sampling until all original phases end or an operational error prevents further phases.

Before the final view, every original and intermediate reader is closed. A new same-origin page is then opened in the SAME browser context, preserving that context's storage. It is observed immediately and at a fixed later sample. The context is disposed only afterward. A fresh storage-isolated browser context is used between scenarios, never as a substitute for the within-scenario fresh reader.

## Interpretation

Read the actual production callback read/write and returned records first, then original reader results, events, fresh views and retirement views:

- If B reads A's saved record, writes both records, returns both, and only A initially reads one, that supports a stale A observation. Later convergence is evidence about that observation, not a retroactive pass.
- If B reads a stale empty value and writes only its own record, that is a lost merge despite lock serialization. A later fresh view helps establish what remains stored.
- After clear, if B reads all old records and writes them back with NES, that is stale read-modify-write resurrection, a product persistence defect.
- If B reads null, writes/returns NES-only, while A initially reads three, that supports an observer-consistency problem. Compare the fresh and post-retirement views before drawing a durable-state conclusion.
- A stale clear that resolves successfully and deletes an unseen save is also a retained failure, regardless of later snapshots.

No script logic automatically classifies these alternatives or makes a product change. The exact raw observations are required for review. At most, this establishes behavior observed in this Chrome run and these bounded fixture schedules.

## Reporting and validation

Output uses `COUNCIL_STORAGE_DIAGNOSTIC_PHASE=` for concise checkpoints and `COUNCIL_STORAGE_DIAGNOSTIC_REPORT=` for the complete bounded evidence. The top-level report separates diagnostic `executionStatus`, original-expectation `reproductionStatus`, and `acceptanceStatus` (not retested; prior v3 failures remain failed).

Every original expectation failure remains in its assertion object, keeps the overall report failed and returns process exit code 1. Later convergence never changes it. Operational failures and unreached phases are separately recorded. Independent subsequent contexts continue after a phase fails when cleanup succeeds. A clean diagnostic gets `observed-no-failure`, never an acceptance pass.

Local validation: JavaScript syntax check and eleven unit tests passed. The added host-orchestration test verifies that linked sampling is deferred and prior failed assertions remain failed. These tests verify observer forwarding, exception/promise identity, absence of extra storage reads, event recording, bounded capture, and failure retention using doubles. They are not real-browser evidence. No local browser/socket launch was attempted. Hosted execution remains pending.

Freeze: independent parent and principal reviews approved the bounded diagnostic. Principal independently reran the ten observer tests before the additional chronology test was added. The script SHA256 is `c3804ab1fc9a6dc55d9c382f0a995846c08b69e6466bfabcf6fc6898f0f37671`.
