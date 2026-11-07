# Private release-compliance preparation

Baseline: private integration `84259a6fec4ad482ea8f04ca63e8ef8f748fce62`.
Prepared 2026-11-06. **Not cleared for public release.** No deployment, public
repository, submission, paid service, live account call or video was performed.

## Current release review

The 2026-11-07 [release-readiness checklist](RELEASE-READINESS.md) reconciles this
historical report with the current source tree. It preserves all six gates below,
distinguishes licence obligations from project provenance policy, and records the
VICE changed-file notice repair and verified rebuild. Original edit dates and
release-specific notice sufficiency remain review questions. The exact current
package is identified by Git HEAD and MANIFEST.json; this report’s early test
counts are historical.

## Follow-up toolchain evidence

`TOOLCHAIN-PROVENANCE.md` supersedes the runtime findings below for the current
private tree. Current cc65 tools use a reproducibly built, hash-pinned WASI SDK
31/runtime; complete selected runtime sources and notices are retained. NASM
historical notices and the official kernel map are now verified, but their
remaining historical correspondence/compatibility gates are not cleared.
Original binaries remain in private recovery storage, outside served assets.

## Initial preparation improvements completed

- Root MIT licence with explicit original-work scope, third-party exclusions,
  provisional owner-review gate and asset-origin record.
- Browser-accessible `src/licences.html`, linked from the workroom without
  navigating away from unsaved source. The room-rail link is explicitly visible,
  with a second link in focused-editor Build details. It exposes all vendored files, local
  source archives, component notices, provenance and known limitations. Copies
  of root licensing documents are kept identical by a deterministic generator.
  All nine native C64/Atari source/build/configuration inputs have byte-identical
  served copies, so these original integration inputs are not hidden outside src.
- v86 archive repack omits only six unused BIOS binaries. All 635 other archive
  entries, including all source, scripts, configurations and notices, retain
  contents/modes/link targets. Detailed before/after hashes and a reproducible
  script are supplied. Actual runtime binaries are unchanged.
- DJGPP runtime attribution and official reference notices now accompany NASM;
  exact historical correspondence is explicitly not claimed.
- FreeCOM's verified Open Watcom runtime evidence, current official reference
  notice and build/link evidence are recorded. Full original source archives,
  all their unused package members and runtime binaries remain intact.
- cc65 runtime investigation demonstrates why its LLVM producer revision does
  not uniquely identify the linked WASI libc. No speculative source pin is used.

## Unresolved gates

1. **NASM / DJGPP:** exact historical runtime/libgcc package, linked objects and
   applicable exception conditions remain unresolved. Historical official 2.05
   source/notices are now retained and verified, but libc build strings differ.
   See `src/vendor/nasm/DJGPP-RUNTIME-NOTICE.md`. Preserve CWSDPMI source/update
   rights and verify its source route and unchanged-binary conditions at release.
2. **FreeDOS / FreeCOM:** exact historical FreeCOM compiler/runtime, matched
   source and distribution compatibility remain unresolved. The official kernel
   package now provides its actual linker map, identifying a 2021 Open Watcom
   linker and only internal device.lib. Full kernel compiler package/configuration
   and reproduction remain unverified. See the FreeDOS toolchain review.
3. **cc65 WASI runtime:** the current tools are now built with digest-pinned SDK
   31, exact SDK/runtime source pins, source/notices, maps and selected-object
   hashes. Duplicate clean builds match and genuine Node compiler/emulator
   regressions pass. Actual browser acceptance remains blocked; the SDK itself
   was not independently rebuilt. Original downloads remain privately preserved
   and must be excluded from any future public snapshot because their historical
   libc identity remains unknown. See `src/vendor/cc65/REBUILD-PROVENANCE.md`.
4. **Remaining dependency scope:** retain all source-level/asset notices in
   archives. Open ROMs contains unused variants, Retrofan PXLfont and a test disk;
   its general-purpose assembler submodules are not in the source archive.
   Record exact build-tool/submodule pins if preparing a reproducible firmware
   build. RGBDS/binjgb runtime provenance and Three.js acquisition provenance
   have the documented verification limits; this pass does not certify them.
5. **Ownership and distribution review:** confirm original-work MIT scope and
   externally published visual/example rights. Review the actual combined
   distribution, copyleft source delivery and replacement instructions, and
   licence compatibility. This is technical evidence, not a legal opinion.
6. **Private history:** preserve the private backup, but do not publish its
   ancestry. Historical commits contain removed AGPL/GPL implementations and
   opaque upstream firmware archives. If publication is later authorized,
   prepare and audit a current-tree snapshot without `.git`; do not change the
   private repository visibility or assume this repack rewrites past commits.

