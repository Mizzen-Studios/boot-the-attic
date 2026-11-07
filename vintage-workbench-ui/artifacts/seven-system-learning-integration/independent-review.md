# Independent integration review

Reviewed source merge `6dada09ab90616c0b455d027bb6ea78e0dd96089` on
`feature/seven-system-learning-integration`, then the focused correction below.
Compared DOS+C64 `b002cbe`, Learning `a80f5bf`, joystick-screen `743171e` and shared
base `0ed983d`. No repo-local `.agents/skills` directory was present.

## Result

One Learning/surface focus defect was reproduced and corrected with the
integration owner's approval. No remaining consequential scoped source or
semantic-merge defect was identified. This is an offline source/protocol review,
not release approval or real-browser acceptance.

### Corrected: returning to compact Learning focused hidden source

With Learning open at compact width, visiting the vintage screen and returning
through the editor shortcut or Machine tools called `focusEditor()` without a
Learning branch. It selected `#source` even though Learning CSS hides the source
workspace. The same gap affected full-window restore if the remembered source
field had become hidden. The existing focused suite did not cover this path.

The one-line production correction in `src/room-surfaces.js` routes compact
Learning focus to `#learningAction`, or to the always-enabled `#learningSelect`
while the action is disabled. Valid remembered fields still win. Wide docked
Learning still permits focus in the visible editor.

The new 17 assertions in `tests/test_room_surfaces.cjs` cover the editor shortcut,
Machine tools, direct focus, machine navigation out of full window, repeated
full-window/resize transitions, busy action fallback, rejection of a remembered
hidden source field, preservation of source/selection/scroll, and wide-screen
behavior. The pre-fix assertion failure is retained in
`independent-learning-focus-before.log`; the corrected suite passes 441 total
surface assertions in `independent-learning-focus-after.log`.

## Preservation and semantic review

- All seven machine catalog entries remain live with their real compiler and
  runtime adapters. Native validation gates and advertised limitations remain.
- All emulator/compiler, native-build, vendor, DOS workspace-page and machine
  catalog files at the reviewed merge are identical to `b002cbe`. C64 input
  modes, joystick ports, validated SYS imports and opt-in muted-by-default SID
  remain intact. DOS shell/files/MZ/disk-export/speaker capabilities stay in the
  separate DOS workspace; the room retains NASM source and `.COM` workflows.
- Learning curriculum, state, persistence, Kiro preparation and modern editor
  modules match `a80f5bf`. Shared room wiring forwards actual start/first-frame
  events with the same build object and runtime epoch. Firmware boot and native
  imports cannot earn compiled lesson evidence. Current dependencies, hashes,
  multi-file origin checks, explicit local progress saves and reported visual
  observations remain distinct.
- Learning Kiro preparation stays local, clears sharing approval/source and
  diagnostics choices, refuses busy/blocked connections and retains preview plus
  explicit Send once. No authentication or live model request was performed.
- Atari disk capture, save/export, revision checks and cancellation guards are
  unchanged. Learning machine choice uses the existing disk guard followed by
  dirty-source confirmation. Separate cancellations retain live disk bytes and
  source. The conflicting same-name ATR import helper fix is semantically the
  same in both parents: wait for a new build object plus the expected filename.
- Scene and surface modules initially matched `743171e`; the only subsequent
  production deviation is the reviewed Learning focus branch. Actual Three
  geometry/raycast and production input-controller tests retain visible screen
  and controls, stable camera, independent fire, neutral release and real C64,
  Atari800 and Atari2600 hardware input checks. Renderer/events are doubles.
- Full-window ownership/inert restoration, split groups, source workspace state,
  retained support panels and seven selectors are preserved. Added combined
  regressions also verify separate DOS navigation, both Atari cancellations,
  C64 firmware/native evidence rejection and local Kiro handoff.

Committed-source comparisons and the corrected surface hash are recorded in
`independent-source-preservation.json`. Additive documentation conflict choices
and regenerated manifests do not replace behavioral verification.

## Independent verification

Commands below ran from `vintage-workbench-ui`.

1. Before the focus correction: `node --test tests/test_learning_state.mjs
   tests/test_learning_ui.cjs tests/test_joystick_screen.cjs
   tests/test_room_surfaces.cjs tests/test_dos_workspace_ui.cjs
   tests/test_c64_audio.mjs tests/test_modern_workbench.cjs
   tests/test_machine_catalog.cjs tests/test_private_kiro_ui.cjs`
   passed **64/64** Node tests. Log: `independent-focused-tests.log`.
2. Corrected surface suite: `node tests/test_room_surfaces.cjs` passed **441**
   deterministic surface assertions. The before/after logs are retained.
3. Final source: `node --test tests/test_learning_ui.cjs
   tests/test_modern_workbench.cjs tests/test_clean_workbench.cjs
   tests/test_workspace_ui.cjs tests/test_room_surfaces.cjs` passed **73/73**
   Node tests. Log: `independent-final-tests.log`.
4. Reviewed combined regression file:
   `node --test tests/test_seven_system_learning_integration.cjs` passed **4/4**.
   Log: `independent-combined-tests.log`.
5. `git diff --check` passed after the correction.

The owner runs the full final aggregate independently; it was not duplicated by
this review. The focused run's 64 cases, final 73 cases, four combined cases and
441 surface assertions overlap and must not be added as unique coverage.

## Remaining acceptance limits

No browser retry, live Kiro, deployment, upload, public action or third-party
transmission was attempted. Real browser layout/WebGL, screen-reader behavior,
touch/mobile keyboard, browser storage/download behavior and audible device
output remain unverified. The focus reproduction uses production surface code
with DOM doubles and the actual CSS visibility rule, not a screenshot. Existing
licensing/distribution and physical-device acceptance gates are unchanged.
