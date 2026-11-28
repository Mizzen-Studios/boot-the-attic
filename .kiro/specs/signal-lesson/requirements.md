# Signal Lesson: Requirements

Status: Kiro-authored design and acceptance guide. It describes intended behavior and does not claim to predate any existing code. No browser verification is claimed as run. See the QA matrix in tasks.md, which is pending a final check on the exact release candidate.

## Scope

A short lesson in the Room that lets a learner predict, then measure, how a recorded input sequence changes one cell of NES working RAM.

- Entry points: an optional direct link `?lesson=trace` that shows a call to action (CTA), and the normal Room controls.
- The learner opens a native `<dialog>`, makes a guess, and explicitly presses a check button.
- Out of scope: hosted CI, any hook automation, learner data changes.

## Terms

- Working RAM: memory of the emulated NES during the run.
- Linked ROM: the verified input ROM. Its byte at the lesson address is `$02`.
- Cell 37: the lesson cell, at address `$0325`.
- Recorded moves: four right moves, replayed the same way in each run.

## Requirements

1. **Entry.** `?lesson=trace` shows a CTA that opens the dialog. Without the parameter, the Room controls open the same dialog. The URL parameter never opens the dialog by itself.
2. **Dialog.** Uses a native dialog opened modally. The dialog title receives initial focus.
3. **Prediction.** The learner enters a guess. Nothing runs until the learner explicitly activates the check control.
4. **Measurement.** The lesson runs two separate steps:
   - `runWorldNativeProof` builds the result and validates it.
   - `runWorldCellTrace` starts a second, fresh emulated NES with the same verified input ROM and observes its working RAM.
5. **Comparison.** Read cell 37 (`$0325`) in NES working RAM before and after the four recorded right moves.
6. **Labeling.** Working RAM values are labeled separately from the linked ROM value `$02`. There is no ROM dump after the run. The ROM value comes from the verified input ROM.
7. **Render gate.** Show the before/after result only when both reports are validated and their ROM identities agree. Otherwise show the error state.
8. **No data changes.** The lesson does not change learner data, progress, or stored state.
9. **Cancellation.** Cancelling drops any late result from either step.
10. **Close behavior.** Escape closes the dialog. Focus returns to the opener element, or to the Room if no opener exists.
11. **Cancel while measuring.** The prediction stays in the dialog.
12. **Retry.** Retry clears the prediction and returns to the predicting state.
13. **Small viewports.** The Close control is sticky. Before and after appear as comparable result cards.
14. **Accessibility.** The dialog is fully usable by keyboard. State changes (measuring, done, error) are announced in a polite live region.

## Acceptance

- Each requirement above maps to a test or manual check in tasks.md.
- The QA matrix stays marked pending until the exact candidate build has been checked.
