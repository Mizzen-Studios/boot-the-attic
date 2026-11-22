# NES replay explorer | November 22, 2026

The explorer lets the learner step between completed native RAM readings or jump to the first changed byte. Each step compares previous and selected NES RAM against the unchanged cartridge byte. It reads the existing validated trace; navigation does not rebuild or rerun the emulator, and no result appears before an explicit trace or prediction check.

## Kiro contribution

- `second-life-principal-replaytransition22-specialist` wrote the exact shipped pure change detector. Named child states: pending, in progress, completed. Frozen input base `e9d18bc3f7542b7411181360a705f11a6a873e99`; response SHA-256 `f17d6a9c925f82cfa057eea805de773563743bee6003f34f0e87c51ee64eaa31`.
- `second-life-principal-replaycritique22-specialist` reviewed accuracy, accessibility, stale state and early reveal. Named child states: pending, in progress, completed. Frozen input base `e9d18bc3f7542b7411181360a705f11a6a873e99`; response SHA-256 `faf1faf7a52f34c78349b60cf766aa55bf3e3e234b7f365952f09175614a2371`.

Exact shipped module SHA-256: `9ea7fac750fd0f6107dac15d291caeb6016ad71e2ba0c4fa60e7c5d1f1452bc8`. Kiro did not integrate the UI, run the tests, or visit the browser. The browser controls, lifecycle checks and independent testing were integrated separately.

## Verified local walkthrough

Fresh Chrome at 390 × 844, emulated touch and flat fallback. The learner drew the sprite, collected one signal, and committed a deliberately wrong prediction. Previous checkpoint showed RAM $02 at frames 76 and 84. Jump to byte change showed frame 84 RAM $02 and frame 92 RAM $00, with cartridge $02 in both views. Next was disabled at the final checkpoint. Save, explicit import replacement, re-verification and native cartridge playback passed. No uncaught errors. This is local browser emulation, not hosted or physical phone acceptance.

Desktop software WebGL also passed the new explorer sequence through the byte-change jump and then saved and reopened the capsule. The overall desktop harness timed out during re-verification after reopening; no full desktop round-trip pass is claimed. The portrait touch run completed that round trip.

The changed byte is first **sampled** at frame 92, not necessarily first written at that exact frame. The replay applies four press frames and four release frames per attempt and reads RAM at the resulting checkpoint.

The complete offline gate passed all 283 configured suites with full inventory and exit 0 on clean frozen runtime `45b7dccb9a095d29bd45e84b61b764dff32cf31e`, tree `e39d5be1ea49e7a29fcb5c620b751616f80f2ec5`. This is not hosted browser acceptance.

## Candidate follow-up: try another move

A private Node feasibility run used the saved synthetic challenge and production bundled compiler, JSNES core and trace validators. Both routes share the first three Right inputs and an identical generated source and cartridge. At the fourth input, Right produced RAM $00 and two signals remaining; Left left RAM $02 and three signals remaining. Both sample at frame 92 and cartridge stays $02. Each route has separately validated input and frame hashes; the shared source and binary hashes match. This verifies that the alternate outcome is measurable, not that comparison controls or transport have shipped. A future implementation should retain the frozen verified baseline, give the alternative independent identities, cancel on edit or close, and require a prediction or explicit reveal without extending the main judge route.
