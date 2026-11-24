# Optional C64 instruction debugger
The C64 assembly debugger uses the same pinned floooh/chips source and Open
ROMs as the normal C64 runtime. It adds an opt-in, sidecar build of the
original integration; no ROM or host runtime is embedded in the binary.
Normal play, VICE, and save/restore continue to use their original runtimes.
Snapshot export is disabled in the debugger, avoiding ambiguous file digests.

- [Original project and build components](./README.md)
- [Upstream MIT license](./LICENSE)
- [Debug build recipe](../../licences/build-inputs/native/c64/build-debug.sh)
- [Debug wrapper](../../licences/build-inputs/native/c64/c64-debug-wasm.c)
- [Instruction clock](../../licences/build-inputs/native/c64/c64-debug-ticks.h)

Compiler: official WASI SDK 34, clang 23.1.0-wasi-sdk
(`895aa2c896ada719451be2e3673c83da8ddf1141`).
Linux x86-64 .deb verified against release SHA-256:
`09f37a478107bf30381e0d8922ac678ebe998de59e574f96830f08e520908d4a`.
Used for compilation only. Built with -nostdlib; the resulting WebAssembly
has no imports and contains no WASI library or WASI shim.

- `c64-debug.wasm` SHA-256: `5b5611dac95ae80a6907f4b17249cd1f5602fcf9a1038e1ca93e9644ce0bb891`
- Unchanged `c64.wasm` SHA-256: `d6603a30943df2fc9990127b848c3d6beb01a24f8fdc67c23a5377944a08beb8`

Automated verification uses the exact compiled sidecar and production
browser Worker module under a Node worker transport. It checks the first
op-code breakpoint, single instruction stepping, RAM, same-PC branches,
continued runs, and partial-frame video and SID parity. A separate regression
tests original Wasm machine snapshot export and restore using the same ROMs.
