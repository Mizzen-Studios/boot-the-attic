# Signal Lesson: Design

Status: Kiro-authored design guide. Nothing here claims that browser verification has run.

## Components

- **Opener.** The optional `?lesson=trace` CTA, or the Room controls. Either one records itself as the opener element.
- **Dialog.** A native `<dialog>` opened with `showModal()`. The title element has `tabindex="-1"` and receives focus on open.
- **Controller.** A small state machine that owns phase, prediction, and the active run token.
- **Runners.** `runWorldNativeProof` and `runWorldCellTrace`.

## Phases

`idle` -> `predicting` -> `measuring` -> `done`, with `error` reachable from `measuring`.

| Phase | Entered when | Exits on |
|---|---|---|
| idle | dialog closed | open |
| predicting | dialog open, no run | explicit check |
| measuring | check pressed | both reports valid (done), failure or identity mismatch (error), cancel (predicting) |
| done | both reports validated and ROM identities agree | retry, close |
| error | a step failed or reports disagree | retry, close |

`measuring` has two sub-steps, proof and then trace.

## Measurement

1. `runWorldNativeProof` builds its result and validates it. It yields a report with a ROM identity.
2. `runWorldCellTrace` starts a second fresh emulated NES using the same verified input ROM. It reads working RAM cell 37 (`$0325`) before the moves, replays the four recorded right moves, and reads it again. It yields a second report with a ROM identity.
3. A pure function `resolveResult(proofReport, traceReport)` returns either `{ok, before, after, romByte}` or `{error}`. It succeeds only when both reports are validated and the ROM identities match.

The linked ROM value `$02` is taken from the verified input ROM. No ROM dump is taken after the run. The UI labels it "Linked ROM" and the measured values "NES working RAM", so the two are never presented as one reading.

## Cancellation and late results

Each run gets a token from a counter. Cancel, close, and retry increment the counter and signal an `AbortController`. A reply carrying a stale token is ignored, so late results from either step cannot change state or the DOM.

- Cancel while measuring: return to `predicting`, keeping the prediction text in the dialog.
- Retry: clear the prediction, return to `predicting`.
- Close (button or Escape): cancel any run, close the dialog, and focus the opener, or the Room when the opener is gone.

## Data isolation

The controller holds only local state. It makes no writes to learner progress, storage, or the Room model. The source ROM bytes are passed read-only and must be byte-identical after both runs.

## Layout

- Desktop: dialog with prediction, check control, and a before/after comparison.
- Small viewports: the Close control is sticky at the top or bottom of the dialog. Before and after render as two equal cards with the same fields in the same order, so they can be compared at a glance.
- Rendering falls back cleanly when WebGL is unavailable. The lesson does not depend on WebGL for its result.

## Risks

- A second emulator instance doubles memory use briefly. Release it after the trace.
- Stale replies after close. Mitigated by tokens and abort.
- ROM identity mismatch between the two reports. Treated as an error, never rendered as a result.
