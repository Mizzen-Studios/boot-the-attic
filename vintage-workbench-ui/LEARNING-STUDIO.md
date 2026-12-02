# Learning studio UI

This assistant-authored redesign changes the Learning, Guide and Your Kiro panels
inside the modern computer. It preserves the native toolchains, lesson evidence,
project protections, exact request review and per-request Kiro consent.

- Learning presents the exact source experiment, one next action and six progress
  stages. The 47 lessons can be browsed as cards. Hints, theory and saved-progress
  details remain available in disclosures. Selecting a card does not switch the
  machine, replace source or send a request.
- The catalog's three portable goals (Move a character, Change a colour, Stop at a
  wall) each name one existing lesson on all seven machines. A goal only chooses
  which lesson to open and needs no account, sign-in or Kiro connection. See
  [LEARNING-WORKBENCH.md](LEARNING-WORKBENCH.md) and
  [LEARNING-COURSES.md](LEARNING-COURSES.md#portable-goals).
- Guide groups its eight verified steps into Make, Change and Keep, with a clearly
  labelled illustration of START_X 80 to 96. It is not a screenshot or measured
  emulator output. Actual progress still requires the existing runtime, hash,
  export and reimport evidence.
- Your Kiro distinguishes preparation-only previews, unverified service checks,
  verified pairing, pending requests and blocked cleanup. Its exact outgoing
  text and sharing consent remain visible, never collapsed into a disclosure.
- Shared panels use larger type and 44-pixel controls. Compact layouts follow the
  physical monitor's ResizeObserver state; compact inputs use 16-pixel type.
  Progress has text/shape cues, visible focus and forced-color support.

## Verification boundary

The affected deterministic UI/controller tests pass locally, including the new
`tests/test_learning_studio.cjs` and added focus/completed-phase assertions.
The independent source review also exercised state and consent regressions.
These are DOM doubles, not browser or physical-device acceptance.

Local Chromium capture was attempted but blocked before launch by the execution
environment's socket restriction, including a reviewed escalation. No security
setting was changed. Rendered desktop/mobile, zoom and contrast acceptance remains
pending. No live Kiro login or inference, paid service, public release or competition
submission is claimed. The protected preview remains preparation-only.

The complete manifest and product gate must be generated and checked on a complete
candidate checkout. This local recovery is partial, so missing tracked files must
never be staged as deletions or mistaken for a complete release.
