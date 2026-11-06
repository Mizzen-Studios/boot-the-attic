# Writable ATR milestone evidence

These reports belong to the disk-workflow runtime identified by this folder's `build-provenance.json`. Earlier reports in the parent folder describe the earlier milestone and remain unchanged.

- `disk-report.json`: 15 real-core disk integration checks, including read-only write/format rejection, header protection, snapshot byte accuracy and heap bounds, invalid replacement preservation, sector bounds, resets/eject/remount, three double-density boot conventions, geometry-changing formats, maximum supported image size, and self-booting original program variants.
- `disk-transaction-report.txt`: native-only stdio fault injection for candidate write, preflight, final mount/rollback, flush failures, and exceptional failed rollback with old bytes recoverable. Test hooks are absent from production.
- `test-report.json`: the 12 earlier integration checks rerun against the new binary.
- `differential-report.json`: native/WASM full RAM, RGBA, PC/frame counters and bounded PCM comparison, including the diagnostic ATR API.
- `original-sio-probe.xex`: original mailbox-driven 6502 program. It displays a title through CIO and performs disk commands through SIO.
- `original-blank-128.atr` and `exported-written-128.atr`: exact input/output proof. Only sector 4 changes, to byte index XOR 0x5a.
- `original-boot-write-probe.atr` and `original-boot-format-probe.atr`: original self-booting diagnostics, reproduced by `disk-fixtures.mjs`. No DOS or proprietary firmware/software is included.

The companion Acid800 report retains known selected-machine limits: 24 passed, 32 failed, 2 skipped. This milestone is not a claim of perfect hardware, original-ROM, commercial software, browser audio-device, or physical-controller compatibility. Disk exports are not machine saved states. A host must compare snapshots before discarding a writable copy; format commands do not necessarily emit an activity callback.
