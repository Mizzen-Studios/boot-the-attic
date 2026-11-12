# DOS pending-input snapshot correction

Prepared 2026-11-09 against candidate `50eb658`.

## Verified defect

The pinned v86 JavaScript PS/2 controller stores device settings and its last
port-60 byte, but omits the keyboard and mouse FIFOs and the output-ready/aux
flags. Its restore method clears those fields. The CPU/PIC snapshot can retain
a pending interrupt whose corresponding input byte has therefore disappeared.
An empty port-60 read returns the stale last byte without lowering the interrupt.

The deterministic regression loads the actual pinned controller implementation
unchanged and demonstrates that loss. The previously retained multimedia failure
showed `eecho` after restore; this defect is a plausible cause, not proof that it
caused that particular run. It does not explain all DOS startup/NASM deadlines.

## Local integration

`src/emulators/dos-ps2-state.mjs` wraps the individual controller instance before
any restore. Existing upstream slots 0–27 stay unchanged. A tagged slot 28 stores
both ordered queues (at most 1,024 bytes each) and the output-ready/aux flags.
The guest is stopped for capture. Restoring copies the queues directly and does
not replay keys, invoke a keyboard API, or synthesize another interrupt: the
snapshot already contains the matching PIC state. Malformed extensions fail
before controller mutation.

The pinned upstream JavaScript/WASM assets, their hashes, CPU/JIT policy,
compiler settings and all product timeouts are unchanged. This original MIT
integration module is a local runtime adaptation, not an upstream v86 release.

Legacy snapshots continue through the upstream compatibility path; bytes already
missing from them cannot be recovered. Older application builds ignore the new
slot and retain their old lossy behavior. No cross-runtime migration claim is made.

## Checks and limits

- `tests/test_dos_ps2_state.mjs`: actual pinned controller, queue ordering, full
  and wrapped FIFOs, selected mouse output, IRQ non-replay, legacy states and
  malformed extensions. No timers or CPU/WASM boot are needed.
- `tests/test_dos_ps2_state_wasm.mjs`: full production Worker, real FreeDOS/v86,
  pending make/break interrupt, fresh-machine restore, and exact one-character
  guest echo. Existing startup and test deadlines remain bounded.
- Run the complete clean-commit offline gate before release. Focused checks are
  not browser, GPU, physical-device, live-Kiro, licensing or release acceptance.

The 139/151 report for `50eb658` and all prior receipts remain historical failures
and are not overwritten by this correction.
