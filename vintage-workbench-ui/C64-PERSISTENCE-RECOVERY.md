# Rebuilt C64 persistence checkpoint

This is new local work on the independently recovered `f4ffa40a504ce1a4c455a571afa74f8cad430fd2` tree, not a recovery of the lost later commits. The reconstruction baseline has the exact original Git tree `5a5465f213cda3fe170727d288710db8286ca31d`. Its newly created local commit is `3d8dff6001f7430b05962c42061686b832ac340e`; that commit must not be described as original upstream history. The untouched archive recovery remains separate. No remote, upload, push or deployment was used for this reconstruction.

## Restored functionality

- VICE D64s are protected by default. An explicit checkbox enables writes only for a selected native D64, not firmware boots, compiled PRGs or snapshot restores.
- Pause and download current D64 flushes VICE GCR/BAM/stream caches and returns a copied MEMFS image. It never overwrites the original import. A download-start message does not claim that the browser saved the file successfully.
- Stop, machine switch, project replacement and tab unload warn about a writable runtime copy. Downloading does not suppress the warning because downloads cannot be acknowledged by the app.
- `.slvice` packages contain native VICE machine state, a paused display image, controls, region, frame counter and current D64 bytes when present. Core and firmware SHA-256 identities must match. Native modules are bounded and allowlisted; system/drive ROM and cartridge/tape modules are rejected. D64 references must be the exact canonical MEMFS basename.
- Restore prepares a separate Worker, validates/loads everything first, and replaces the live runtime only after success. Restored sessions start paused and muted, without advancing a frame to repaint the display. The chips `.slc64` format remains separate and supported.
- Ordinary capture errors retain the paused core. A capture timeout retains the Worker and its pending request rather than terminating it; a late reply clears the lock. Explicit Stop can still discard it. Startup/frame watchdogs and actual crashes can still lose unsaved runtime data.

Firmware-boot, PRG and D64 snapshots are supported. G64, tape and cartridge snapshots remain explicitly unsupported. There is no browser-local C64 disk library, autosave, multi-disk swap UI or cartridge persistence in this checkpoint.

## Verification on this checkpoint

Node 24.22.1 used the declared `--wasm-num-compilation-tasks=0 --no-wasm-tier-up` flags for native-core tests. Evidence is in `artifacts/c64-persistence/`.

- 102 C64 tests passed: genuine production WASM boot/execution/CPU-RAM snapshot restore, NTSC/PAL state behavior, firmware/core mismatch and malformed-file rejection, current D64 byte isolation and bundled-disk round trips, production Worker snapshot/D64 transport, chips regressions, and deterministic UI/adapter lifecycle tests.
- 148 additional deterministic Room integration cases passed. These are DOM/adapter harness tests, not a browser rendering claim.
- Five VICE package checks passed, including corresponding-source hashes, exclusions and the binary fingerprint audit.
- Native write assertions passed with a disposable test-only link of the same bridge/core: a protected sector write is rejected; an opted-in native sector write survives flush and remount; unit bounds and a D81 disguised as D64 are rejected. The production binary does not export the test's raw sector APIs.
- Two independent clean Emscripten 4.0.10 builds were byte-identical. Current WASM SHA-256: `5140c731e95bedd2a00e4f5a3dc0221028cacd0a959fd03416d1bdf3ad8817f2`. Exact inputs/results are in `src/vendor/vice/BUILD-PROVENANCE.json`, `source/REPRODUCIBILITY.json` and `source/WRITABLE-D64-VERIFICATION.json`.
- Nine licence-package checks passed, including 422 same-origin licence/source/document links. The static licence index and copied native build inputs were regenerated and verified.

Tests use the existing lawful Open ROMs. The D64 production snapshot tests use an original inert 1541 firmware fixture, which proves media/state transport but cannot execute Commodore drive DOS. Native write tests use VICE's real virtual-drive/disk-image APIs. No proprietary firmware or commercial games were downloaded.

## Remaining limits

This is not a full replacement for the lost 990-check checkpoint or an assertion of complete former feature parity. The DOS reconstruction is separate work. Broader software/drive-firmware compatibility, real guest SAVE/CLOSE through a genuine 1541 DOS ROM, actual browser Worker/CSP/Canvas/download behavior, device audio and mobile controls remain unverified in this reconstruction. No browser was launched for these tests.

Finish guest saves and close guest files before capture: host flush does not finish pending guest commands. Upstream GCR/BAM functions return void, so stream flush success is not a complete sector-level transaction guarantee. No autosave or crash-recovery guarantee is made. Native export still means original imported/compiled bytes; use current-D64 download or `.slvice` for runtime disk changes.
