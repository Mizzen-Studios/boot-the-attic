# Follow a map cell: source, cartridge and observed RAM

Baseline: `d9be71dcc6bcdff443c4948b3918e758f5e5a58a`, tree `97a5357f06666c203c455f3f708bda946c66a8a7`.

This optional experiment connects a World Foundry cell, including a repaired wall, to its exact generated assembly data token, compiler-linked cartridge byte and directly inspected NES RAM. It adds an inspectable explanation to the existing repair-and-replay journey. It is not evidence that learners understand assembly or that the product deserves a particular competition score.

## Try it

1. In Create, choose **Playable signal quest**. Edit a map, or use **Try a repair challenge**, preview a generated map and explicitly replace the current map. Remove one wall, preserving the start, signals and exit.
2. **Test map**, record your own route, then **Verify route on NES**. A matched route need not be a winning route; the existing repair award still separately requires a native win.
3. Open **Follow a map cell: source → cartridge → RAM**. Nothing runs on opening. Select a map row and column, then press **Trace this cell**.
4. Inspect the source token and line, ROM file offset, CPU ROM address, and distinct RAM address. Choose a replay checkpoint to compare the measured RAM byte with the editor's expected byte. Try a signal: ROM keeps `$02` while RAM becomes `$00` after collection. Try the wall you removed: the repaired floor is `$00`.
5. The optional **Download cell trace** saves an unsigned explanation record. It is not accepted as an imported proof or repair award. Editor source and live play remain separate.

## What is actually measured

The new disposable Worker recompiles canonical generated source with the existing pinned ca65/ld65 WASM, adding debug information. Its source, cartridge, input and final-frame SHA-256 identities must equal the current verified route. It does not assume debug builds will always be byte-identical: differing builds fail the identity check.

The parser binds unique global `WorldData` and `world` symbols to exact source definitions, segment ranges and source-row spans. It derives ROM file offsets from actual linker output offsets and symbol addresses. It checks all 192 actual ROM bytes against the canonical map table. It does not search the cartridge for a repeated byte pattern or treat file offsets as CPU addresses.

The unchanged production JSNES route executor runs the same captured input. A core wrapper immediately copies the actual 192-byte RAM map at every checkpoint. The main thread revalidates the fresh proof, linkage, every copied snapshot hash and actual frame count, then reads the selected byte from that copied snapshot. Initial frame 60 and subsequent eight-frame input attempts are checked explicitly. The editor model's value is labeled expected; the copied core value is labeled measured.

The compiler Worker and pinned local runtime remain the execution trust boundary. Self-consistent metadata, hashes or JSON are not independently authenticated execution. The experiment supports this generated program, not arbitrary assembly, physical consoles, instruction-level tracing, anti-cheat certification or learning grades.

## Actual Kiro contribution and corrections

One bounded Kiro CLI v3.1.0 development request ran on the owner's Simular box, completing on 2026-11-15 at 16:40:29 UTC. The Kiro agent had an empty tool catalog, no MCP servers or hooks, autopilot and memory reflection off, and content collection disabled. It produced the initial pure linkage parser plus a Worker/replay design critique and adversarial test suggestions. It did not run tests, use a browser, edit this checkout or spawn additional agents.

The integration author implemented the Worker, result validator, client, UI and wiring. Separate independent reviewers wrote and ran the parser/native and lifecycle/transport tests. Review exposed four accepted metadata ambiguities in the initial Kiro parser: a parented global scope, a BSS file offset without an output filename, and duplicate source records for each of the two symbol definitions. The integration author corrected those cases and additionally hardened root property descriptors and typed-array own properties. All now have passing regression tests.

The [original response](kiro-world-cell-trace-20261115/kiro-original-response.txt), [original parser proposal](kiro-world-cell-trace-20261115/kiro-original-proposal.mjs), [input and hashes](kiro-world-cell-trace-20261115/kiro-input.json), and [sanitized execution provenance](kiro-world-cell-trace-20261115/kiro-provenance-summary.json) are retained. The original receipt is preserved unchanged locally, but is not included here because it also contains nonessential account-usage observations. The summary records its exact digest and retained execution fields. The receipt's pending-review outcome describes the point at which generation finished; the independent reports below document later review. Do not attribute the integration corrections or executed tests to Kiro.

Authenticated Kiro portal checks were recorded before and after generation. No plan, payment or overage setting was changed. Nonessential account and credit-usage figures are omitted from this publication; the provenance summary records exact digests of the unchanged local observations without claiming repository access to those originals.

## Verification

The final serialized run over all 56 materialized test/helper files passed **933/933 Node test-runner entries**, 24 suites, zero failures or skips, in 102.9 seconds. This includes the 216 new focused cases and neighboring tests, rather than adding them again. Room also reports 157 internal deterministic checks. See the [complete materialized-run log](kiro-world-cell-trace-20261115/final-materialized-regression.log). This remains a scoped partial-fixture run, not the repository aggregate.

