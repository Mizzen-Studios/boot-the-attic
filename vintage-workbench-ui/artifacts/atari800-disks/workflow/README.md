# ATR disk workflow evidence

These are **Node-hosted production emulator tests and framebuffer captures**, not browser screenshots, UI acceptance, or device testing.

Reproduce from `vintage-workbench-ui/`:

```sh
node --test tests/test_atari800_media.mjs tests/test_atari800_disks.mjs tests/test_atari800_workers.mjs
```

`disk-workflow-results.json` records the exact vendored WASM hash, result for every workflow test, native framebuffer hashes, PNG verification, and exported ATR hashes. The workflow tests instantiate the real production machine wrapper and execute the unchanged production worker through the Node bridge. They do not use mocked disks or direct RAM/SIO test hooks.

## Original disk fixture

`original-interactive-128.atr` is reproducibly generated from the MIT-licensed `tests/fixtures/atari800-disk-fixtures.mjs`. It contains an original three-sector 6502 boot program, not Atari DOS, a game, or original Atari firmware. The emulator uses the separately documented redistributable Altirra OS/BASIC.

The boot program installs DOSVEC, prints `ORIGINAL ATR SIO PROBE` through real CIO, and reads sector 4 through real SIO. In joystick mode:

- Left writes byte index XOR `$5A` to sector 4.
- Right reads sector 4 and uses its first byte as a display color.
- Down performs SIO enhanced-density format, replacing the disk with 1,040 128-byte sectors and erasing the boot program.
- Up deliberately executes CPU JAM opcode `$02` to test last-chance export recovery. This control is only in the original test fixture.

## Evidence

- Read-only and header-protected disks reject emulated writes and format with SIO status 144. Exact original bytes remain unchanged.
- Writable 128- and 256-byte-sector copies export the precise changed sector. Independent fresh machines read every persisted sector byte back through SIO.
- Enhanced-density format exports a new exact-size ATR with 1,040 sectors.
- Invalid mounts preserve the running machine and its current writable disk. Nonboot mounts and eject do not reset CPU state.
- BASIC-enabled boot reaches the replacement BASIC prompt. BASIC-disabled boot executes the original disk program.
- `worker-readback-node.png` and `worker-reimport-node.png` have identical decoded framebuffer hashes: a new production worker cold-boots the exported disk and renders the color read from its persisted sector.
- An actual emulated CPU jam returns `worker-recovered-after-cpu-jam.atr` before worker teardown. A fresh machine successfully cold-boots that recovered disk and reads the full written sector.

All PNGs are encoded from actual emulator RGBA output. Tests verify every PNG chunk CRC and inflate the pixel data back to the original framebuffer. The generated disks and images here are test artifacts, not claims that browser controls, downloads, local persistence, or UI recovery have been browser-tested.
