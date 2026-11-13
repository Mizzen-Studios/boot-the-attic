# Coordinate transfer: genuine Kiro development and reviewed integration

## Product increment

Second Life now offers independent Game Boy coordinate practice inside Learning. A learner chooses one of three new screen-space targets, works out START_X and START_Y, edits the original Ghost Garden and builds the attempt. No solution is inserted. An explicit local check verifies the exact source, native operands, checksums, hardware OAM and all changed pixels using fresh no-input emulator runs. It shows actual before/after frames and can download a minimal measurement receipt.

The experiment is bounded to the canonical single-file Ghost Garden, the pinned RGBDS compiler and binjgb runtime. It is not a general debugger, a grade, a claim of learner mastery, a physical-hardware test or a saved source project. The existing guided 80 → 96 byte lens is unchanged. Other machine lessons remain available.

## Exact baseline and development record

- Base commit: `eb5ba5821e21be8023e03000c757292beee9cb36`.
- Base tree: `5ebcce1e32d21e8404446b73174c84856537d88b`.
- All 2,082 locally available baseline files matched the verified Git blob inventory. Another 2,996 unchanged paths were unavailable locally. This is an isolated partial-copy increment, not a complete release checkout.
- One real Kiro request sent at `2026-11-13T03:20:29.896159+00:00`, completed at `2026-11-13T03:24:10.354098+00:00`, with `end_turn`.
- Session: `sess_969122a7-ba6f-4ce0-9a09-2086d086e55b`.
- Prompt: 40,251 bytes, SHA-256 `77aab2fa227a09473a10c8ec5f55464a680d7ba48abec8f1fc4d6e657dc3ee2d`.
- Response: 83,388 bytes, SHA-256 `bacecb400c4b95ec7240efdc741a14e6838b56a3fcbf4f006c6ac0555c162247`.
- No retry of this request. Process cleanup confirmed. Zero tool events, permission requests or grants.

Full literal request, response, receipt, source manifest, preflight/postflight and tests are under `vintage-workbench-ui/artifacts/kiro-coordinate-transfer-20261113/`.

## Actual Kiro workflow and attribution

The existing real Kiro custom agent `second-life-text` ran with the V3 engine. Fresh namespace checks proved separate mount, PID, user, IPC, UTS and cgroup namespaces. Host home and project checkout were unavailable inside it. Networking was shared for the authorized Kiro service. Tools, MCP, resources, powers and hooks were empty; autopilot and memory reflection were off, content collection disabled. Agent SHA-256: `2ed962fa227d8473427bdc484ca31f025e840a1172ce4dea455056703319f09d`.

Kiro generated the initial requirements, design, tasks, proof module and real-WASM test file. The orchestrator materialized and reviewed them, implemented UI/client/worker integration and additional regression tests, and ran verification. The native built-in Spec agent did not execute tasks, and command hooks did not run. The `.kiro/specs/coordinate-transfer/` documents are Kiro-authored proposals with disclosed review corrections, not fabricated proof of native spec execution.

The JSON envelope contained six unescaped quotation marks in two Markdown fields. Extraction escaped only those envelope characters; the proposed content was preserved. Exact counts are in `extraction-repairs.json`. Raw response bytes are unchanged.

### Corrections to the Kiro proposal

1. Its pixel checker used the enclosing rectangle, which could admit changed pixels between the diagonal sprite positions. It now checks membership in the actual union of the two 8×8 boxes. A targeted tampering regression proves the distinction.
2. It required all four allowed ROM addresses to differ. Two goals have offsetting X/Y changes and unchanged checksum bytes. Both source operands must differ; other differences are restricted to checksum bytes, whose actual value is recomputed.
3. The goal ID is now captured with build copies before asynchronous validation, so later caller mutation cannot redirect the request.
4. Added explicit finite, strictly increasing replay ticks, public goal validation and corresponding regressions. The original stationary-tick loop eventually rejected, but did not meet the stricter monotonic-progress assertion.
5. Corrected negative-zero assertions and the tests' always-four-differences assumption. Both zero-delta-checksum goals now run successfully.
6. Shared goal data, rendered proof fields and application wiring were integrated. The new view/worker/client, stylesheet, room markup/actions and UI tests are orchestrator-authored.
7. Corrected the generated design's unsupported eight-checkpoint claim. This increment records final OAM and actual frames, with source symbols/opcodes verified before replay. It does not trace intermediate register propagation. The draft's Vite/Rollup task was also inapplicable to this static-module application.

