# Verify your recorded route on a real NES emulator

In **Create → Playable signal quest**, edit or import your map, choose **Test map**,
and move with the arrow keys or movement buttons. Up to 256 attempts are recorded,
including walls, edges and locked exits. Then choose **Verify route on NES**.

This explicit action captures the current map, drawing and recorded route. A
separate local Worker generates its exact NES assembly, compiles a real NROM
cartridge with bundled ca65/ld65, boots the production JSNES core for 60 frames,
and replays each attempt with four pressed frames and four released frames.
After boot and every attempt it compares native position, remaining signals,
victory and all 192 map bytes with the editor simulation. The first disagreement
stops verification and displays the step, field, expected value and native value.

A match covers **this route only**. A matching incomplete route explicitly says
the exit has not been reached. This is browser CPU emulation, not a physical NES
test, proof of every possible route, or verification of the other six systems.
The symbolic editor simulation and real native verification remain distinct.

## Inspect and keep the exact result

The panel shows the actual final native frame and each compared checkpoint.
Expanded identities include input, source, cartridge and frame SHA-256 values.
Explicit downloads provide:

- The exact `.nes` cartridge that was replayed.
- The exact `.asm` source used to compile it.
- An unsigned JSON receipt with the captured map, drawing, route, source,
  checkpoint comparisons, hashes and verification limits. Cartridge and frame
  bytes are not embedded in the receipt.

The main thread independently validates result structure, captured inputs,
generated source and all artifact hashes before exposing a result or downloads.
It reproduces expected checkpoints and verifies consistency with the Worker
observations. This is not an independent second emulator run or a signed certificate.

## Cancellation and privacy

No account, cloud model call or upload is needed. The Worker reads bundled local
compiler/runtime assets. Your open source, live game and saved projects are not
replaced or started. Native verification is opt-in and times out after 90 seconds.

Cancel verification, another recorded move, Restart/End, a map/drawing edit,
undo/redo, an import, closing the panel, switching composition mode or applying
source discards the old result and disables its exports. A late result cannot
restore an obsolete proof. At the 256-attempt limit, restart the editor test to
record a new route.

## Evidence and provenance

The core and unit tests were developed with two genuine Kiro requests, then
independently reviewed. Original answers, failures and corrections are retained.
The UI, Worker/client boundary, result audit, native tests and integration were
assistant-authored. See [the dated contribution record](../KIRO-WORLD-NATIVE-PROOF-RUN.md).

The affected local suite passed 175 checks, including actual ca65/ld65→JSNES
replays, exact exported-source recompilation, deliberately corrupted native
observations, cancellation, stale-result and export checks. This is a scoped
suite, not the complete product aggregate. Browser/hosted evidence, when added,
records its own exact scope under `artifacts/world-native-proof/`.

## Explicit live playback

A matched proof now offers **Choose NES to play**, followed by **Play this verified NES cartridge**. The guarded handoff preserves source and drawing, revalidates exact captured bytes, and asks before replacing a selected cartridge or live run. Live play starts from reset rather than the recorded replay's final state. See [WORLD-NATIVE-PLAYBACK.md](WORLD-NATIVE-PLAYBACK.md) for the identity, cancellation, unsaved-source and route-only boundaries.
