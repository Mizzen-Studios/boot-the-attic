# Genuine Kiro World Foundry playtest contribution

On 13 November 2026, one genuine Kiro CLI request generated the editor playtest
engine and 46 deterministic tests from a reviewed 5,457-byte packet. The base
was d5b09bb5638785651573d559a33a42bbef738254. The original answer is retained,
not reconstructed from the final code.

## Attribution and review

- `vintage-workbench-ui/src/world-playtest.mjs` is byte-identical to Kiro's answer:
  SHA-256 `2adb199e4558023f8cb0af081dc8f3e5161dcd4f205f371b10dab9b82079a219`.
- Kiro's original test suite passed 43 of 46 tests. Two purported locked-exit
  routes first collected the only signal, and one collection assertion moved
  beyond the signal. The assistant corrected those three test routes. The exact
  original answer and correction patch are retained; no failing result is hidden.
- The assistant implemented the accessible panel, lifecycle integration, styling,
  independent UI and native-comparison tests, and this report. Those files are
  not attributed to Kiro. The panel uses each move's returned event for accurate
  blocked-move and pickup announcements; `snapshot()` describes current state.

## Genuine request boundary

The existing isolated `second-life-text` agent had no tools, resources, hooks,
MCP servers or powers. Autopilot and memory reflection were off and content
collection disabled. The runner verified an empty tool catalogue and refused
permissions or tool events. One request was attempted and completed, with zero
tool events or permissions approved. Process cleanup was confirmed.

The authenticated portal preflight showed Kiro Free at $0, with 3,982.92 bonus
credits remaining. The runner made no usage API call, billing change, account
configuration change or paid model-gateway request. Shared postflight accounting
is recorded separately; concurrent requests cannot be assigned an individual
cost from a combined portal delta. Raw account identity and session identifier
are not included in the published evidence.

## Verification

- 55 engine/view/editor checks passed, including the 46 reviewed Kiro tests.
- 24 existing source-application and import-lifecycle checks passed.
- Two independent tests compared 400 moves against genuine generated NES code
  compiled by ca65/ld65 and executing on JSNES. Position, remaining signals,
  victory, restart and all 192 map bytes agreed after every move.
- The actual source is still reviewed/applied/built through the existing flow.
  Editor simulation never writes source, starts an emulator, saves data or sends
  a network/Kiro request.

The local Chromium acceptance attempt was blocked before loading the app by a
host socket permission error, including after approved escalation. This report
therefore does not claim rendered browser acceptance unless a later explicit
browser-results record is included. Full aggregate, WebGL, physical-device,
hosted-preview and all-target native equivalence remain separate gates.

Evidence: `vintage-workbench-ui/artifacts/kiro-world-playtest-authorship/`.
Feature: [World Foundry map playtest](vintage-workbench-ui/WORLD-PLAYTEST.md).
