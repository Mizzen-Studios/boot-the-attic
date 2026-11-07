# Focused workbench and full-window editing

This private follow-up starts at `bdf951e`, preserving the integrated seven-machine
room, multi-file projects, actual compilers, physical controls, lamp and Kiro guards.
No deployment or model request was performed.

## Visible control cleanup

- Removed the redundant **Code** activity button. Files and Run toggle closed;
  Search, Output, Guide and Kiro retain explicit close controls. Escape and the
  real **Edit current source** command remain available.
- Replaced the title-bar Split text control with an original two-pane icon. Its
  icon, tooltip, accessible name and expanded state change to **Unsplit editors**
  when the second group is open. Clicking it really closes that group without
  deleting its file or source.
- Removed the **Focus first/second group** button. Compact split groups stack
  vertically with both file paths visible, so both editors are directly reachable
  by touch and keyboard. Wide layouts remain side-by-side. Closing every primary
  tab leaves the secondary intact; opening a file from Files restores the primary.
- Removed the large main-page screen/shelf/readable/tools/projects action row and
  separate Room details disclosure from the canvas. The physical objects and
  screens remain directly interactive.

One small **Room** menu at the lower edge provides discoverable alternatives.
It contains the original controls and their real handlers, including screen access,
physical tools, Readable view, Room return, shelf overview, projects, machine
selection, Kiro setup, licences and room effects. It is a named native modal with
44px controls and scrolling, not an invisible-only fallback. A keyboard skip link
and **?** while the room itself is focused also open it. The shortcut never captures
source typing or IME composition. Actions close the menu before focusing a screen
or opening another dialog. Decoration toggles remain in-menu.

## Full window

The icon next to Split expands the **same native IDE** to fill the browser window.
It is deliberate in-page expansion, not the browser Fullscreen API: browser chrome,
zoom and native project/file dialogs remain available. There is no screenshot copy
or second editor state. The control changes to **Exit full window** while expanded.
The command picker also provides expand/restore and Room menu commands.

Full-window state bypasses only the code screen's projection and derives its size
from the viewport. The vintage screen's projection is unchanged. Exiting restores
the latest physical geometry, including after rotation, rather than a stale matrix.
Editor files, selection, caret, scroll and undo remain in their existing controls.
Background viewport and machine choices become inert while expanded, then regain
their exact prior states on exit. Input holds are released when switching to the IDE. Navigating to a machine or the
room exits full-window mode. The mode remains usable in the no-WebGL fallback. Readable view is disabled there
because the native fallback is already in use; with a scene, choosing Readable
from the room opens the editor immediately.

Escape closes an active native dialog or workbench tool first, then exits full
window, then returns to the room. Returning to the room focuses the visible Room
menu trigger rather than an old action inside its closed dialog. The Room trigger
is hidden beneath full-window editing, but its command and keyboard skip route
remain accessible; closing that menu returns to the visible window toggle.

## Verification limits

Final frozen-source aggregate: **340/340 Node tests** across 53 files, including
all seven real compiler/runtime lanes, 325 surface assertions and 31,212 scene
assertions. Also passed 131 bridge/policy tests, 3 route tests and 9 licence tests
covering 326 local links. Fresh results are in `artifacts/clean-workbench/`. They include the
complete previous compiler/runtime regression, deterministic real-module UI,
projection mathematics, pointer ownership, modal/focus transitions and accessibility
contracts. The updated tests cover removed-control replacements instead of invoking
the retired buttons.

A real browser is not available here. Browser screenshots, touch/keyboard-open
viewport acceptance, native dialog focus, screen-reader output, scrollbar appearance,
projection hit-target sizes and pixel alignment remain unverified. Test doubles do
not establish visual or browser acceptance. No new browser or live-Kiro claim is made.


Follow-up: [Fallback focus correction](FALLBACK-FOCUS-FIX.md) guards the WebGL
failure disclosure behind full-window mode and records the fresh 405-assertion
surface regression. The earlier results above describe the original cleanup.
