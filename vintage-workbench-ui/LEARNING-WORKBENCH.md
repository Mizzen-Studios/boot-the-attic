# Learn by changing a real machine

The modern PC's **Learning** activity opens an optional local lab beside the source
editor (a separate pane at compact monitor widths). It is not a replacement IDE,
video course, simulated compiler or mandatory AI onboarding.

## First success

**Start here: Move a ghost with a number** is the recommended path. Make a
prediction, run Ghost Garden, change `START_X` from 80 to 96, rebuild, compare the
screen and explain why a source edit needs rebuilding. The primary action always
names the next real action. The learner types the edit; no answer is applied for
them. A prediction may be wrong without preventing later learning.

The existing eight-step **First creation** guide is retained for the deeper native
file round trip: export a cartridge, choose the downloaded file, compare its exact
hash and run those bytes. Learning links to it without pretending a started
download proves a file reached disk. **Continue freely** leaves lesson checks
behind without clearing source or stopping a program.

## Curriculum

**42 versioned hands-on challenges, six per machine**, use the shipped original
examples. The **Learning path** selector narrows the list by machine; **All 42
challenges** shows the complete catalog. The selector changes only the lesson,
not the active machine, source, running program or saved files. Course position
and explicitly saved completions are displayed separately from live checks.

1. Game Boy: X/Y coordinates, two-bit palettes and button edges, transparent tile
   art, unsigned movement bounds, then a real multi-file include.
2. DOS PC: strings and control bytes, echo versus no-echo services, hexadecimal
   formatting, a bounded ASCII bit-mask experiment, then a conditional exit to DOS.
3. NES: palette indices, sprite coordinates and tile selection, CHR bitplanes,
   carry-based bounds and sprite attribute flips.
4. C64: VIC-II colour and coordinates, edge-triggered fire, shared character RAM,
   active-low joystick input and packed 24-pixel sprite rows.
5. Atari 800: GTIA colour roles, byte-column coordinates and recentering,
   two-bit ripple patterns, equality-bound pitfalls and indirect bitmap stores.
6. Atari 2600: safe colour/position edits, scanline-based Y selection, mirrored
   playfield bits, one-bit sprite art and XOR-driven fire colour.
7. Spectrum: ink and attribute addressing, bitmap/attribute composition,
   BRIGHT bits, measured CPU busy-wait effects and port-driven border input.

Each path progresses from first steps to practice, but no lesson is locked. The
next-challenge action stays within a machine until its six challenges are done,
then offers the next course without automatically switching the machine.
**Every challenge starts from the original built-in example**, not the preceding
lesson's edited source. Save/export experiments before explicitly loading it.
See [the complete course guide](LEARNING-COURSES.md) for all 42 challenges.

Each lesson provides a short explanation, a prediction, exact edit instructions,
a hint, an expected observation, an explanatory question, feedback, a next
challenge and an optional extension. Collapsible references teach diagnostic
repair, source versus native exports, and entry-file behaviour. These are bounded
experiments, not a claim that any of the limited emulator lanes is a complete
original-machine replacement.

### Evidence is deliberately separated

- **Automatic local checks:** known sample content, explicit prediction, matching
  start plus first-frame events from one runtime epoch, the requested edited
  source, changed native SHA-256 and a build matching the current dependencies.
  The multi-file lesson additionally needs at least two captured dependencies and
  line-map evidence that START_X is defined in a non-entry config.inc, not an
  empty included file. The current build must be the exact accepted run object;
  another build with identical bytes cannot borrow its completion.
- **Learner-reported:** the visible visible result or input behaviour. A checkbox says exactly
  that this is a manual observation, not an automatic pixel judgment.
- **Local question:** deterministic answer and explanation from the curriculum.
  This is not an AI response, grade, certificate or competition assessment.
- **Optional Kiro:** only the existing private Learn scaffold. A locally prepared
  question is not a request or a response.

Blank lines and trailing horizontal whitespace do not invalidate the source
experiment, which accommodates a copied include line's final newline. Every
instruction, operand and comment otherwise remains exact. Valid free experiments
can therefore fail the bounded check; the UI explains this and offers free work.

The evidence card shows original and edited native hashes, edited expanded-source
hash, byte count, compiler identity, entry and dependency count. It does not claim
framebuffer equivalence or visual correctness merely from an emulator callback.

## Source and progress safety

Opening/selecting/closing a lesson never switches machines, changes source,
starts/stops the machine, saves a project, sends data or spends credits. Explicit
machine choice keeps the existing save/discard/cancel and writable-ATR guards.
Loading an example keeps the existing replacement confirmation and revision race
checks; it only replaces the build entry and keeps other source files.

