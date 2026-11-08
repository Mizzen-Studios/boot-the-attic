# Grounded Kiro draft entrypoints

These actions prepare visible local instructions. They do not connect an account,
send a model request, consume credits, select sharing consent, apply source, or
run a program. A user still reviews the exact request and explicitly approves
Send once through the existing private text-only Kiro workflow. The hosted
preview remains preparation-only; live own-account acceptance is unverified.

## Repair this build

Output offers **Repair this build with Kiro** after a workspace-resolution or
compiler failure. The draft contains the captured failure text, target, build
entry and project revision. Diagnostic text is bounded and truncation is marked.
Source sharing stays off; the user can explicitly include the reviewed file.
Other workspace files are not silently included, and the request warns against
inventing their contents. A proposed fix still requires source review, Apply,
and a fresh local build/run. Runtime-only and imported-file failures do not
masquerade as compiler errors.

The failure is tied to an exact project snapshot and revision. Editing source,
switching context or starting a new build invalidates the captured repair
context, even when the new build uses unchanged source. A late old compiler
failure cannot seed a repair for newer edits.

## Explain this pixel

After Sprite Foundry measures both supported templates, each target has
**Explain this pixel with Kiro**. It uses the currently selected cell's real
cartridge byte offsets, bit-plane values, source-row numbers, measured RGBA,
control counts and available source/cartridge/frame hashes. It does not include
the full source, image or frame buffer.

The instruction identifies this as a captured isolated no-input template
experiment. It may describe a different console from the current workbench
target, and never claims to describe the current editor, drawing or live game.
Detached controls from a changed drawing or replaced experiment cannot prepare
an old request. Closing Foundry to open Kiro retains only the explicit captured
text, not a claim that the proof is still current. Kiro is asked to distinguish
interpretation from measurements and to suggest a new experiment rather than
claiming to have measured or run anything itself.

## Coach this challenge

The existing Learn action includes captured lesson progress, original/edited
source and native hashes when recorded, and whether the edited build is still
current. A learner's visual observation stays explicitly self-reported. Runtime
start and a first frame do not establish correct pixels or an AI grade. Changes
to the lesson, prediction, explanation or evidence invalidate the contextual
draft before it can be prepared or sent.

## Verification scope

Focused tests cover bounded literal diagnostics, stale project/revision checks,
both consoles' byte layout, selected pixel RGBA, unavailable measurement data,
no source leakage in challenge metadata, cancellation of draft replacement,
unchecked source/diagnostics/send consent, stale compiler replies, new build
attempts, stale lesson selection and detached Foundry actions.

These are pure-module and deterministic DOM/compiler/runtime-double checks,
not a live Kiro response, physical-device test, real-browser visual acceptance
or the complete clean-checkout development gate. Real native Foundry evidence
continues to come from the existing local compiler/replay implementation.
