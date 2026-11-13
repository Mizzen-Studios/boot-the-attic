# Guarded route-verified NES playback

Private checkpoint based on `e0b827a153e1216336e6e19d5c76afb0978991b6`. This increment closes the gap between an isolated native route proof and live play of the exact verified cartridge. It adds no emulator, model call, paid service, or automatic source replacement.

## Try it

1. Open Create, enable Playable signal quest, choose Test map, and record a route.
2. Choose Verify route on NES. Inspect the actual native frame, checkpoint comparisons and exact exports. A matched incomplete route is labelled exit not reached.
3. If needed, Choose NES to play. The normal unsaved-source and media guards apply. Choosing does not start anything.
4. Choose Play this verified NES cartridge. Confirm replacement if an imported file or run already exists. The live game begins at reset, not the proof finale. Your editor and drawing remain unchanged.

The target, cartridge/source/input identities and route scope remain visible. Normal on-screen controls, keyboard capture/release, Pause/Resume and Stop use the existing runtime. A changed route, map, drawing, panel, source or navigation invalidates an in-flight handoff. Failed launch restores the previous selected native/export identity only if no newer import replaced it; it does not claim to restore a stopped previous run.

## Final integrated checks

- All **472 Node tests in 44 files / 24 suites** passed, with zero failures, cancellations, skips or TODOs. The included Room harness also reports **157 internal deterministic cases**. These counts overlap focused and prior milestone suites.
- All **3 static HTTP route tests** passed.
- All **737 available runtime files** match the source inventory exercised in the browser, including the final cancellation-status correction.
- Independent review passed the preparation, source-preserving switch, replacement/rollback, exact-byte and obsolete-launch boundaries. Seven additional race checks passed.
- Actual native tests compile with bundled ca65/ld65 and replay in JSNES. Fake DOM/runtime-controller tests are explicitly labelled and are not presented as browser evidence.

Configured Node host flags: `--wasm-num-compilation-tasks=0 --no-wasm-tier-up`; test concurrency 1. Earlier failed test logs remain in the Kiro evidence. A test-only abort timing race was corrected with an explicit validation-ready latch before the final integrated run.

## Actual browser acceptance

The final [browser receipt](vintage-workbench-ui/artifacts/world-playback-integration-20261113/acceptance.json) records Chromium flat-room behavior at desktop and 392×364 CSS pixels through normal window resizing/200% zoom, not a physical mobile device. It verifies:

- Dirty Game Boy source Cancel/Save switching, durable saved-source recovery, and no autoplay.
- A 32-attempt/33-checkpoint native proof and exact source/cartridge/receipt downloads.
- Explicit live reset with three signals, exact matching identities, and unchanged NES editor.
- Declined replacement retaining the existing live run; route edit/panel close invalidating proof actions.
- Native held on-screen pointer movement, capture/Escape, Pause/Resume and Stop.
- Pending-launch cancellation with no late unlabelled live run. The stale loading message found during review was fixed and retested.
- A readable, focus-visible compact Play control with no horizontal document overflow.

**Native keyboard movement remains unverified in the managed browser.** Synthetic arrow input did not establish displacement, although capture/release worked and held on-screen input visibly moved the player. The retained `live-after-input` observation in the original browser report is not proof of keyboard movement. This release does not claim a complete keyboard-gameplay pass.

Hosted acceptance is performed after publication and retained separately so local results cannot be mistaken for deployed behavior. The source/cartridge/frame hashes for the default winning route are unchanged from the previous verified milestone.

## Genuine Kiro contribution

One genuine text-only Kiro request produced the helper, expanded proof view and test drafts. [The authorship record](KIRO-WORLD-NATIVE-PLAYBACK-RUN.md) preserves its exact original response, substantive defects, reviewed corrections and separately attributed room/UI integration. This is development-time assistance, not a runtime Kiro integration or native Spec-agent/hook claim.

## Release boundary

The complete Git tree and manifest are maintained by a reviewed delta over the exact parent, with no deletions. **3,167 unchanged parent files remain unavailable locally**, including nine unchanged runtime archives preserved by exact prior Git/content references. The current runtime tree contains 746 files; the existing 15 security overlays are retained unchanged for the protected preview. Historical test-regenerated DOS captures are excluded from this delta.

No full clean-checkout/licensing aggregate, public distribution clearance, current 3D, physical-device/touch, screen-reader, every-route, all-emulator or keyboard-gameplay certification is claimed. The proof is unsigned, local and limited to the captured route and observations. No production deployment, account/security/billing change or competition submission is included.