These changes do not alter prior historical receipts or claim the current code is an unmodified Kiro output.

## Verification

- Original Kiro proof/tests: 23 of 27 passed, 4 failed. Failures exposed checksum strictness and a negative-zero test assertion.
- Reviewed increment: 47 of 47 tests passed, zero skips. This includes actual pinned RGBDS and binjgb for all three targets, repeatability, forged input rejection, allocation/error/cancel paths, actual worker entrypoint, UI lifecycle and room/controller wiring.
- Related existing suites: 119 of 119 passed, zero skips, covering original byte proof/lens, learning state/UI/studio, first-creation guide and modern workbench. The standalone room harness additionally passed 157 deterministic integration cases on the final source. Total executed focused/related cases: 323; reviewer reruns are not added to that total.
- All three fresh real-WASM outcomes measured 108 changed pixels. South-east changes four ROM bytes; south-west and north-east change two because their checksum deltas cancel. Exact hashes, OAM, target geometry and byte differences are in `wasm-measurements.json`.
- Independent regressions against the retained original draft fail as expected for bounding-box leakage, mutable goal identity and the stricter immediate monotonic-tick rejection contract. These diagnostic failures are not counted as final failures.

Command profile: `node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-reporter=tap --test-concurrency=1` with the test files listed in the spec tasks and retained TAP logs.

Independent engineering review identified and led to fixes for old-box background restoration and an initial prediction prerequisite trap. The transfer now captures its own same-build/same-epoch baseline independently; explicit source replacement still uses normal confirmation. Reviewed specs were aligned with the actual separately compiled-build boundary. Independent re-review approved all three corrections with 47 new, 74 related and seven additional baseline scenarios passing.

Final scoped Chromium fallback acceptance passed without a blocking product finding. It verified fresh practice without confirming a lesson prediction, manual edits, actual before/after frames, a receipt saved on disk, wrong-target and unrelated-source rejection, and after-success target/source/panel invalidation. The desktop viewport was 1180×757. Compact 820×417 was partially exercised; portrait, complete compact journey, browser cancellation/mid-flight race timing, WebGL and physical-device acceptance are not claimed. The source, native and frame hashes in the downloaded browser receipt match independent Node replay evidence exactly. Eleven changed JavaScript files also passed syntax checks.

Focused checks do not establish the full aggregate gate. No publication, deployment or submission is claimed by this implementation report. The manifest must be regenerated during combined integration, and the bounded Kiro development-context budget must remain intact. See `browser-acceptance.json` for the exact scoped summary; screenshots are not included in this bundle.


## Free allowance and cost boundary

Authenticated account screenshots verified Kiro Free and the `kiroween-2026` bonus: 17.08 of 4,000 credits used, 50 days remaining. The portal describes overages for paid plans. After the run, refreshed estimated usage still displayed 17.08; exact request consumption is unknown because accounting may lag. No billing settings changed.

Simular reported plan `free`, 4,922 remaining credits, no paid period and no included monthly-plan box. Current official Box pricing describes a 5,000-credit free grant and awake-time credit metering; existing credits covered this bounded authorized run. No plan change, paid top-up, model-gateway call or paid fallback was made. The box was hibernated promptly after evidence transfer. Credit balance stayed displayed at 4,922; do not interpret rounded or delayed accounting as zero resource use.

Official pricing context: https://www.simular.ai/alternatives/orgo-vs-e2b-vs-daytona . Tool billing evidence is account-specific; the public pricing page does not identify the origin of each credit in the wallet.
