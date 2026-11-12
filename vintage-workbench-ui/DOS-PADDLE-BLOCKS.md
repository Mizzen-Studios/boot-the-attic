# Paddle Blocks: existing DOS game adaptation

This additive entry adapts Mohamad Hosein Bemani's MIT-licensed DOS game,
[pong-8086-asm](https://github.com/mhbemani/pong-8086-asm/tree/b94679b1b85ee2f55b97e21485456e11bfbc24d5),
pinned to `b94679b1b85ee2f55b97e21485456e11bfbc24d5`.
It is not an original Second Life game or an official upstream release.

The original source, licence and README are retained byte-for-byte in
`src/games/dos-paddle-blocks/upstream/`. Their Git blob IDs and SHA-256 checksums
are checked by `tests/test_dos_paddle_blocks_contract.mjs` and recorded in
`src/games/dos-paddle-blocks/provenance.json`.

## What changed

- The original paddle, ball, wall/paddle/block collisions, random block system,
  score rendering and five embedded block-number patterns are retained.
- Added a ready screen, Space launch, R restart, visible controls and held
  win/loss states. A miss no longer unexpectedly returns to the command prompt.
- Replaced the CPU-speed-dependent delay with one step per BIOS tick, about
  18.2 Hz. Each physics step still moves only one pixel.
- Replaced 80186+ register-save/immediate-multiply instructions and an explicit
  near conditional jump with 8086-compatible sequences. Actual NASM assembles
  with `cpu 8086`, rather than assuming compatibility from the upstream name.
- Initialized DS, ES and DF, made video page selection explicit and cleared the
  high byte before indexing the ball-colour table.
- Kept the complete upstream MIT notice both in the source and LICENSE.txt.

`tools/adapt_dos_paddle_blocks.py` reproduces `main.asm` from the untouched
upstream source. Its transformations check the expected occurrence counts.

## Integrating the isolated entry

1. Copy the additive files listed in the delivery inventory into the workbench.
2. Import `DOS_PADDLE_BLOCKS_ENTRY` from
   `./game-library/dos-paddle-blocks-entry.mjs` in the existing third-party catalog
   and add it once to the existing library array.
3. Run the library's integrated hash, strict V2 project and lifecycle tests.

This worker did not edit a shared catalog, compiler, emulator, runtime manifest
or browser UI file. Its base is the retained Nov9 checkout, not a claim of an
exact match to the latest remote checkout. Integration must reconcile against
the target checkout before committing or publishing.

## Playing and making one change

Left/Right moves the paddle five pixels per BIOS key event. Space launches.
R resets to the original ready screen, clears the score and resets blocks.
Native Esc returns to FreeDOS. In the workbench, ordinary Escape releases focus;
use its vintage Esc control to send an Esc key to DOS.

Thirty paddle hits wins. The first block appears after three hits; subsequent
blocks appear after one to three hits. Their displayed stamina is one to five.
There is no sound code or persistent save progress.

Change `border_color equ 0x03` to `border_color equ 0x0D`, then Build & run.
The actual native initial frame changes exactly 499 cyan border pixels to
magenta with no other pixel or geometry changes.

## Verification

Run from `vintage-workbench-ui`:

```sh
python3 tools/adapt_dos_paddle_blocks.py
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --test --test-concurrency=1 \
  tests/test_dos_paddle_blocks_contract.mjs tests/test_dos_paddle_blocks.mjs
node --test --test-concurrency=1 tests/test_browser_nasm.cjs tests/test_browser_dos.cjs
```

The four focused tests check:

- Exact upstream Git blob hashes, licence retention, source/catalog hashes,
  ASCII/32 KiB constraints and strict four-file V2 export/reimport.
- Actual production NASM 2.16.03 in FreeDOS/v86, not a stub assembler.
- Actual emitted .COM in fresh production v86 Workers, serialized with at most
  one live guest and all guests terminated.
- Matched no-input ready-state control, movement that changes only ten paddle
  pixels, reversal to the identical frame and both boundaries under repeated
  input.
- Launch, a natural no-input miss, natural paddle hit with score/bounce, and
  repeatable restart after both miss and score.
- Native visible source edit, binary export/reimport, and repeatable builds.
- Accelerated initial-data fixtures for native block drawing and the final
  29-to-30 point victory/replay branch. These fixtures change only initial state,
  not the runtime, and are not the distributed source or binary.

The additional two existing protocol test entrypoints use fake Workers. They
are regression checks, not the native execution evidence above.

Artifacts under `artifacts/dos-paddle-blocks/` include the native COM, edited COM,
source-project JSON, actual 320x200 framebuffer PNGs, licences, logs and the
machine-readable native evidence. PNGs are guest framebuffer captures, not
browser screenshots; `fixture-*` pictures are explicitly accelerated fixtures.

The Node 24.22.1 / V8 13.6.233.17-node.58 configured-host flags above are the
retained project's documented stabilization settings. A default-host run hit
`jit_page_->allocations_.erase(addr) == 1` after the main play/edit/reimport checks.
`default-host-jit-failure.log` is retained. The passing configured-host run does
not resolve or conceal that default-host limitation. No validation or sandbox
was disabled and production v86/NASM code was unchanged.

Browser UI, Canvas/WebGL, mobile, physical 8086 hardware, a complete unassisted
30-point playthrough and exhaustive randomized block collisions remain
unverified. No deployment or shared publication was performed here.

## Exact native output

- Source: 17,702 bytes, SHA-256
  `73bd8989617693b5f20fe98f471e8cff63b5286c1a442e6db319d11d91a8220b`.
- Native .COM: 1,946 bytes, SHA-256
  `a1ae5050cb23e1baed61ccea6ae37a638f04457cb11c70b59fc80e1df832a553`.
- Edited .COM: SHA-256
  `de887dd1ace2a6e90939fbef82dd88ff8d0563a2fe9e8007febad45c90361d7a`.

The source-project export contains main.asm, LICENSE.txt, LICENSING.md and
README.txt. It excludes the compiler, emulator, firmware, runtime font bytes
and later user additions. These dependencies keep their own separate licences.
Retain the accompanying MIT licence and scope with the native COM files.
