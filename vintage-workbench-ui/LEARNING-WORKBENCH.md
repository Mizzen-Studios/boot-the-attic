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

**47 versioned hands-on challenges** (Game Boy 6, DOS PC 9, NES 6, Commodore 64 6,
Atari 800 6, Atari 2600 7, ZX Spectrum 7) use the shipped original examples. Four
later lessons (three on DOS, one on Spectrum) start from their own bundled sample
rather than the machine's default example. The **Learning path** selector narrows
the list by machine; its all-machines choice shows the complete 47-challenge
catalog. The selector changes only the lesson,
not the active machine, source, running program or saved files. Course position
and explicitly saved completions are displayed separately from live checks.

1. Game Boy: X/Y coordinates, two-bit palettes and button edges, transparent tile
   art, unsigned movement bounds, then a real multi-file include.
2. DOS PC: strings and control bytes, text-screen coordinates and colour
   attributes, echo versus no-echo services, hexadecimal formatting, a bounded
   ASCII bit-mask experiment, a conditional exit to DOS, then a text-column wall.
3. NES: palette indices, sprite coordinates and tile selection, CHR bitplanes,
   carry-based bounds and sprite attribute flips.
4. C64: VIC-II colour and coordinates, edge-triggered fire, shared character RAM,
   active-low joystick input and packed 24-pixel sprite rows.
5. Atari 800: GTIA colour roles, byte-column coordinates and recentering,
   two-bit ripple patterns, equality-bound pitfalls and indirect bitmap stores.
6. Atari 2600: safe colour/position edits, scanline-based Y selection, mirrored
   playfield bits, one-bit sprite art, XOR-driven fire colour and an unsigned
   position limit.
7. Spectrum: ink and attribute addressing, bitmap/attribute composition,
   BRIGHT bits, measured CPU busy-wait effects, port-driven border input and a
   wall in attribute columns.

**Portable goals.** Move a character, Change a colour and Stop at a wall each
name one existing lesson on all seven machines, so the same outcome can be tried
on any computer. A goal only chooses which existing lesson to open: lesson IDs,
revisions and saved-completion records are unchanged. Every goal currently covers
all seven machines; a machine with no honest match would be a reported gap, not a
near match. Goal data is local catalog data and involves no account, sign-in or
Kiro connection. The lesson for each machine is listed in
[the course guide](LEARNING-COURSES.md#portable-goals).

Each path progresses from first steps to practice, but no lesson is locked. The
next-challenge action stays within a machine until all of its challenges are done,
then offers the next course without automatically switching the machine.
**Every challenge starts from the original built-in example**, not the preceding
lesson's edited source. Save/export experiments before explicitly loading it.
See [the complete course guide](LEARNING-COURSES.md) for all 47 challenges.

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

**Save completion in this browser** is explicit, bounded and validated. Success
is reported only after an IndexedDB transaction commits. A record contains only
lesson ID/revision, completion date, source SHA-256 and native SHA-256. At the 42-lesson
expansion all 42 records fit within the bounded schema; this guide does not re-record
that check for the five later lessons. Earlier lesson records remain valid.
Source, prompts, account tokens and private learner prose are not saved here.
Historical completion never restores live run verification.

Authoritative reads are asynchronous. Saves merge records in the same transaction
that reads them. **Clear current learning records** reads an authoritative revision
before confirmation and refuses if another transaction changes it. Pending writes
reject duplicate Save/Clear actions. Changing lessons while a save is pending does
not change the captured completion or falsely mark the newly selected lesson saved.
Closing the panel cancels an unconfirmed Clear and any pending display refresh,
not an already-confirmed commit. A late read cannot overwrite a newer Save/Clear.

The first successful read migrates valid `second-life.learning.v1` legacy data once.
**Close or reload all older workbench tabs before using upgraded storage.** An old
app can still write its old localStorage key. Those writes cannot be automatically
merged into the new authority, and detected changes are surfaced for recovery.
Legacy bytes and an upgrade recovery backup are retained. Clearing current records
keeps that backup and the migration marker; it does not claim every historical
copy is erased, and it never reimports cleared records. When older-version data changed, **Export upgrade recovery copies** starts a
local JSON download. After checking the download, **Keep using current saved
records** explicitly acknowledges those older-version bytes without importing or
deleting anything. It rechecks the exact recovery snapshot before confirmation
and inside the commit. Stale/failed decisions remain blocked for a new review.
Source-project recovery backups are likewise retained, never silently purged. See
[BROWSER-PROJECT-STORAGE.md](BROWSER-PROJECT-STORAGE.md) for the recovery boundary.

Corrupt, foreign-version, oversized or inaccessible legacy data is left intact with
an error. Blocked, unavailable, aborted or quota-failed IndexedDB operations cannot
fall back to unsafe localStorage writes or report success. Editing, session checks,
native execution and source export remain available. Browser storage is local to
this address/profile and can still be evicted, cleared or lost; export source you
want to keep. These records are not an authoritative transcript or a backup service.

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
`artifacts/learning-expansion/` for the 42-lesson expansion's exact commands, counts and scope.
Those historical counts are not regenerated for the five later lessons (DOS move,
text colour and wall; Atari 2600 limit; Spectrum wall). Tests include:

- model and UI adversarial cases for opt-in behaviour, cancellation, stale builds,
  wrong machines, corrupt/quota-failed storage, exact source context, local-only
  Kiro preparation, compact navigation and preserved source;
- recorded at the 42-lesson expansion: real production assemblers for all 42 edits,
  including NASM running inside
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
