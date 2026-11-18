# Docked panes and Kiro error boundaries
Baseline: 3dc5d6d7c548f9c837cdaf3addc8a8017e643ed0.

Library joins the shared support-column resize handle. Output gains a top-edge resize handle using the same axis-aware controller, with pointer capture, scale conversion, keyboard arrows, Home/End, cancellation and accessible size values. Compact support views remain full-width; Output may resize vertically while visible. Preferences last for the current page session. This is docked resizing, not floating windows.

Kiro API responses must be non-array JSON objects. Invalid model proposal text no longer falsely resets a verified connection; postresponse account restrictions remain visible. If source application succeeds but the following local build fails, the UI identifies that source was applied and offers Undo only when still valid. No silent retry or source mutation on malformed responses.

Independent checks:
- 135 Node test entries passed across resize, malformed responses, apply/build, stale state, source diff, handoff, room, modern IDE and surface contracts.
- Seven icon regressions passed. A previously overbroad assertion was narrowed to actual icon rules so legitimate hidden resize handles do not falsely fail it.
- node --check passed for the resize module.
- Full aggregate gate remains unverified because this executor has an exact reconstructed source/test slice rather than canonical Git checkout.
- Hosted browser access is available. The prior protected page reports 3D unavailable; no real3D/mobile acceptance is inferred from DOM tests. Postpublication browser verification is reported separately.

Authorship: assistant implementation, with Kiro principal review findings explicitly informing the error-boundary fixes. No hosted Kiro admission enabled. Existing all-deployment SSO and 15 guard/config overlays preserved.