The lesson's actual build uses the standard compiler/runtime pipeline. Stopping
or an interrupted machine switch cannot launch a different target. Imported or
prebuilt bytes, failed compilation, missing hashes, mismatched epochs and obsolete
dependencies do not satisfy the edited-build check. Selecting another lesson or
restarting clears live evidence, not source. Closing preserves the current
session's checks.

**Save completion in this browser** is explicit, bounded, validated and read back
before success is reported. It records only lesson ID/revision, completion date,
source SHA-256 and native SHA-256 under `second-life.learning.v1`. All 42 records fit within the bounded schema;
the earlier eight lesson IDs and revision-1 records remain valid. It never saves
source, prompts, account tokens or private learner prose. The UI explains the
local/origin-specific nature of this record. Historical completion never restores
live run verification. The latest stored record is reread and merged before an
explicit save; localStorage is not an atomic multi-tab transaction, so avoid
simultaneous saves from several tabs. It is not an authoritative transcript.

Corrupt, foreign-version or inaccessible data is left intact with an error. An
explicit confirmed clear touches only learning records. Source persistence remains
separate: Save and Export project keep editable source; native exports do not.

## Optional Kiro

The panel reports **No verified Kiro connection** unless the existing client has
received a ready state. It does not probe, log in or send anything on its own.
Preparing a learning question:

- confirms before replacing an existing unsent instruction;
- refuses while a request or unsafe-cleanup block is active;
- selects Learn mode, clears source/diagnostics sharing choices and invalidates
  any previous prepared request or source proposal;
- opens the current file/entry context in **Your Kiro**;
- requires the normal exact-text preview, explicit sharing choice and Send once.

Questions ask for hints before solutions and distinguish suggestions from verified
results. No automatic retries, paid fallback, fabricated response, numeric grade
or competition judgment was added. Existing token-memory-only, free-credit,
request revision, cancellation and apply-review safeguards remain. No new live
Kiro call or authentication attempt was made for this work. Historical genuine
Kiro provenance in the project is unchanged.

## Extending the lessons

`src/learning-catalog.mjs` is the curriculum registry. Use a stable ID and increment
its revision when a challenge changes. Supply a shipped sample, one unique edit,
prediction choices, expected observation, explanation, hint and extension. Add its
ID to the relevant ordered LEARNING_PATHS course; next-challenge links and course
positions are derived from those paths.
Keep platform/compiler limits truthful. Add a real compilation test for every new
edit; never invent a native-artifact or AI-evaluation fixture as live evidence.

`src/learning-state.mjs` is a DOM/network-free event model and progress schema.
`src/learning-workbench.mjs` renders native labelled controls and invokes existing
workbench actions. Source compilers, emulators, project schemas and Kiro backend
policy are not replaced. Lesson focus changes respect keyboard navigation;
Escape closes the panel and returns focus to Learning. Controls have 44px minimum
hit targets, compact measured-screen rules and a forced-colours fallback.

## Verification and remaining acceptance

See `artifacts/learning/` for the original evidence and
`artifacts/learning-expansion/` for the new exact commands, counts and scope. Tests include:

- model and UI adversarial cases for opt-in behaviour, cancellation, stale builds,
  wrong machines, corrupt/quota-failed storage, exact source context, local-only
  Kiro preparation, compact navigation and preserved source;
- real production assemblers for all 42 edits, including NASM running inside
  v86, plus real RGBDS/binjgb verification of the flagship's 16-pixel horizontal
  sprite movement and production-core palette observations; the expansion adds 29 focused
  production-runtime cases and six real DOS input/output cases;
- the retained offline editor, workspace, emulation and private-policy suites.

**Browser rendering, WebGL projection, native screen-reader behaviour, real touch
and mobile-keyboard acceptance remain unverified.** Chromium launch failed before
page load because this environment rejected its process-singleton socket, both
normally and after a permitted escalation. No further browser attempts were made.
That is a verification limit, not proof of a browser defect. No screenshot, live
Kiro response, real-device acceptance, public release or deployment is claimed.

Manual acceptance: run `python3 serve.py --port 8779`, open the local room, enter
the PC and select Learning. Complete the Game Boy challenge with a keyboard,
repeat at 390×844 and 844×390, navigate Files/Run/Learning/Guide/Kiro, cancel sample
and machine changes, refresh after saving completion, test unavailable storage,
and inspect focus at every advancing select/checkbox and after closing. In an
authorized private Kiro setup, separately verify consent, cancellation, credits
and actual feedback; offline fixtures do not replace that check.
