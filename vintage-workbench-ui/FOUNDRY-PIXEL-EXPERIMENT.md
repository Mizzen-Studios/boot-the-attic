# Follow my pixels: one drawing, two measured machines

Sprite Foundry now connects original artwork to actual linked cartridges and
native video output. **Build & verify both consoles** captures the current 8×8
drawing, generates the two supported full assembly programs, compiles them with
the production RGBDS and ca65/ld65 toolchains, and measures fresh Game Boy and NES
replays. It does not replace the open editor, run its current source, switch the
selected machine, alter the live game, save to browser storage, upload anything,
or call Kiro.

This is a bounded experiment, not arbitrary game conversion or a general
dataflow debugger. The prior Ghost Garden START_X lens stays unchanged and
continues to require its exact original recipe.

## Try the complete loop

1. Open **Sprites** on the code screen and draw an asymmetric character. Include
   indices 1, 2 and 3 and some transparent cells so differences are easy to see.
2. Choose **Build & verify both consoles**. The button explicitly starts six
   real local builds: artwork, blank-sprite control and independently encoded
   palette control for each target. Work is sequential in a disposable Worker.
3. Inspect both actual full frames and enlarged 8×8 crops. These are real
   emulator framebuffer bytes, not a rendering of the drawing grid. Game Boy
   and NES use different palettes. Transparent cells show the real background.
4. Use **Inspect pixel without painting** (including on touch devices), or
   arrow keys in the drawing grid, to select a cell without changing the art.
   The experiment shows its two plane bits, actual cartridge offsets/bytes and
   measured screen RGBA value on both systems. **Reveal source row** opens the
   corresponding line in the exact compiled, read-only experiment source. It
   does not falsely select an unrelated line in the user's open editor.
5. Explicitly download either exact measured `.gb`/`.nes`, the corresponding
   editable source project, or the experiment receipt. The receipt contains the
   drawing, both full sources and hashes, not a signed certificate. Cartridge,
   source project and the existing editable-drawing export remain distinct.
6. Choose **Play this measured cartridge** on the currently selected console.
   For the other console, choose **Choose Game Boy/NES to play** first. This
   uses the normal Save/Discard/Cancel and writable-media checks. The measured
   proof stays open across machine selection, including a cancelled switch or
   failed save. A successful switch **never auto-plays**; press Play explicitly.
   Playback rechecks the cartridge, source and drawing SHA-256 values before
   stopping the previous run. Replacing an existing imported cartridge or run
   asks first. The open source is neither replaced nor compiled, and nothing
   is saved automatically. Use **Export drawing** to resume visual editing later.
   Download/reimport remains available as an alternative.

Editing, Undo, changing the draft target, importing different art or closing the
panel clears the experiment and cancels a pending Play. Selecting a machine
through the proof's Choose button does not change the drawing's draft target or
clear the proof. A newer navigation/import, source edit or runtime operation
supersedes a pending Play. A cancelled launch may already have stopped the old
run; cancellation does not pretend to restore emulator memory. Once playback
has started successfully, later drawing edits or closing Foundry do not stop it. Selecting a different cell only changes the linked
explanation and does not rebuild. Cancel, timeout and failures terminate the
Worker and do not substitute calculated success. Downloads are user-triggered;
a started download is not proof of a file saved to disk.

## What is actually verified

- Both complete original templates are SHA-256 pinned before source generation.
  Existing sample authorship and comments remain intact.
- Source/native hashes come from the production compilers and are independently
  recomputed over captured bytes. The Game Boy `TileData` address comes from the
  real RGBDS symbol output; NES NROM uses the verified CHR tile-2 file offset.
- Each linked cartridge's 16 sprite bytes must equal the captured drawing's
  encoding. Control builds may differ only in this tile and Game Boy global
  checksum bytes. Missing symbols, altered templates and other changes fail.
- Calibration is literal `$55/$33` assembly, independent of the artwork
  encoder. Its actual pixels must match a repeated 0/1/2/3 pattern against the
  independently compiled blank-sprite background. Every pixel of that control
  frame is checked, not just the three sampled palette colors.
- The user's entire real framebuffer must then equal that real background plus
  the captured 64-cell drawing using measured native palette colors. Every
  surrounding pixel is checked. A blank drawing is valid and honestly reports
  zero changed pixels. Indexed-cell verification does not imply that every
  opaque cell differs in RGB from the background beneath it.
