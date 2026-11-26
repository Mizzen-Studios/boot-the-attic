---
name: boot-the-attic-3d-qa
description: Run real browser WebGL tests for Boot the Attic's 3D room. Use when changing or checking the scene, PCB teardowns, mobile or landscape layout, console interaction, renderer crashes, or private preview releases.
---

# Boot the Attic 3D QA

Use the latest tested revision from `Mizzen-Studios/second-life-retro-workbench`. Start with `vintage-workbench-ui/docs/ROOM-WEBGL-TEST.md`. From that exact checkout run `tests/test_room_actual_entry_webgl.cjs` for full app boot and `tests/test_room_webgl.cjs` for the wider isolated scene checks. Use sandboxed Chrome for Testing with ANGLE SwiftShader (CPU WebGL); it does not require a GPU, OpenAI inference credits, or a paid browser service. Prefer an existing verified browser binary. If missing, use the official pinned download from the project docs when permissions allow. Never weaken the browser sandbox or bypass the repository or preview login. Do not start Work or Codex tasks, or use any unverified quota-consuming route.

1. First prove WebGL2 and nonzero real draw calls. App fallback, a renderer double, or HTTP 200 is not 3D evidence.
2. On the actual page, check desktop keyboard focus and a first-tap physical screwdriver open and close at 390×844 DPR 3, then repeat after rotating. Separately run the isolated mobile scene checks across all seven machines, the landscape/portrait round trip, and repeated teardown cycles. Check actual screenshots for clipping, occlusion, floating parts, and incorrect placement. Use the geometric regression suite for broader viewport and part assertions.
3. For affected areas, extend the real browser test: cold load/reload; shelf switch and input; desk, screen and IDE focus; keyboard/touch/drag; component hover/tap; resize or close while busy; repeated cycles after a warmup. Use the actual-entry runner for application wiring and the isolated runner for deeper scene paths. Capture errors, context loss, failed asset requests, and the exact interaction and viewport. A hang or fallback is a failed 3D test, not a pass. Fix reproducible crashes first and keep a regression that fails before the fix.
4. Before switching the private preview alias, verify the candidate serves the expected commit and complete module dependencies, including all nested NES vendor JS. Vercel can truncate file listings. Do not infer a dependency exists from the entry HTML or add a progress page to the site.

In reports distinguish CPU browser WebGL, full deployed app, and a real phone GPU. Do not claim complete PCB geometry from interaction tests. Run this for relevant changes and before promoting preview builds, not as an unattended job unless separately authorized and confirmed not to use the user's OpenAI usage quota.
