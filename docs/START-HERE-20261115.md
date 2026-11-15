# Start here: choose a first creation

## What changed
The first workbench rail item now opens a compact optional choice: **Draw a game** or **Remix SNEK**. The former opens the existing Game Foundry; the latter browses the bundled SNEK source in the existing Library. Neither choice applies source or builds anything. Existing explicit review/apply and guarded editable-copy steps remain required.

The eight-step Game Boy native round-trip lesson is available under **Explore Game Boy source**. Learning's existing native-guide link opens it directly. Simply opening Start here does not start collecting lesson run/frame checks. Closing and reopening preserve already-earned checks.

Five production paths changed: first-creation-guide.mjs/css, room.html/js and modern-workbench.mjs. The previous Challenge Capsule and staged visual-preview modules are unchanged. Two legacy lesson tests now explicitly expand the native lesson or expect the new entry focus. The shared DOM fixture's dialog[open] selector now checks DIALOG rather than treating every open DETAILS element as a modal; an independent regression rejects the old selector.

## Base and genuine Kiro contribution
Integration base: abb280c487171acc651bf2e71ba69c30bee97242, tree 97fb99aa3c1ca2274c26bf12722d3b72acd1aef1. GitHub blob identities for all eight replaced paths match the captured pre-edit baselines; see base-verification.json. Kiro's original packet/receipt truthfully names the earlier 1d4f85d4 base. The five production inputs are byte-identical in abb280c, and this later verification does not rewrite that receipt.

Kiro CLI 3.1.0 produced one full module proposal plus exact integration snippets on the owner's Simular box, 2026-11-15 14:46:00–14:46:54 UTC. This was a real independent Kiro session with one prompt, not a simulated response. It was bounded text-only: no tools, file writes or tests by Kiro. The integrator applied it, added explicit lesson-opt-in activation, availability/focus guards and native-disclosure styling, then ran checks. Kiro's unmodified original response and receipt are retained.

Free-credit evidence: authenticated Kiro account portal displayed Kiro Free at $0/month, monthly 50/50 used and bonus usage 25.04/4000 before, 26.08/4000 after. Remaining displayed bonus allowance was approximately 3,973.92; portal usage may lag. Simular displayed its free plan with 4,539 credits at the postflight check. No plan, paid usage, overage, payment or billing setting was changed.

## Verification
- Independent new actual-controller suite: 42/42 pass. Covers dirty source and selection, live runtime, all busy guards, repeated/stale clicks, visible focus/Escape, compact navigation, map/drawing preservation, late Library fetch/copy cancellation, and lesson opt-in evidence.
- Independent surrounding controller/contract suites: 198/198 pass, including those 42. The separately run existing Room baseline passes all 157 deterministic cases.
- Final combined Capsule/preview/creation/entry local suite: 165/165 pass, no skipped cases. This includes all 99 prior capsule/preview cases and 66 creation/entry cases.
- Remote reconstructed runtime: 73/73 controller/state cases pass, including all seven native-playback-controller cases that the partial review fixture could not import. They use state/runtime doubles and are not native replay claims.
- Actual native regression: 4/4 Capsule cases pass through production ca65/ld65 and JSNES.
- Actual Game Boy native round trip: 1/1 passes through production RGBDS and binjgb, verifying 80→96 moves the sprite exactly 16 pixels, 108 changed pixels, and identical exported/reimported frame SHA-256 2c67c2b79d1028b17622f0ab72a89a0eabd6c2513e758987ad13ace1d529debe. All eight guide model steps complete.

These counts overlap and must not be summed as unique tests. Logs and reviewed hashes are retained alongside this report.

## Actual desktop browser acceptance
Simular Chrome on localhost:8787, served by the existing CSP-enabled server, with exact five production files overlaid:
1. Entry is closed on boot. Full workspace shows Start here first in the rail; opening displays the two short choices and a closed native source-lesson disclosure (entry-desktop.jpg).
2. Draw opens existing Game Foundry with the sprite mode retained and no source application/build.
3. With a distinct unsaved source marker, Remix opens SNEK in Library and verifies the local pinned source. Original source and Game Boy target remain, with Idle and Unsaved edits still shown. Editable-copy and guided-remix buttons remain separate, unclicked actions.
4. Library Close returns focus to the visible Library rail button. The native Game Boy disclosure opens the existing lesson; Escape closes the entry and returns focus to Start here. The unsaved marker remains unchanged.

The local reconstructed runtime reports its 3D room unavailable; these are actual desktop workbench/fallback interactions, not 3D-scene acceptance. Physical mobile, assistive devices, forced-colors and the final protected hosted deployment remain separate checks. No new whole-project judge score or 9/10 claim follows from these bounded results.