- Game Boy uses a fresh production binjgb instance, palette 79, hardware setting
  2, no input, and exactly 4,194,304 ticks. NES uses production JSNES, no input,
  and 60 frames. Replays are observations at those defined points, not physical
  hardware tests or a claim that both machines have identical timing or colors.
- The local binjgb WASM fingerprint is checked before use. The Worker is
  terminated after success, error, cancellation, or a maximum 90-second budget.
  Measurement never accesses the live emulator. The separate explicit Play
  action sends the exact captured cartridge to the production native runner.
  The running-screen note retains abbreviated cartridge/source identities; full
  source, drawing, frame and cartridge hashes are in Build evidence. The source
  hash is experiment provenance, never a claim that the editor was built.
  Live input and elapsed time can change the screen beyond the measured frame.
  Later **Run imported file** actions recheck the measured cartridge identity.

## Test scope

`test_foundry_pixel_native.mjs` executes production WASM compilers and CPU/video
cores for three asymmetric drawings, plus a blank drawing, and checks mutations,
symbols, frame corruption, unsupported templates and cancellation. This is
Node-hosted execution. `test_foundry_pixel_core.mjs` tests strict capture and the
client's Worker lifecycle. `test_foundry_pixel_view.mjs` uses DOM doubles for
linked byte/source selection, exact export bytes, stale results, cancellation,
missing canvas and failed replay. `test_foundry_play_handoff.cjs` exercises the
actual room/controller/Foundry wiring with DOM, proof and runtime doubles. It
covers exact byte handoff, target selection with retained proof, save failure,
source/media protection, overwrite denial, stale/double-click actions, closed
panels, newer imports/runtimes, hash mismatch and runtime errors. Those fixture
proofs are not fresh measurements or native playback evidence. Existing Foundry
tests remain unchanged in their scope. A transport shim is not a browser or CSP test.

Real-browser acceptance remains open: sandboxed Chromium could not start in this
executor because the OS refused its socket operation. A temporary writable
profile and approved command escalation did not change that result. No browser
sandbox was disabled. Do not describe this feature as phone, screen-reader,
Worker/CSP or protected-preview tested until those checks actually run.

Manual acceptance must cover desktop and 390px/320px widths; keyboard-only
painting and selection; source reveal scrolling; both actual replay frames;
Worker/CSP/error/timeout paths; changing art during a replay; closing/reopening;
all explicit downloads and native reimports; unchanged source/live game during
measurement; and explicit measured Play for both targets, guarded target
selection, overwrite denial, pending launch cancellation and visible playback
identity. Real-browser acceptance of the new handoff is still open.

## Product judgment and evidence boundary

Independent read-only product and competition research converged on connecting
the existing creation and explanation workflows rather than adding emulator
breadth. Three **simulated user proxies**, not interviewed users, exposed the
gap for a newcomer artist, a curious programmer and a keyboard-only learner.
This extension addresses that gap with a user-owned result that can be examined
across two architectures. It is an internal product judgment, not demonstrated
learning efficacy, a judge score, a unique-in-the-world claim or a win forecast.

[8bitworkshop](https://github.com/8bitworkshop/8bitworkshop) already offers browser
retro development, asset editing and deep debugging. Our defensible proposition
is this particular account-free drawing-to-two-native-artifacts experiment,
not inventing browser retro programming. [Faxi's verified 2025 Resurrection
entry](https://devpost.com/software/faxi-16iecy) illustrates a concrete useful
old-to-new loop; no causal claim about why it won is made.

[Current official rules](https://kiroween.devpost.com/rules) and
[FAQ](https://kiroween.devpost.com/details/faqs), checked November 7, 2026,
set the deadline at **December 4, 2026, 22:00 UK/UTC** and require material Kiro
use, newly created work in the submission period, a public open-source
repository with root `.kiro`, and a public under-three-minute demonstration.
Private app access is possible with working judge instructions. The five
equally weighted criteria are Potential Impact, Technological Implementation,
Design, Innovation/Idea and Presentation. Those obligations remain separate from
this feature. No public repository, submission or video was created here.

The new experiment is assistant-authored and is **not new Kiro-use evidence**.
Original Kiro-authored sample provenance remains preserved. Existing release,
rights, judge-access, live-Kiro and manual testing gates remain in force.
