# DOS snapshot ownership and memory

This change reduces redundant allocations without changing the 32 MiB guest
RAM, 4 MiB VGA RAM, 32 MiB FAT16 or 32 MiB ISO limits, the v1–v4 saved-file
format, or the real FreeDOS scenarios.

## Ownership boundaries

- Encoding first bounds the byte inputs, allocates the final envelope once, and
  copies all media, raw state and speaker values before the first asynchronous
  hash. It validates those owned bytes, hashes each payload, then replaces
  fixed-width SHA-256 placeholders in the manifest. No full-size staging copy
  is needed. Raw state inputs are `Uint8Array` values, as emitted by the worker.
- Decoding parses the bounded manifest synchronously and copies each payload
  before hashing. It does not also copy the complete envelope. Buffer subarrays
  and shared inputs are normalized through a bounded plain typed-array view;
  every returned payload has its own exact-length, nonshared ArrayBuffer.
- FAT12 validation is separate from copying, matching the existing FAT16 and ISO
  inspectors. Owned decode/encode bytes are validated without discarded copies.
  Hash, geometry, manifest, raw-state structure and allocation-amplification
  checks remain in force. Device bytes must still match the restored manifest.
- The adapter transfers only its private, validated boot/restore buffers to the
  session worker. The transfer list deduplicates media/state aliases. Direct
  session callers retain clone-by-default behavior unless they explicitly opt
  into surrendering their media with `transferMedia: true`.
- Snapshot/export responses transfer only fresh copies, never mounted buffers.
  Adapter/session closures release no-longer-needed input references. Worker
  teardown, cancellation, paused restore and read-only CD guards are unchanged.

## Evidence and limits

The same isolated configured-host Node test at `fc7982b` passed at **1,268,492
KiB** maximum RSS. An earlier isolated run on that tree had been killed at
1,133,616 KiB, so peak RSS is not itself a fixed process limit. Cgroup limits and
OOM-event files are not exposed in this environment. Earlier saved diagnostic
logs correlated an ISO SIGKILL with `/proc/vmstat` `oom_kill` increasing 64→65;
the two later mobile-gate failures did not record a matching counter, so their
individual cause cannot be proven from those logs alone.

With this change, two isolated real ISO runs passed at **958,840 and 952,984
KiB** maximum RSS, approximately 24–25% below the successful same-tree baseline.
The system OOM counter remained 94→94 for both runs. The second run additionally
asserted that all fresh response buffers really detach after transfer. No forced
GC, altered memory limits, disabled assertions or reduced test media were used.
The test still includes a 32 MiB ISO plus a 32 MiB C: disk, both floppy drives,
invalid raw-device/envelope mismatch rejection, repeated snapshots/restores,
cold reset, real guest reads/writes and raw CD write protection.

Nine focused ownership tests cover wire compatibility across versions, immediate
mutation of every input including speaker state, offset Buffer and shared
inputs, independent exact-sized decoded buffers, invalid media with valid
hashes, actual structured-clone detachment, and direct-session default behavior.
The broader focused non-WASM set passed 44/44 tests. Independent review found no
blocking issue. Run the complete serialized gate from `CONTRIBUTING.md` against
the committed tree; isolated checks do not substitute for that report.

These are Node worker_threads measurements using real pinned v86 and FreeDOS,
with Canvas/file-loader doubles. They are not a browser, mobile-device or
low-memory guarantee. Host headroom varies, and the full-sized snapshot remains
large. Default-host WebAssembly crashes, browser acceptance and public-release
approval are separate gates. Existing historical receipts remain unchanged.

## November 7 follow-up: restore input and mismatch-fixture lifetimes

On base `7255ce5`, the unchanged serial ISO test was killed at 8.65 seconds,
with host `oom_kill` increasing 146→147. The last recorded in-process RSS
high-water was **848,904 KiB**; the Python wrapper reported a kernel child
high-water of **881,416 KiB** after the child exited. SIGKILL prevents a final
Node exit sample, so the in-process telemetry can miss the last peak. The
wrapper metric has a broader, potentially cumulative/inherited child scope; it
is retained separately rather than substituted for the sampled process metric.
Telemetry had already reached the second worker (mismatch restore), rather
than failing at the first save. The mismatch helper retained the valid envelope
while decoding it, encoding another full invalid envelope, and decoding that
again for restore.

The helper now changes only the ISO payload byte and its manifest digest in the
existing envelope. Starting restore synchronously copies every payload before
its first await. A `finally` block immediately restores the original caller byte
and header, and an added full-snapshot hash assertion verifies exact recovery.
The same real-device mismatch still must reject, followed by every original
valid restore, reset, write-protection and eject-recovery assertion.

The decoder also releases its unused input, byte view and DataView immediately
after those independent synchronous copies, before asynchronous integrity hashes.
It does not detach or adopt caller storage. Validation, all independent payload
copies and the worker's existing defensive media copying remain unchanged.

The final candidate passed two strictly isolated ISO runs in 35.05 and 34.86
seconds at recorded in-process RSS high-waters **849,724 and 846,756 KiB**, with host `oom_kill`
unchanged at 149. All eight workers terminated in each run. The subsequent
serialized focused checks passed **36/36**, including offset/shared inputs,
caller mutation before hashing completes, wire format and transfer ownership.

One earlier candidate run overlapped focused tests and was killed. It is retained
as contaminated evidence, not an isolated result. Worker-media buffer adoption
was explored but is not retained. Measurements and the final scenario receipt
are in `artifacts/dos-snapshot-lifetime-20261107/`. Host-wide OOM counters are
not process-specific attribution; these results do not establish a fixed memory
ceiling, a full aggregate pass, or browser/mobile acceptance.
