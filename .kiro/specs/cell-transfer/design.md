# Guided next-cell design

`chooseCellTransfer` accepts an owned ordinary record with a 192-cell map, 1–256 recorded attempts, unique seen-cell indices, previous cell and observed byte. Exact properties, bounds, finite integers, dense arrays and negative zero are checked without invoking data getters. A fresh editor simulation supplies only the selection criterion. Starting tile types rank signal, exit, wall, floor, then ascending index. The result is frozen `{cellIndex, step}`, never an answer; null means no contrasting untraced cell exists, not that all cells were traced.

The trace view stores a local Set of successfully rendered cells. A button created by prediction feedback captures that trace and checks current result identity, selection, open state, prediction mode, revision, pending/busy status and disabled state. It selects a new row/column/final attempt, clears old output and guess, then focuses the blank value control. The existing explicit commitment and fresh native trace remain the only feedback path.

Earlier-checkpoint observations may be compared with a new final-step question, but this is not a same-checkpoint claim. The known contrast rule rules out one value by inference; visible map/source/route information also supplies clues. This is guided retryable practice, not a secret-answer test. Untraced is scoped to the current open panel. No progress counter or persistence is added.

The helper does not defend against arbitrary JavaScript Proxy traps; the caller supplies captured plain records, not imported JSON as proof. Native validators, compiler, Worker and export schemas remain unchanged.
