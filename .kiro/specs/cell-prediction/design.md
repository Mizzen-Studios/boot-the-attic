# Cell prediction design

`cell-prediction.mjs` captures an owned frozen bounded record and evaluates local consistency against the successful current trace result. It is not an authentication or execution verifier. The unchanged cell-trace Worker freshly compiles and replays, checks input/source/ROM/frame identities, and copies actual NES RAM. Existing validation must succeed before prediction feedback is evaluated.

The trace view owns optional mode, selectors, commitment and generation. Entering clears prior output. UI attempts start at 1; the pure helper can represent checkpoint 0 but the exercise does not offer it. An initially blank value selector keeps Commit disabled. No automatic execution occurs when opening or choosing.

Commit checks eligibility again, captures the four hashes and selected values, then invokes the existing fresh trace. Its active guard includes signal, generation, current proof, current cell, the same commitment and live selector values. Stale work cannot render, export or overwrite newer status. Errors clear partial output. Cancel is focused while pending; completion returns to Commit or Trace only if focus still belongs to Cancel.

Feedback compares the guess with `observedValue`, then selects that checkpoint in the normal source/ROM/RAM explanation. The map remains explicitly starting-state context. The unchanged download contains measured trace data, not guesses or scores. Returning to ordinary tracing clears the exercise without running anything.

This is a retryable practice prompt, not a secure test: existing route, map, frames and prior exports can reveal clues. No claim of educational effectiveness is made. DOM doubles cover state/labels; actual Chrome and native tests separately establish browser and compiler/emulator behavior.
