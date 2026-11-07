# Reviewed vintage-program generation

Assistant-authored specification, 6 November 2026. No claim of a Kiro spec run.

## User outcome

The modern computer hosts chat with the user's own Kiro account. Build mode helps
create a native program for the selected old computer and run it locally. Optional
Learn mode leaves program writing with the learner and provides feedback.

## Acceptance requirements

1. Account-free local compilation/play remains available without Kiro.
2. Each model request requires verified free-only account state, available free
   credits, explicit one-request sharing and no automatic retries or paid fallback.
3. The user sees the exact outgoing text. Source and diagnostics are excluded until
   selected; project changes invalidate prior sharing consent.
4. Build responses are untrusted text. Only a bounded, exact-shape source proposal
   matching the requested target may enter review. Proposals contain no host actions.
5. Applying requires specific user approval and the original project revision.
   A later edit, target switch or load must prevent a stale overwrite.
6. Apply/build invokes only existing browser compilers/emulators. Save/export remains
   explicit. Guarded undo must not overwrite newer edits or silently rerun code.
7. Learn mode never exposes an apply path. Cancel/unpair suppresses late responses;
   unpair clears in-memory controls and transcript. Unconfirmed cleanup blocks reuse.
8. The Kiro UI stays on the native modern-computer display. Keyboard/readable view
   remains usable. Browser/mobile acceptance is an explicit remaining gate.
9. Historical Kiro-authored work, assistant implementation, fake-protocol tests,
   real native execution and live authentication are documented separately.
