# Opt-in Game Boy debugger
The regular ROM runtime and original binary are unchanged. The debugger
selects a separate binjgb reactor with a small instruction-retirement
counter, pre-fetch breakpoint hook, and a side-effect-free paused VRAM snapshot. It supports 32 KiB ROM-only builds.
It does not bundle ROMs, BIOS, experimental MBC support or an OS.

- Upstream: [binjgb, exact pinned commit](https://github.com/binji/binjgb/tree/16621111ed0ee73bcc45c912a823bcebedcffc0f)
- Upstream archive checked locally: 675bc56e1114342b69c36143af05c80eee1c43646ba23619fca87a54844631fe (SHA-256)
- [Original MIT licence](./LICENSE)
- [Debug source patch](../../licences/build-inputs/native/gameboy/patch-binjgb.py)
- [Build recipe](../../licences/build-inputs/native/gameboy/build-gameboy-debug.sh)
- [WASI SDK 34 source and distribution](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-34)
- [WASI libc notices](../cc65/WASI-LIBC-LICENSE.txt), [Apache-LLVM](../cc65/WASI-APACHE-LLVM-LICENSE.txt),
  [Apache](../cc65/WASI-APACHE-LICENSE.txt), [MIT](../cc65/WASI-MIT-LICENSE.txt),
  [musl](../cc65/MUSL-COPYRIGHT.txt), [cloudlibc](../cc65/CLOUDLIBC-LICENSE.txt),
  [compiler-rt](../cc65/LLVM-COMPILER-RT-LICENSE.txt)
- Sidecar SHA-256: 1ce8d47c4202945465aae10c6204d25a1db350b78044cdae12f1b9e6f4133464
