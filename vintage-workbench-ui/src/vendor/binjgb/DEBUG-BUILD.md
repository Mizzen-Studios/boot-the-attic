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
- Sidecar SHA-256: 0e12023f025368eac41f395161b4f1de066f031e95004c4e8bec0746e8aaa90b

## ABI v2 same-run private checkpoint

The sidecar now carries ABI v2, which adds a private checkpoint for the current run only. The slot is volatile and opaque. It is not a portable save, not battery RAM, and has no import or export. Restore returns the same run to a paused state. The scope stays the 32 KiB ROM-only debugger above. The regular ROM runtime is unchanged.

The sidecar above was built from the exact recorded binjgb pin with the official WASI SDK 34. As reported, a scratch rebuild of the previous baseline reproduced the original hash (`1ce8d47c4202945465aae10c6204d25a1db350b78044cdae12f1b9e6f4133464`). That original hash is superseded for the ABI v2 sidecar and is kept here only as the reproduction reference.

As reported, two fresh builds matched byte-for-byte at the current sidecar hash above. Eight Game Boy debugger tests and 33 normal Game Boy tests passed without skips. An independent restored-versus-uninterrupted Wasm twin compared the saved partial pixels, a distinct first completed frame, the PC and registers, and the tick and event sequence across two audio-full rollovers. This verifies timing, not host PCM or audible audio. An extra 100 Ghost Garden checkpoint restores matched ticks, PC and native pixels.

This note does not claim host PCM or audible audio, a physical device, a release, a deploy or a video.
