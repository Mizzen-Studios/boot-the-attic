# Mobile editor and learning-pane containment

The reported full-window screenshots show the workbench's own status rows
painting across the source gutter and Learning content. They are not damaged
source text or an emulator framebuffer problem.

Compact panes shared a viewport-sized grid row but explicitly allowed visible
overflow. The source group also switched from flex to block layout, allowing
its line-number `pre` to size the group to the whole file. Status siblings then
painted over overflowing content; the positioned editor stack painted above
them, explaining why the first screenshot exposed status only over the gutter.

## Correction

- Compact source groups retain column flex layout, giving the textarea and gutter
  a bounded viewport instead of the entire file's intrinsic height.
- The workspace, Learning, Guide, Kiro and Sprite Foundry contain their own
  scrolling inside their assigned grid row. Long output and stacked editors
  remain reachable through workspace scrolling.
- Existing short-window minimum sizes and outer full-window scrolling remain.
  There are no z-index patches, hidden controls, font reductions, or source edits.
- Output visibility now includes the Sprite Foundry cover state, matching the
  other compact support tabs. Clicking Output returns to Output rather than
  closing the panel behind the still-visible Foundry.

## Verification and limits

- The compact containment regression fails against the previous CSS.
- The Output/Foundry transition regression fails before its visibility guard.
- 104 focused Node records pass across editor/workspace, surfaces, Learning,
  Foundry, first-creation and private-Kiro UI tests. These use deterministic DOM
  doubles and CSS contracts, not a rendering engine.
- The browser script passes a JavaScript syntax check. Chromium launch was
  attempted but aborts before a page is created with `socket() failed: Operation
  not permitted`, including the permitted elevated attempt. Browser acceptance
  is blocked, not passed. No screenshot or physical-phone acceptance is claimed.

The full clean-checkout offline gate is run separately for the exact commit and
its report is retained outside the checkout. It explicitly excludes browser
acceptance scripts rather than counting a blocked browser as a passing check.

## Browser acceptance

On a host allowed to launch the already-installed Playwright/Chromium:

```sh
node vintage-workbench-ui/tests/test_mobile_editor_browser.cjs
```

`CHROMIUM_PATH` overrides `/usr/bin/chromium`. `OUTPUT_DIR` chooses a fresh result
directory. `BASE_URL` can target a coordinated, accessible preview; otherwise
the script serves this checkout. It intentionally disables WebGL to test the
actual native workbench independently of the 3D scene.

The script covers 320, 390 and 412px portrait widths, 844x390 landscape, a
390x420 keyboard-height viewport and a 1440px desktop. It checks repeated
full-window entry/exit, long source, horizontal/vertical scroll, gutter and
syntax synchronization, split editors, Output, Learning, Guide, Kiro and
Sprites. It checks contained geometry, reachable panel bottoms and source
preservation. These simulated viewports do not certify real phone browsers,
native keyboard behavior, GPU/3D rendering or screen readers.

Also verify on the reporting phone: expand the new computer, scroll the source,
switch Output and Learning repeatedly, scroll the lesson to its bottom buttons,
rotate, show/dismiss the keyboard, and restore the physical computer view. The
status rows should remain below the active pane without covering its contents.
