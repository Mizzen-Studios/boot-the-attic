# Pinned cc65 WASI rebuild

Prepared 2026-11-06. Technical build evidence, not blanket release clearance.

## Current toolchain

`ca65.wasm` and `ld65.wasm` are locally rebuilt from the unchanged retained cc65
source commit `d8a486acdef93ea1ba432a6a35b96cf1b797bda5`. Only the assembler and
linker are built; no cc65 target runtime or SDK library is used in user programs.
The build ID stays `Git d8a486acd`. No source patches are applied.

The compiler is the official **WASI SDK 31.0 Linux x86_64** binary archive:

- URL: https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-31/wasi-sdk-31.0-x86_64-linux.tar.gz
- Size: 142,435,737 bytes.
- SHA-256: `e1cdf3f851ba090353c255627b1da997db57e0efc27631c5da55089c8bfb6a5d`.
- This digest matches the release API's published asset digest, retained in
  `sdk-release-asset.json`; the SDK archive itself is not redistributed here.
- SDK source commit: `2e6b578a6986005e29e01c10b94843fdb2a76f0a`.
- LLVM/compiler-rt: `4434dabb69916856b824f68a64b029c67175e532`.
- WASI libc: `2fc32bc81b9f07f8d9525edea59bfbaf760c06d6`.

Unlike the old binaries' producer string, these pins are supported by the actual
SDK archive's `VERSION`, the SDK source-tree gitlinks, its release tag, the
invoked tools and the link records. `build-evidence/build.json` records exact
compiler/archive/linker hashes, flags, sanitized environment, source hash,
output hashes and selected runtime objects. The retained SDK source also preserves `src/llvm-pr-168449.patch`, which
changes two libunwind headers only; no libunwind object is selected by these
links. The SDK runtime was supplied by that official release, not rebuilt from
source in this pass; no claim is made
of independently reproducing the SDK itself.

The two current output hashes are:

- ca65 (552,744 bytes): `818eb4335d7c6984e6850cfd98419bf85d863a0819e714939d7282ff1a0b9f64`.
- ld65 (485,725 bytes): `9b9406c7d42ebff940a3136f4d73a9941443609a52d363291c686911c1bef5c3`.

Both hashes were reproduced in independent clean directories. A further build
with a sanitized environment produced the same hashes. These are replacements,
not byte-identical reconstructions of the old 8bitworkshop downloads.

## Compiler-only source archive

The retained cc65 source archive is a deterministic 250-member tar.gz
(376,680 bytes, SHA-256
`7e1d7f178ac9494b9a827cf3116fe72f66d41687d47ebc706bd6002668e0b1f9`) of the same
pinned commit. It holds the files needed to build ca65 and ld65, including the
licence and build files. It is not the entire upstream distribution, and it
holds no unrelated font or ROM file. Needed inputs are unchanged. Two offline
scratch builds from it under the official WASI SDK 31 emitted ca65 and ld65
WASM byte-identical to the hashes above. `rebuild-wasi.py` checks its size,
digest and member count.

Earlier revisions of this file and of `build-evidence/build.json` recorded builds
from a larger archive of the same commit. Those statements, including the
"independent clean directories" builds above, are historical receipts for that
input and were not rerun against this archive. Their evidence is preserved in
repository history. This is technical evidence only, not a rights clearance.

## Linked runtime and retained source/notices

Separate LLD maps and `--trace` logs are in `build-evidence/`. The selected SDK
inputs are crt1-command.o, libc.a, wasi-emulated-getpid and compiler-rt builtins.
The inventory contains 126 selected inputs for ca65 and 137 for ld65. Selection
by the linker is not a claim that every section of every selected object survives
section garbage collection. Both include five compiler-rt archive members:
ashlti3, muloti4, multi3, udivmodti4 and udivti3.

`runtime-sources/` retains the unchanged pinned wasi-libc and SDK source
archives, the separately pinned WASI source submodule, and a documented
compiler-rt source subset from the full LLVM archive. Read its packaging record.
The libc archive's empty `tools/wasi-headers/WASI` directory is populated, if
regenerating its headers, from the separate WASI archive at commit
`59cbe140561db52fc505555e859de884e0ee7f00`. `wasi-headers-submodule.json` records
the upstream gitlink. SDK source archives omit their gitlink contents; libc and
compiler-rt inputs are retained separately. This is not a full LLVM/SDK build
checkout, and the rebuild script consumes the official prebuilt SDK.

`runtime-notices/` contains unchanged notices from the actual pinned libc tree,
including musl, cloudlibc, musl-fts, header-generator and allocator notices.
Allocator source files are retained whole so their per-file notices are not
abridged. `LLVM-COMPILER-RT-LICENSE.txt` is the exact pinned compiler-rt licence;
its unchanged source subtree retains additional file notices. The older top-level
WASI notice copies remain as historical reference evidence; use the new pinned
runtime-notices/source records for the current rebuild.

## Reproduce without changing production assets

Using Linux x86_64, Python 3.12+ and GNU make, download the official SDK archive
above, verify its hash, then run from the project root:

```sh
python3 vintage-workbench-ui/src/vendor/cc65/rebuild-wasi.py \
  --sdk-archive /path/to/wasi-sdk-31.0-x86_64-linux.tar.gz \
  --output /tmp/new-cc65-build
```

The output directory must not exist. The script verifies both archive hashes,
extracts into that directory, builds each target, records selected SDK objects
and maps, and emits the two WASM files. It does not download or install tools,
change production files, or preserve inherited CFLAGS/MAKEFLAGS/CPATH overrides.
Only `/usr/bin:/bin` host utilities and explicit SDK binaries are used.

## Preservation and acceptance limits

Original WASM downloads and their original manifest remain byte-identical under
`vintage-workbench-ui/artifacts/toolchain-provenance/cc65-original/`, outside
served assets. Preserve them in the private backup, but exclude that recovery
folder from any later reviewed public snapshot: their old runtime identity
remains unknown. Old source archives and shim files are unchanged.

A staged copy passed all focused genuine compiler tests before promotion. The
final integration report records the complete Node Worker/emulator regression.
These execute the actual rebuilt compilers and supported machine cores, not
substitute assemblers. Browser launch had been denied by the environment in
prior testing; no retry was made in this pass. Browser/WebGL/mobile acceptance,
full SDK source reproducibility, distribution compatibility and other component
release gates remain separate and are not claimed solved here.