- **216 new focused cases passed locally and on Simular**, zero skips. This is 110 parser/native cases plus 106 result/client/view/production-Worker cases, not the sum of overlapping review totals.
- The parser/native review exercised all 192 cells, actual alternate-linker relocation with unchanged canonical source, four repaired worlds and 228 native checkpoints. A separate maximum route produced 257 snapshots, 49,344 copied RAM bytes, and final frame 2,108. It checked native mismatch, malformed metadata, identity changes and cleanup on interruption.
- The lifecycle review checked hostile descriptors and shapes, synchronous defensive copying, stale/duplicate/late messages, abort during validation, timeout, selection and close invalidation, detached controls, exact JSON exports and parent proof integration. Fake DOM and fake Worker cases are explicitly distinguished from real execution.
- Actual production Worker tests used the existing file-only Node host. A three-checkpoint fixture transferred 40,976 cartridge bytes, 245,760 framebuffer bytes and three independent 192-byte snapshots; outgoing buffers detached, while the original proof remained intact. Only the local compiler assets were requested.
- The separate adjacent native-proof/repair run passed 169 entries. The Room harness passed all 157 internal deterministic cases. These are not additional disjoint totals beyond the broader run recorded with this package.
- The first Simular test attempt lacked an unchanged test-host helper: 209 passed and seven transport tests failed before the Worker could load. After copying that exact existing helper, the entire 216-case rerun passed. No product change or timeout increase was made for that fixture gap. Both logs are retained.

See [parser/native review](kiro-world-cell-trace-20261115/independent-cell-review.md), [lifecycle/transport review](kiro-world-cell-trace-20261115/independent-cell-lifecycle-review.md), and the [Simular final log](kiro-world-cell-trace-20261115/remote-cell-final.log). Their hash manifests identify the reviewed source.

## Actual local Chrome acceptance

The final source was served on loopback with the existing restrictive static-server CSP. All 750 materialized source/assets matched the local candidate exactly. The Simular runtime also held nine additional source-provenance archives absent from the partial local fixture; those extra archives were not used for this journey.

Through the actual UI, the tester generated challenge **280974664**, explicitly used its map and changed wall cell **118**, row 8/column 7, to floor. The test-only independent search supplied a 52-attempt acceptance route; the application itself supplies no winning route. Native verification reached all three signals and the exit. The trace measured 53 checkpoints.

- Signal cell **83**, row 6/column 4: generated source line **295**, character **19**, `$02`; ROM file **$0283**, CPU ROM **$8273**, RAM **$0353**. RAM was `$02` at frame 60, became `$00` after attempt 46 and remained `$00` at the final frame 476. ROM retained `$02`.
- Repaired floor cell **118**: generated source line **297**, character **31**, `$00`; ROM file **$02A6**, CPU ROM **$8296**, RAM **$0376**. The actual final RAM reading was `$00` at frame 476. See the [screenshot](kiro-world-cell-trace-20261115/browser-floor-observation.jpeg) and [accessible-state observation](kiro-world-cell-trace-20261115/browser-floor-observation.json).
- Opening alone showed the no-work status. Changing row/column removed the old trace. Closing the Foundry cleared the trace and route; reopening required recording and verifying again. The same repaired map remained. Keyboard checkpoint selection worked, and the unsaved source marker remained untouched.
- **One cell-trace JSON downloaded successfully.** Its four reference identities exactly match the [existing native proof identities displayed in Chrome](kiro-world-cell-trace-20261115/browser-identity-observation.json). A subsequent proof-receipt download triggered Chrome's multiple-download permission prompt. That permission was not granted. An older same-named receipt was identified as old and excluded; no second current receipt download is claimed.

The [downloaded signal trace](kiro-world-cell-trace-20261115/browser-cell-trace.json) records input `e27dd6caba7ca1f657b5691e120deb7d72809b21302b2e32ea0d855f62164eb0`, source `70ff1252167891f53d95c81436bdd87fb129c0ae26d9c79b92c2f0188fe01129`, cartridge `a4255bcbad9f645bf5bac9a2b7d9754e0dca382f5e130d2edcf9a6031267e815`, and final frame `10e6e32719b3d4dbc4aa013a66397d871dda8a38d067206e64deb1b080cd5b45`.

## Scope and release boundary

Only three existing files change: the native proof view, its CSS and the Room VM test harness. New modules and tests are separate. The prior proof format, compilers, core emulator, repair generator/award rules, editor document and live-play implementation are unchanged. No service, dependency, account requirement, upload flow, telemetry or storage was added.

This is a hash-verified partial materialization, not the complete clean checkout required by the repository aggregate. The full aggregate and hosted CI were not run. Local Chrome acceptance is not acceptance of a new protected deployment. The observed 3D-room-unavailable fallback remained separate from the working editor/Foundry/native route. Mobile and physical hardware were not tested. Publication, hosted interaction, public access/licensing review, learner validation, presentation video and submission remain separate work.
