# Review of the cell-prediction candidate (base 9047bd5)

I reviewed only the supplied text. I ran nothing and read no files. The source has no line numbers, so I cite locations by function name. All findings are from reading the code, not from execution.

## Concrete defects

**1. The initial-state answer is visible before commit. This is a hiding failure.**
- Location: `world-cell-trace-view.mjs`, `selectionText()`, the `miniMap` tile classes and glyphs, and the `miniMap` aria-label.
- In prediction mode, the `selected` paragraph prints "Row r, column c: wall/signal/…". The map also shows the tile glyph. For the "Initial state" checkpoint, this is exactly the RAM value being predicted.
- The default checkpoint is the final step, which helps. Step 0 is still a free answer, and the same applies to any later step the user can work out from the visible route.
- Minimal fix: in prediction mode, omit the tile name from `selected` and the `miniMap` label. Either drop "Initial state" from the checkpoint list, or show an honest note.
  ```js
  const name = predictionMode ? 'hidden until you commit' : tileName(...)
  ```
  The glyph on the map stays visible. Add one sentence to the panel: "The map shows the captured initial state, so Initial state is not a real prediction."

**2. Focus is lost when a run starts and when it ends. This is an accessibility defect.**
- Location: `execute()` and `refresh()`.
- The user presses Commit or Trace. `refresh()` then disables that button because `controller` is set, so focus drops to `body` in most browsers.
- `cancel` appears but never receives focus.
- When the run finishes, `cancel` is hidden again and focus is lost a second time.
- Minimal fix:
  - After the `refresh()` that follows `controller=new AbortController()`, call `cancel.focus()`.
  - In `finally`, when `token===generation` and focus is on `cancel` or `body`, move focus to a `tabindex="-1"` result heading, or to `commit`/`start`.
  - The direct-trace path has the same pre-existing issue. The same fix covers both.

**3. Commit is disabled with no stated reason. This is a UX and accessibility defect.**
- Location: `refresh()`, `commit.disabled=...||!readPrediction()`.
- Commit stays disabled until a value is chosen. Nothing tells the user why.
- `readPrediction()` also returns null silently if the proof hashes are not lowercase hex, because `captureCellPrediction` throws and the error is swallowed. The user then sees a button that never enables.
- Minimal fix: in prediction mode with no valid prediction, set the status text to "Choose a value to enable Commit." For the hash case, show "Prediction unavailable for this proof."

**4. The label "One prediction, not a learning score" is inaccurate.**
- Location: the panel footer text and the `predictionValue` change handler.
- After a mismatch the user sees the answer and the full checkpoint list. They can then change the value, which clears the output, and commit again to get "matched".
- The text says "one", but nothing enforces it.
- Minimal fix: either lock the committed prediction for the session, or change the label to: "You can predict again, so a match shows only that this one guess agreed with this replay. It is not a skill measure."
- Don't present Matched/Differed as performance.

**5. `CELL_PREDICTION_SCOPE` is exported but never shown.**
- The view hardcodes different wording and never imports the constant.
- The module's own scope statement therefore never reaches the user.
- Minimal fix: import it and render it under the feedback card, or remove the export.

**6. The model-versus-native comparison cannot fail, so "Differed" never shows a native discrepancy.**
- Location: `evaluateCellPrediction` and `validateWorldCellTrace`.
- Both require `expectedValue === observedValue`, or the whole trace fails. The prediction is therefore compared with a value that already equals the editor model.
- The card says "Native RAM measured", which is true.
- Limitation to state in the UI or docs: this does not independently test the model against the NES. That check was already done before the prediction is evaluated.

**7. Live-object reads between commit and trace.**
- Location: `readPrediction()`, the `route` snapshot, and the default `runTrace`.
- `route` is sliced once at creation. `proof.world.tiles`, the proof hashes and `proof.route` are read live.
- The default `runTrace` reads `proof` after `await import(...)`, so there is a mutation window.
- This fails closed. The `evaluate` hash checks and the checkpoint count check throw, and the user sees "unavailable". It is not a wrong-answer risk, but the failure message would be confusing.
- Minimal fix: capture the four hashes and `route` in `const committedRef` at view creation. Alternatively `Object.freeze` a deep snapshot, and pass a frozen copy into `runTrace`.

**8. A failure in `show()` leaves a partial result.**
- In `execute()`, `result=trace` is set before `show(...)`. If `show` throws, `result` stays set with a half-built output and an "unavailable" status.
- Minimal fix: build the output first, then assign `result`. Or clear `result` and the output in the catch.

