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