Exact byte reproduction is evidence, not a universal licence requirement. Missing
verification is not itself a finding of infringement. These gates are deliberately
not presented as solved by adding an MIT file or a link to upstream.

## Reproduction and validation

Run from repository root, before tests regenerate historical timing artifacts:

```sh
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
python3 vintage-workbench-ui/scripts/build-licence-index.py --check
python3 vintage-workbench-ui/tests/test_licence_package.py
GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/creation-kiro-integration/node-files.txt)
python3 -m unittest discover -s kiroween-acp-bridge/tests -v
(cd vintage-workbench-ui && PYTHONPATH=. python3 tests/test_room_routes.py && python3 tests/test_browser_dos_static.py && python3 tests/test_v86_csp_patch.py)
```

This private pass passed **214/214 Node tests** across 45 files, **131 Python**
bridge/policy tests, **9 licence-package tests**, **326** unique local link fetches,
three product-route tests, 56 DOS dependency hashes and deterministic CSP checks.
All 240 checked existing runtime/source files remain byte-identical to baseline.
Fresh output and exact counts are in `vintage-workbench-ui/artifacts/release-compliance/`.
The licence package test verifies complete archive retention records, all local
index URLs over loopback HTTP, file hashes, source archive structure, package
binary identity, MIT scope, complete component coverage and no index scripts.
Existing seven-target real compiler/emulator and panel regressions are retained.
Real browser/phone visuals, screen-reader behavior, physical hardware, live Kiro
acceptance and release legal clearance remain unverified.

## Clean-checkout confirmation

A detached checkout of `69d0303ced464ad8e0b4cfd3b444f4b6f7c6f7eb`, including
the explicit visibility fix, verified all 2,195 tracked manifest entries, then
passed 214/214 Node tests and 9/9 licence tests with all 326 HTTP links. The
unchanged bridge also passed 131/131 tests in the earlier clean preparation
checkout. Final commits only add these evidence records and documentation.

## Current private scene integration

`COMPLIANCE-SCENE-INTEGRATION.md` records the merge of this preparation
(`ce8c7e8`) with scene checkpoint `24c6cb3`. All 309 vendored files remain
byte-identical to the compliance input, including all source archives and notices.
The licence index remains linked from the room and focused editor. New original
procedural geometry, touch/camera controls and their tests do not resolve any of
the six release gates above. Original-work MIT scope and exclusions are unchanged.
Earlier counts in this report describe the compliance-only checkpoint; the new
integration report and artifacts identify the current offline regression.

## Atari800 mature-core integration

The current Atari 800 production runtime adds GPL-2.0-or-later Atari800 7.2.1
and an explicitly GPL-labelled native bridge, plus permissively licensed Altirra
replacement OS/BASIC. Exact release source, firmware assembly/font inputs,
notices and pinned build scripts accompany WASM. The same-origin licence index
now serves these additional build inputs; the earlier nine-file count is historical.
Upstream ROM downloads and host networking are disabled by build/config guards.
The independently built firmware-assembly correspondence and combined-work release
review remain open. This addition is not a public-release clearance and does not
resolve earlier runtime/source gates. See BROWSER-ATARI800.md and the vendor README.

## DOS CD-ROM reconstruction evidence (2026-11-07)

GCDROM and SHSUCDX now have pinned official/author source archives, retained
licenses, corresponding build sources and reproducible NASM 2.16.03 builds.
GCDROM's original stock baseline is preserved alongside a clearly marked
GPL-2.0-or-later legacy-port fallback adaptation and its patch. SHSUCDX retains
its separate zlib-style license. The static index exposes the complete source
and archive files plus byte-identical `native/dos-cdrom` build instructions,
scripts and focused guest transcripts. These additions do not resolve unrelated
FreeDOS, toolchain/runtime or combined-distribution gates above.

A focused genuine FreeDOS production-Worker probe failed with stock GCDROM,
then passed with the marked legacy-port adaptation against unchanged vendored
v86: ATAPI detection, PIO operation, SHSUCDX D: assignment and actual ISO-file
bytes. Both runs terminated their sole Worker. This evidence does not establish
browser coverage or read-only enforcement. The separate original application
CD-ROM write-protection guard is not a vendored-v86 alteration or the GPL
driver adaptation. Full integration acceptance is recorded separately.

Focused checks, from `vintage-workbench-ui`:

```sh
python3 native/dos-cdrom/test_manifest.py
python3 scripts/build-licence-index.py --check
python3 tests/test_licence_package.py
```
