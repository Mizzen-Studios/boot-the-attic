# Browser harness correction: semantic frame readiness

## Evidence and diagnosis

Retain failed hosted run `42906929722` unchanged. Its report is at `../../second-life-acceptance-validation-20261110/evidence/browser-reports.json`. The tested product was `a8e7165a83f8728536b2c5f4392dd707f0a5a806`; the parent's full committed gate passed 158/158 checks. The real-WebGL 390×844 and 640×480 first-use layout/focus/contrast scenarios passed. Original compilation succeeded and the lesson advanced to Edit the entry source, proving runtime start and at least one observed frame. The run then failed the harness's `> baseline + 30` presentation-copy wait after 20 seconds.

That count is not a native frame count. In `emulators/browser-gameboy.js:63–81`, one requestAnimationFrame callback advances up to five frames of emulated time and can observe several native video events. It invokes onFrame once after those events. `room.js:446–460` then copies that frame to the display once. The previous harness counted that Canvas2D copy.

The 30-copy threshold was an unjustified settling/throughput requirement, not an application contract. The failed report did not retain the count or rAF timing, so it cannot prove that low FPS, a stalled scheduler or broken instrumentation caused the wait. Default SwiftShader and previously observed poor host rendering make slow delivery plausible, not established. This correction does not relabel the failed run as passing or certify performance.

## Frozen deliverable

- `browser_council_followup_v2.mjs`
- SHA-256: `bda226ae2f8695bf066fbf95e20cf58fe8f145bb689a94715482bb25f5bffe7a`
- Exact reviewed diff: `semantic-frame-v2.patch`
- Diff SHA-256: `40d9e69756c868f002ec0c8cb375f520f414e54e4ad6cdd5f3bc8ee00956a22a`
- Original v1 retained byte-identically, SHA-256 `85b51ace09195457c6e0daba116240dd87bbe86d4f4a3f714defff02449f3718`.

Run against the same complete candidate:

`node browser_council_followup_v2.mjs /absolute/complete/candidate`

Run intentional fallback independently, even if WebGL mode fails:

`node browser_council_followup_v2.mjs /absolute/complete/candidate --fallback`

No production file, timeout cap, security setting, launch flag or underlying runtime was changed. There is no retry of a failed scenario. Each invocation retains its 12-minute hard limit and the existing 20-second CDP/predicate and 120-second build limits. Root owns the already-authorized outer workflow cap and exact-candidate verification.

## Changed acceptance logic

### Exact source-defined readiness

The harness parses all 48 literal TileData bytes from the bounded canonical `ghost-garden.asm` section and checks the expected source constants. It decodes the entire 160×144 no-input image:

- Garden tile 1/2 alternation follows tile-column parity.
- The initial OAM position (80,72) is screen (72,56); the edited OAM X 96 is screen X 88.
- Sprite index 0 is transparent. Garden indices are 0 and 3; the ghost adds index 2.
- Three sampled palette anchors must be distinct and opaque, rejecting a blank screen. Every expected pixel is then compared across all RGB channels and alpha, not just a region or one color.
- A genuine presentation since the relevant build is required, preventing acceptance of an old matching canvas.

After the correct full image appears, a separate later display copy must occur. That separates semantic image readiness from continued native delivery. Elapsed times and observed counts are recorded without an FPS claim. The existing exact 16-pixel original/edited comparison and different compiled cartridge hashes remain intact.

### Input and release remain behavioral requirements

Native keyboard Right is held until an actual changed framebuffer is observed, with bounded timeout and keyup in `finally`. After release, two subsequent presentations flush the source's CopyOAM → ReadInput → UpdateShadowOAM pipeline; two further presentations must remain stable. A stopped renderer cannot satisfy release merely because a sleep expired.

The separate click-only test still emits exactly one click and leaves the product's 100ms pulse unchanged. It uses Left, safely inward after the Right test even if a slow host let the keyboard reach the right clamp. It must actually move the native framebuffer, then stop moving across further delivered frames. The test never extends the pulse, repeats it, substitutes keyboard input or reclassifies a missed pulse as success.

Pause/Resume retains real frame-delivery checks, with later delivery required after Resume. In real 3D, pause and return-from-hidden checks observe an additional scene rAF batch while requiring no native copies. Actual browser target switching still supplies visibility changes; there is no fake visibility event.

### Diagnostics and independent scenarios

Observers forward the original Canvas2D/rAF/cancellation calls without replacing their work. Diagnostics retain bounded native-copy and click histories, rAF requests/callbacks/distinct timestamps, maximum callback duration/gap, last draw age, current visibility, focus, scene state, pause label, runtime state, lesson step and semantic-oracle mismatches.

Predicate timeouts include start/end counters and elapsed time. CDP timeouts and the hard cap include the latest session/target-mapped sample, explicitly labelled stale when it cannot be refreshed. Startup without a document body is safe and reports unavailable observations rather than throwing.

A failed UI scenario remains failed and its unreached checks remain not run. Its browser context is disposed before separate fresh-context Web Locks fixtures proceed. Later independent passes never turn the invocation green: any required failed scenario produces a failing overall status and exit code.

## Verification of the correction

`node --check browser_council_followup_v2.mjs` passed. Six harness-verification tests passed, with zero failures/skips/TODOs, in `semantic-frame-v2-tests.tap`:

1. Real local RGBDS/binjgb accepted original and edited canonical frames. Both reached the exact image after two presentation copies, demonstrating why thirty was not a semantic prerequisite.
2. Blank, opaque uniform, stale-position, wrong-size, individually corrupted RGB channels and alpha corruption were rejected.
3. With an injected one-second scheduler, 59 presentation copies represented 289 native frames. The exact image still matched. This is not a wall-clock/browser performance result.
4. A real-core input probe confirmed a pulse entirely between scheduler ticks can be missed, whereas a hold spanning a tick moves the ghost.
5. Observer wrappers preserved draw arguments/receiver/result, rAF callback receiver/timestamp/result and cancellation.
6. Diagnostics tolerated a document before its body existed.

The test file is `test_semantic_frame_v2.mjs`. It uses local production assemblers/emulation with explicit scheduler/Canvas doubles. These tests do not claim Chrome, real timers, WebGL or device acceptance.

## Product timing risk remains open

The production 100ms click-only pulse can begin and end before the emulator's next rAF tick. The real-core injected-scheduler probe establishes that possible missed-input path. It does not establish its frequency or that the hosted browser actually encountered it. If the new real-browser click-only assertion fails, retain the failure as a product/input-acceptance issue pending the observed timing evidence, not as another arbitrary harness threshold. No product fix was made in this task.

Fresh execution of v2 remains pending with the validator. All previous failed evidence and acceptance boundaries are preserved.
