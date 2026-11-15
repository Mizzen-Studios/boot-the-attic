# World repair challenge: genuine Kiro contribution and native evidence

## What changed

An optional **Try a repair challenge** section in Game Foundry's **Playable signal quest** creates a new maze to repair. The learner previews it, explicitly chooses **Use this challenge map**, removes one wall with the existing map editor, and finds their own route. No solution or keystroke script is shown. The existing **Test map** is an editor simulation; only **Verify route on NES** can award **Repair verified** after a fresh real native result reaches the exit with all signals collected.

The current drawing, unrelated source document and live game remain separate. Map Undo works. Multiple legal wall removals are accepted. This complements, rather than replaces, the existing three fixed Game Boy coordinate-transfer exercises. There is no new runtime service, model request, account, payment, automatic storage or mandatory first-use step.

Base: 23180a0a829c0895904a03fca471ad0f129b3b4b, tree a60b677e4d1ef050e8b4cd756d0d2ae84331fafc. Six production files are new/changed, with one existing Room test-harness binding update and seven new test/helper files. All 798 unchanged materialized input files match the verified base Git blobs; all 744 browser-served source files match this candidate exactly. This partial workspace is not a clean full repository checkout.

## Try it

1. Open **Create**, choose **Playable signal quest**, then expand **Try a repair challenge**.
2. **New repair challenge** only previews. Inspect the generated map and replacement notice, then choose **Use this challenge map** or **Cancel**.
3. In **Paint world map**, paint exactly one wall as **Floor**. Keep the player start, every signal, exit and other tile unchanged. The goal explains whether the edit obeys those rules and is reachable.
4. Choose **Test map** and find your own winning route. Use arrows or the four movement buttons. Blocked attempts count toward the 256-attempt limit.
5. Choose **Verify route on NES**. Completion requires every native checkpoint to match, all signals collected and the exit reached. Inspect the native frame, exact identities and downloads in the existing proof panel.

Changing captured map/drawing/route, restarting/ending a test, closing Foundry, switching composition mode, using another challenge, cancellation or stale/failed verification clears completion. Editing the separate source document does not alter the captured Foundry cartridge. Generic saved capsules retain map, drawing and route, not a repair seed award. Completion is session-local, unsigned evidence for one route, not anti-cheat certification or a learning grade.

## Genuine Kiro authorship

Kiro CLI 3.1.0 on the owner's Simular box completed one bounded text-only development request at 2026-11-15 15:40:18–15:42:06 UTC. It received exact source excerpts and the proposed challenge constraints, then returned the complete seeded core plus review findings and observer/test guidance. It called no tools, changed no files and ran no tests. Exact input, original response and receipt are retained in [the evidence directory](kiro-world-repair-20261115/receipt.json).

The integrator applied the generated core, added the UI and observer wiring, and corrected issues found by independent testing: non-enumerable candidate fields, a baseline array with a trailing hole, and focus remaining inside a hidden staged preview. The published code is Kiro-assisted, not a claim that Kiro wrote the whole project or executed its specs/hooks/tests. The existing engine, compiler and proof validator were reused unchanged.

Authenticated portal evidence showed Kiro Free at $0/month, monthly 50/50 used, bonus 27.18/4000 before and 28.92/4000 after this request (3,971.08 remaining, 47 days). A separate read-only DOS review afterward consumed its own session and is not attributed to this feature. Estimated usage can lag. Simular remained free, showing 4,439 credits when checked. No plan, billing, overage or payment change occurred.

## Independent verification

- **99/99 new targeted cases, zero skips**, both locally and on the Simular box. Includes 14 core, 43 view, 21 Room/controller, 5 native and 16 observer cases. The Room/view tests use explicitly labelled doubles, not browser evidence.
- Independent BFS checks 128 distinct seeds and all 15,872 candidate wall removals, finding 1,285 valid repairs. This is sampled seed coverage, not exhaustive coverage of all uint32 seeds.
- Actual ca65/ld65 compilation plus production JSNES execution checks four distinct seeds at every native map byte and 232 checkpoints, including blocked moves and stable post-victory behavior. Every run collects three signals and wins.
- Independent observer tests execute two alternative repairs of seed 0 through real compilation, replay and result validation. Wall 34 takes 70 attempts; wall 131 takes 72. Both complete with different cartridges. A genuine matched but unfinished route does not complete the challenge.
- **343/343 broader scoped tests, zero skips**, including the new cases, capsule, playback, Foundry/import, first-creation and native regressions. The same run also executes the Room baseline's 157 internal deterministic cases. These counts overlap with the 99 focused cases and must not be summed as disjoint totals.
- Independent second review: 99 new + 131 adjacent cases, source identities rechecked, no blocking defect. See [the review](kiro-world-repair-20261115/INDEPENDENT-REPAIR-REVIEW.md).

Run the focused suite from vintage-workbench-ui:

    node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 tests/test_world_repair_challenge.mjs tests/test_world_repair_view.mjs tests/test_world_repair_room.cjs tests/test_world_repair_native.mjs tests/test_world_repair_observer.mjs

## Actual Chrome acceptance

Current candidate source was served only on loopback in the owner's Simular box. A fresh browser-generated seed 1549059667 was previewed, then explicitly loaded. An independent test oracle, not the generator or UI, found a valid repair at zero-based tile 24 (row 2, column 9) and a 34-attempt route. Actual UI keyboard input painted that wall and recorded the route. Editor victory alone did not show **Repair verified**. The existing browser Worker then compiled/replayed all 34 attempts and the UI awarded completion. An unsigned verification receipt was downloaded and its full identities checked:

- Input: 7d9f5da86759dd36bfda6f313a2860e3ce5dea852d6413cf88be3f6be20eeef8
- Source: 5d8808f342b0eaa8185d043d2ff689f9a1a7354cce8f16fee14e2e4c4dbb3bad
- Cartridge: f264dd888daa07adae65b5c27cde718425df75a65b608dc718a3f1c7610d3718
- Frame: cb4e8ffdfc56e052aa9b816464d6a10d664ea8eca871e889fe84d66f0e27e684

The unsaved source marker remained unchanged throughout. **Restart test** cleared completion and restored three uncollected signals; closing Foundry returned focus to **Create**. A prior browser pass also checked a different generated 54-attempt solution, Cancel focus and complete textual map. The final candidate's read-only preview screenshot, accessibility observations and receipt are retained separately. No JavaScript proof injection was used for browser acceptance.

The local 3D room was unavailable, as on earlier reconstructed fixtures; native controls and this challenge remained functional. This is not hosted-preview, live launch, physical NES, full-WebGL, every-browser or target-user acceptance. Publisher must independently integrate on fresh main, preserve unrelated work and verify the protected preview. No video, submission, public release, user study, efficacy result, score guarantee or prize prediction is claimed.
