# Native DOS COM debugger

The optional debugger is a separate v86 WebAssembly build. It uses v86's real
interpreter, timers, IRQs, BIOS and FreeDOS. It binds the initial breakpoint to
the loaded COM's PSP, real-mode code segment and exact machine code. It never
applies an IP-only breakpoint to a different DOS segment. Step executes one
decoded instruction; a halted CPU does not pretend to be at executable source.
The RAM view is read-only, relative to that COM segment.

The editor uses byte-verified NASM listings for flat 8086 COM programs with
`ORG 100h`. It does not claim source mapping for macros, multiple sections,
other executable formats, modified instruction bytes or BIOS/DOS firmware.
Use normal Run for arbitrary native programs, disks and snapshots. The ordinary
v86 runtime, compiler VM and snapshots retain their existing identities.

- [v86 licence and pinned upstream source](README.md)
- [Optional native debug source](../../licences/build-inputs/native/dos-debug/attic_debug.rs)
- [Rebuild recipe](../../licences/build-inputs/native/dos-debug/build-debug.sh)
- [Rust 1.99.1 source and notices](https://github.com/rust-lang/rust/tree/1.99.1)

Upstream v86 commit: `315b2b0b758703ef0e6cc7b4088d6068f83f3c20`.
The recipe uses Rust/Cargo 1.99.1 with the `wasm32-unknown-unknown` standard library,
and the pinned clang and Binaryen binaries from Emscripten 4.0.10. The [Rust
toolchain checksums](../../licences/build-inputs/native/dos-debug/rust-toolchain.sha256)
are the checksums of the official distribution archives. The original dual
MIT/Apache notices for the linked Rust runtime apply alongside the existing v86,
SoftFloat and Zstandard notices. The browser validates both artifact hashes.

Bundled Rust notices: [copyright](../../licences/build-inputs/native/dos-debug/COPYRIGHT),
[Apache-2.0](../../licences/build-inputs/native/dos-debug/LICENSE-APACHE),
[MIT](../../licences/build-inputs/native/dos-debug/LICENSE-MIT).
A clean rebuild reproduced the packaged archive byte for byte.

## In-session checkpoint slot

The debugger keeps one reusable, opaque slot for the current session only. The
slot is not a portable save or file, and it adds no import or export format.

- **When Save is accepted:** the session is paused, bound to the original
  real-mode COM, at a program fetch with a displayed frame. It is refused for a
  HLT stop, a cross-segment stop, or when outside media is present.
- **What the slot holds:** an upstream v86 state snapshot plus isolated sidecar
  words. The sidecar words are kept apart from the upstream snapshot. The
  effective arithmetic flags are materialized independently of the lazy flag
  state. The original COM and the current breakpoints are owned by the run.
  They are not serialized in the slot. Restore keeps the current breakpoints.
- **Restore:** the exact saved frame is shown, and the session stays paused. The
  guest does not tick until Resume or Step. Restore forces a report with the same
  stop reason as the saved stop.
- **Unchanged:** the ordinary v86 runtime and the portable snapshot format.

Local build hashes (SHA-256). The original source was rebuilt, and a second
rebuild produced the same hashes. These are the previous ABI baseline:

- raw: `26e783d1d5ce22e0da061828a92b35424564e667b5022ef568e20f02b37cce9f`
- gzip: `5518e54b08f394992a520f39b482aa2f758290a3081c030c758cd9d470ed829a`

Two local Rust rebuilds of the sidecar produced identical output. Recorded
hashes (SHA-256):

- raw: `88341a02e6a82f219824615cd15fec53722c255b21d9ed9d71d3fc079621e8bc`
- gzip: `c9388d67cbe3ae16d221ab63f49167afee8ae4cc6967b7efdfcbc266eaa43b65`

These hashes only record the local rebuilds. They are not a verification
result for the watch design below, and the previous baseline hashes above are
not replaced by this entry.

## Design: read-only value watches (no tests yet)

This section is a design. It has no tests and no verification yet, and none of
it is claimed to work.

- **Count and scope:** up to eight read-only value watches. Each watch targets
  an offset in conventional RAM that is bound to the loaded COM. Offsets are not
  DS-relative, and hardware I/O ports are not watched.
- **When checked:** a watch is checked at a matching COM prefetch, that is, when
  the program fetch is for the bound COM.
- **Settings:** watches are host settings. They are not saved in the checkpoint
  slot and are not part of any portable file.
- **Checkpoint:** stop reason 6 at a verified paused watch is eligible for the
  same ADC2 checkpoint. On restore the display is paused, and no new watch hit
  is fabricated.
- **Previous ABI baseline:** the exact verification in the next section was
  recorded against the previous ABI. It remains that historical baseline and is
  not re-verified for the watch design.
- **Unchanged:** this entry changes no claim about the normal runtime, portable
  snapshots or any release.

## Verification (previous ABI baseline)

- **Chrome, actual IDE, 1440 px and 390 px touch emulation:** source line
  7, 8, 7 (restored, immediately paused), 8. AX 5, 6, 5, 6. Repeat restore
  worked. Stop invalidated the slot. The source was unchanged. No off-host
  requests or page errors were observed.
- **Actual v86 in Node, two breakpoints with the same stop reason:** exact
  registers, count and native RAM bytes matched. Branch JNS followed the
  preserved effective sign. The current breakpoints were retained. Repeat used
  the latest handle. A HLT stop was refused.
- **Tests:** 26 focused tests passed, plus a separate HLT invocation.
- **Build:** the existing baseline binary was reproduced. The final build was
  reproduced twice.

The 390 px run is viewport and touch emulation, not a physical phone. No
physical-machine, 3D room, deploy, public release or video claim is made or
implied.