## Hypotheses, not confirmed

- **Linkage spread override.** `world-cell-trace-result.mjs` returns `{format, version, ...linkage, ...}`. If `deriveWorldCellLinkage` ever returns `format`, `version` or `cellIndex`, it overrides the explicit values. I can't see `world-cell-linkage.mjs`. Defensively, spread `...linkage` first and put `format`, `version` and `cellIndex` after it. Also confirm that `linkage.cellIndex` exists, because `evaluateCellPrediction` requires `trace.cellIndex`.
- **Negative zero and regex strictness (your open question).** I found no defect in the supplied code.
  - `isInt` rejects -0 with `Object.is`.
  - `captureCellTraceRequest` rejects -0.
  - `selection()` and `readPrediction()` use anchored regexes, and JS `$` without the `m` flag does not match before a trailing newline. A leading zero such as `05` is rejected.
  - A `number` input yields `''` for unparseable text, which maps to null.
  - I did not verify browser behavior.
- **Proxy time-of-check/time-of-use.** `fields`, `list` and `captureCellTraceRequest` check the prototype and keys, then read descriptors. A Proxy can answer differently on each trap call. The callers pass internal objects, so this is low risk. It does mean "immutable" describes the returned frozen copy, not the input.
- **Delayed `toggle` event.** `toggle` fires asynchronously. A result could render briefly in a closed `details` before the cleanup runs. Low impact.
- **Two live regions.** `status` and `reading` are both `role=status`. After a commit, the panel may announce twice. Consider making `reading` non-live, since `update` runs on user action.

## Confirmed good, from reading only

- **Answer hiding.** No trace data reaches the DOM before `show()`. Progress messages carry no values. Predict-first invalidates any prior direct-trace result. Changing step, value or selection after a result clears the output, including the checkpoint selector and the download button.
- **Stale guards.** The `active()` check covers generation, signal, `current()`, `isBusy()`, selection index, committed identity, and the live step and value. Cancel, close, dispose and selection input all call `invalidate()`. `finally` runs only for the current token.
- **Four-hash binding.** The reference is captured from the proof at commit. `evaluate` compares all four hashes against `trace.identities`, which carries a fifth, `linkerDebugSha256`, that is permitted.
- **Getter and bounds rejection.** Getters are never invoked, because descriptors are read with `'value' in descriptor`. Sparse arrays, extra keys and symbol keys are rejected. Every checkpoint is shape-checked, not only the selected one. Bounds are 0–191, route length 1–256, step ≤ routeLength, value 0–3.
- **Ordinary trace path.** With `prediction=null` and `predictionMode=false`, `execute()` follows the old path. `show(trace,null)` falls back to checkpoint 0.
- **Privacy.** Nothing is stored, and the prediction and feedback are not in the download JSON.

## Adversarial checks to run

1. Open prediction mode and check for tile name, trace data or an answer in the DOM, text, aria-labels and class names before commit. The tile name for step 0 will be found (item 1).
2. Commit, then change the row or column, step, or value before the Worker resolves. Resolve a stale promise afterwards and confirm no output and no status overwrite.
3. Use an injected `runTrace` that ignores `signal` and resolves late after cancel, close and dispose. Confirm no DOM write.
4. Press Cancel during compile, then press Commit again. Confirm the old promise cannot render under the new token.
5. Press Back or close during a run, then reopen. Confirm no prediction mode and no stale value.
6. Make `isCurrent()` false mid-run. Confirm the output clears.
7. Feed `evaluateCellPrediction`:
   - a getter on a checkpoint field;
   - a sparse `checkpoints` array;
   - a symbol key;
   - `-0` for `cellIndex`, `step`, `value`, `position` or `won`;
   - a mismatched hash in each of the four keys;
   - an uppercase hash;
   - `routeLength` 0 and 257;
   - `step` = `routeLength` + 1;
   - an `expectedValue` ≠ `observedValue` entry;
   - `frame` off by 8.
8. Run keyboard-only through predict, commit, cancel, back and complete. Check where focus lands each time (item 2).
9. Run a direct trace with no prediction and compare against the pre-change output and download JSON.
10. Test a rapid double click on Commit. It should start one run.

## Limitations

- I could not see `deriveWorldCellLinkage`, `world-native-proof*`, the Worker, the CSS or the host that calls `refresh`. I did not verify the proof hash casing.
- Nothing was executed, so no test results exist.
- Nothing here shows learning effectiveness, protection against cheating, or a judge score. The feature is local UI consistency feedback only. Genuine execution is owned by the existing fresh Worker.