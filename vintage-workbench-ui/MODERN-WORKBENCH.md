# Modern native code workbench

Historical first-pass report. The current multi-file implementation and its updated contract are documented in [Advanced workspace](ADVANCED-WORKSPACE.md).

Assistant-authored UI and editing tools, based on private integration `354d882`.
The modern PC now presents a real browser development workbench inside the same
projected physical display. This is not an operating-system simulation, embedded
VS Code, the Kiro IDE, or a claim that Kiro is online. No branded icons, logos,
third-party editor package, screenshot texture or new remote dependency is used.

## Design and implemented behavior

- **Wide monitor:** neutral dark title bar, labelled activity controls, an actual
  single-file explorer, source area, optional docked guide/Kiro, real output and
  status bars. Source remains visible while reading the guide or Kiro.
- **Compact monitor:** measured workbench width below 900 CSS pixels swaps Files,
  Code and support panes on the same glass. The width comes from the actual DOM
  surface, including the explicit Readable view, not only the viewport. All
  controls remain native. The room's matrix, raycasts, focus gesture and emulator
  surfaces are unchanged. Short physical screens scroll internally.
- **Actual source editing:** the original `#source` textarea stays canonical.
  Line numbers, cursor line/column, literal Find/Replace, previous/next matches,
  go-to-line, indent/outdent and bounded per-open-project undo/redo operate on the
  real compiler input. History includes programmatic source edits and resets on
  project load/switch. Tabs always move focus; no trapped keyboard mode.
- **Actual project navigation:** editable project name, guarded seven-target
  selector, current source file, saved-project dialog, native source-project and
  program import/export, example load, browser save and verified binary export.
  The explorer says one source file per project. There are no fictional files.
- **Actual build/run:** original Build & run, imported/bundled run, Stop, Pause,
  keyboard focus and vintage-screen actions remain the real handlers. Toolbar
  shortcuts forward to those handlers; disabled-state guards still apply.
- **Actual output:** compiler diagnostics and runtime logs are labelled Build
  output, not a terminal. Exact source/binary hashes remain available. A later
  failed build and previous-source result are explicitly labelled. Source save,
  successful build and running program are separate states. An imported timestamp
  alone never claims a verified local browser save.
- **Actual Kiro scaffold:** the original consent, pairing, reviewed proposal,
  apply/build, cancel and undo workflow remains. Nothing auto-pairs, sends a
  request, signs in or spends credits. The UI labels it an own-account scaffold
  with live acceptance unverified; it makes no online claim.
- **Native command picker:** filters only implemented actions and respects their
  current disabled state. Find, command picker, go-to-line, support panels and
  output consume Escape before the next Escape returns to the room. Popovers
  remain children of the physical screen, not detached viewport UI.

## Keyboard and accessibility

- Ctrl/Command + S: save source project in this browser.
- Ctrl/Command + F, while source owns focus: Find/Replace.
- Ctrl/Command + G, while source owns focus: go to line.
- Ctrl/Command + Shift + P: command picker.
- Ctrl/Command + Enter in source: Build & run, when available.
- Ctrl/Command + Z / Shift+Z: undo/redo source edits.
- Ctrl/Command + ] / [: indent/outdent selected lines.
- Tab: ordinary focus navigation. No special escape sequence required.
- Find Enter / Shift+Enter: next/previous result. Escape restores the original
  source selection. Shortcuts ignore IME composition and do not override editing
  operations in Kiro prompt/account fields.

Controls have native labels, visible focus and text alternatives. Cursor position
is not an aria-live announcement. Existing save/build/error status remains polite.
The existing skip links, native project dialogs, keyboard release, optional
Readable view and failed-WebGL fallback remain intact.

## Design references

Research consulted the official descriptions of generic workbench patterns:

- VS Code interface: https://code.visualstudio.com/docs/editing/getting-started/userinterface
- VS Code core editor features: https://code.visualstudio.com/docs/editing/getting-started/overview
- Kiro interface: https://kiro.dev/docs/editor/interface/
- Kiro project/spec/steering workflow: https://kiro.dev/docs/getting-started/first-project/

These informed explorer/editor/output hierarchy and truthful capability labels.
No product assets or UI source were copied. Retro assembly remains the product's
real document type; this change does not pretend to add a browser shell, Git,
extensions, IntelliSense, arbitrary web-app projects or semantic code diagnostics.

## Verification and limits

Final offline checks: 244/244 Node tests in 49 files (including 27 new editor
cases), 131 private bridge/policy tests, nine licence tests with 326 exact-byte
links, three static route checks, 25,329 scene assertions, 154 surface assertions
and 93 room integration cases passed. Syntax and whitespace checks passed.

See `artifacts/modern-workbench/` for reproducible commands and results. Automated
checks exercise real source/controller modules using labelled DOM doubles,
existing compiler/emulator WASM and actual Three.js geometry tests. They are not
browser screenshots or browser layout verification.

Real browser/WebGL, computed CSS layout, native focus/selection behavior across
browsers, screen readers, projected touch-target dimensions, mobile virtual
keyboards and physical phone acceptance remain unverified. Browser startup was
already blocked in this executor; this task did not reroute around that boundary.
Live Kiro acceptance remains unverified. No authentication, model request,
spending, public deployment, submission or release occurred.

Manual acceptance must cover desktop and 390×844 / 844×390 viewports, keyboard-open
phones, 200% text zoom, 200+ source lines and long lines, all panel switches,
Find/Replace/undo, failed/superseded saves and builds, repeated commands, native
project-dialog cancellation, WebGL failure, Reduce Motion, and first-tap-only
screen focusing. Measure control hit targets after projection. Existing licensing
and public-release gates in `RELEASE-COMPLIANCE.md` remain.
