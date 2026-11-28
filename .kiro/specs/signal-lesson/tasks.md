# Signal Lesson: Tasks and Notes

Status: Kiro-authored plan. Checkboxes are not checked, and no browser verification is claimed as run. Hosted CI is out of scope.

## Implementation

- [ ] Add the optional `?lesson=trace` CTA and wire the Room controls to the same open path. Record the opener element.
- [ ] Build the native dialog. Focus the title on open.
- [ ] Implement the controller with phases idle, predicting, measuring (proof and trace), done, error.
- [ ] Make the check an explicit control. Never start a run on open.
- [ ] Implement `runWorldNativeProof` to build and validate its result.
- [ ] Implement `runWorldCellTrace` using a second fresh emulated NES with the same verified input ROM. Read cell 37 (`$0325`) in working RAM before and after four recorded right moves.
- [ ] Implement pure `resolveResult` that requires both validated reports and matching ROM identities.
- [ ] Label NES working RAM separately from linked ROM `$02`. Take no post-run ROM dump.
- [ ] Add run tokens and AbortController. Drop late results after cancel, close, or retry.
- [ ] Cancel while measuring keeps the prediction. Retry clears it.
- [ ] Escape closes and returns focus to the opener, or to the Room.
- [ ] Sticky Close and comparable before/after cards on small viewports.
- [ ] Confirm no learner data is written.

## Tests

- [ ] Pure result handling: valid pair, invalid proof, invalid trace, ROM identity mismatch, missing report.
- [ ] Abort and late reply: a reply after cancel, close, or retry changes nothing.
- [ ] Source preservation: the input ROM bytes are unchanged after both runs, and learner data is untouched.
- [ ] Native byte integrity: the value read at `$0325` before and after matches the expected bytes, and `$02` is reported only as the linked ROM value.
- [ ] Desktop keyboard with WebGL: open, title focus, guess, check, cancel, retry, Escape, focus return.
- [ ] Portrait touch with fallback (no WebGL): open, guess, check, sticky Close, card layout.

## QA matrix

Pending: the final exact-candidate check has not been done. Fill in each row only after running it against the exact candidate build.

| Scenario | Environment | Result |
|---|---|---|
| Desktop keyboard, WebGL | pending | pending |
| Portrait touch, fallback | pending | pending |
| `?lesson=trace` CTA path | pending | pending |
| Room controls path | pending | pending |
| Cancel while measuring | pending | pending |
| Retry clears prediction | pending | pending |
| Escape focus return | pending | pending |

## Notes

- Do not add or reference a hook file. The optional hook did not land.
- Do not claim any check passed until the matrix rows are filled from a real run.
