# Review-driven ATR recovery evidence

These are **Node-hosted production emulator tests**, not browser or UI acceptance. This directory preserves the expanded 12-test workflow report separately from the earlier 10-test evidence in `../workflow/`.

Reproduce from `vintage-workbench-ui/` without overwriting the earlier workflow evidence:

```sh
A8_DISK_WORKFLOW_REPORTS=artifacts/atari800-disks/workflow-review \
  node --test tests/test_atari800_disks.mjs tests/test_atari800_media.mjs tests/test_atari800_workers.mjs
```

The run passes 25 tests: 12 production disk workflow checks, 10 media/parser checks, and 3 existing production compiler/worker checks. The full disk workflow report includes exact vendored WASM, disk, and real framebuffer hashes. PNGs are Node framebuffer captures with CRC and decoded-pixel verification.

## Startup crash before worker initialization finishes

`original-startup-write-jam.atr` is an original boot program generated from the MIT-licensed `tests/fixtures/atari800-disk-fixtures.mjs`. It performs a real emulated SIO write of byte index XOR `$5A` to sector 4, then deliberately executes CPU JAM opcode `$02` during the factory's initial 120-frame boot. No host input or memory injection is involved.

Both the machine factory rejection and the production worker's initial `load` error include the full modified disk. The worker never reports ready. `worker-recovered-startup-jam.atr` matches the original with exactly the expected sector-4 change. An independent normal machine mounts that recovery snapshot without rebooting and reads every expected sector byte through SIO.

## Self-format outside the import subset

`original-format-1-sector.atr` and `original-format-2-sector.atr` contain original 6502 boot programs that issue PERCOM `$4F`, then FORMAT `$21`, through real SIOV. Both operations return success status 1. These programs contain no Atari DOS or game bytes.

- `exported-raw-1-sector.atr` is the exact 144-byte disk produced by the emulated drive.
- `exported-raw-2-sector.atr` is the exact 272-byte disk produced by the emulated drive.

The production wrapper and worker can snapshot and export both raw disks. The application's stricter parser and import paths reject them because supported imports require at least three sectors. The tests verify that a rejected mount leaves the running machine and its raw recovery disk intact. These deliberately unsupported-format exports are recovery artifacts, not supported reimport fixtures.

All previous workflow tests also pass unchanged, including read-only protection, writable 128/256-byte sectors, independent reimport, enhanced-density format, BASIC selection, running-CPU crash recovery, and serialized worker commands. The default interactive fixture's SHA-256 remains unchanged.
