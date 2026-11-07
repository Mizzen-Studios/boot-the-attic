# Release readiness: evidence and remaining decisions

Originally reviewed 2026-11-07 against private source `413c434`; updated for the
notice-repaired VICE source integrated on `0b87f3e` and the recovered pinned
cc65 toolchain integration. **Not cleared for public
release.** This technical checklist supplements [RELEASE-COMPLIANCE.md](RELEASE-COMPLIANCE.md),
not legal advice. It does not authorize publishing, changing repository visibility
or sharing code/assets. The VICE source archive and provenance were updated; its rebuilt runtime bytes
match the previously shipped JS/WASM. Historical evidence retains its original scope.

## What is verified, and what that does not prove

The local licence index exposes all current vendored files, preserved notices,
source archives and byte-identical native build inputs. Integrity tests can verify
those links/hashes and a source package's contents. They cannot decide ownership,
licence compatibility, combined-work classification or real-browser acceptance.
A private repository is not a licence exemption: delivery to another recipient,
including a private preview, can still carry redistribution obligations.

A reproducible binary is useful provenance, **not a universal licence condition**.
Conversely, a matching source archive name or retained reference licence does not
prove the exact objects in a binary are covered. Keep these categories separate:

- **Documented licence conditions:** notices, terms, source delivery, modification
  identification and other conditions stated in the retained component licences.
- **Unresolved applicability or completeness:** actual linked objects, source
  completeness, component terms and distribution design still need verification.
- **Project release gates:** stricter provenance/ownership and browser checks that
  the project elects to resolve before publication. Unknowns are not infringement
  findings, and neither green tests nor this checklist are legal clearance.

## Component review

All paths below are relative to `vintage-workbench-ui/`. Applicable full texts
and per-file terms control over these short summaries.

| Component | Documented conditions and retained evidence | Remaining action |
| --- | --- | --- |
| NASM 2.16.03 / DJGPP | NASM's BSD-2-Clause requires retained copyright/conditions/disclaimer in source and binary documentation. The DOS EXE also contains DJGPP stub/libc material. `src/vendor/nasm/DJGPP-COPYING.DJ` gives conditional no-source exceptions for DJ-supplied runtime objects/libraries with sufficient information to obtain DJGPP; independently copyrighted objects have their own terms. NASM source, unchanged binaries and complete historical DJGPP 2.05 source are retained. The bundled notices match official historical packages byte for byte; their libc build strings differ from NASM. | Establish the historical runtime packages/objects, modification status and actual applicable conditions, or replace through a separately verified build. The embedded 2015 libc string and GCC version do not settle this. See `src/vendor/nasm/DJGPP-RUNTIME-NOTICE.md`. |
| CWSDPMI r7 | `src/vendor/nasm/CWSDPMI-LICENSE-AND-DOC.txt` permits GPL-with-source distribution or its conditional unchanged-binary route. That route requires the binary remain unchanged except permitted parameter tools, notice of users' source/update rights and an indicated source site. The README gives those rights and routes. | Verify source/update route availability and the unchanged-binary conditions for the actual release. The NASM source archive is not CWSDPMI source. No route was revalidated over the network in this audit. |
| FreeDOS kernel 2046 / FreeCOM 0.86 | GPL-2.0-or-later, SUPPL LGPL and per-file conditions are retained. GPLv2 §§1–3 cover notices, changes, terms and an applicable complete corresponding-source distribution route for binaries. Complete upstream archives are present; COMMAND.COM matches its package exactly. The official kernel linker map identifies 49 modules, a 2021 Open Watcom linker and only internal device.lib. | Determine actual kernel toolchain/configuration and linked runtime. FreeCOM embeds Open Watcom runtime; the current reference licence's §2.2(d) includes source-availability conditions, but exact runtime source/revision and compatibility are unresolved. Package identity is not a rebuild. See `src/vendor/freedos/CORRESPONDING-SOURCE-EVIDENCE.md`. |
| cc65 ca65/ld65 / WASI | cc65 zlib-style and the shim's explicit MIT terms are retained. They do not impose a general GPL-style source offer. WASI/LLVM and third-party runtime notices must match the actual included material. The served compilers now use the digest-pinned WASI SDK 31 rebuild, with exact SDK/libc/compiler-rt source pins, complete selected runtime sources/notices, link maps and retained repeat-build evidence. | Preserve the replacement source/notices and rerun native/compiler checks for the exact delivered tree; real-browser acceptance remains open. The official SDK itself was not independently rebuilt. Original downloads remain private recovery evidence and must be excluded from any reviewed public snapshot; their LLVM producer strings do not uniquely identify libc. This is a provenance/notice-completeness gate, not a claim that byte-identical rebuilds are legally mandatory. See `src/vendor/cc65/REBUILD-PROVENANCE.md` and the historical `WASI-PROVENANCE-REVIEW.md`. |
| VICE x64sc / libretro | GPL-2.0-or-later core and bridge, sanitized source, exact linked-runtime source/notices and build inputs are present. Preserve GPL notices and provide a compliant source route under §3; modified files need prominent change notices/date under §2(a). **Changed-file notice repair:** prominent notices were added to `include/config.h` and `Makefile.common` on 2026-11-07. Two clean official-SDK builds reproduce the shipped JS/WASM; current source/build hashes and excluded-array audit are synchronized. | Original edit dates for the two pre-existing behavior changes remain unknown; the new notices explicitly date their addition, without inventing historical dates. The other three modified upstream files retain their existing notices. Review the sufficiency of this evidence and combined-distribution obligations for the intended release. These engineering checks are not legal clearance; ROM removal is not blanket clearance. |
| Assets and examples | Procedural room code, original examples and generated concept prompts are inventoried in [ASSET-PROVENANCE.md](ASSET-PROVENANCE.md). Vendor font/firmware/image notices remain separate; upstream VICE archives also retain documentation fonts and test assets under their own terms. | Confirm original-work licensing authority and review generated concepts, hardware/brand references, Kiro-inspired spirits, screenshots/receipts and test artifacts for the intended audience. No general Kiro mascot licence was found in the recorded review. A source MIT licence is not a trademark grant or a licence to all depicted content. |

VICE's notice repair is recorded in `src/vendor/vice/source/SOURCE-NOTICE-REPAIR.json`
and [the build/test report](vintage-workbench-ui/artifacts/vice-source-notices/README.md).
All 4,116 source entries remain, with only two prepended notice blocks changed.
The original edit dates are not established by the retained records. The new
SDK/build and exclusion evidence addresses the engineering package gap, not a
legal conclusion or public-release authorization.

## Other retained gates

The component index at `src/licences/third-party.json` covers 17 components, not
just those above. SeaBIOS/Open ROMs LGPL source and replacement/relinking
requirements need release-specific review. Atari800 is GPL with separately
licensed Altirra replacements; independent firmware-assembly correspondence
remains open. RGBDS/binjgb linked-runtime provenance, Three.js acquisition
provenance, source-archive assets and complete combined-work treatment retain the
limits recorded in the existing component notices. GCDROM has clearly marked
GPL source changes; SHSUCDX retains its distinct zlib-style terms.

## A release candidate must answer these questions

1. What exact tree and files are being delivered, to whom and by what route?
   Keep private history intact. Any later authorized public snapshot must be
   separately audited without `.git`; do not make the backup repository public.
2. Are NASM/DJGPP, CWSDPMI, FreeDOS/Open Watcom and cc65 runtime questions resolved
   with evidence or a verified replacement build? Has the VICE notice/date evidence
   been reviewed for this release, and are source/build records synchronized?
3. Do recipients actually receive applicable notices, modified source and a
   compliant source-delivery route for the actual binaries? Keep `licences.html`,
   complete `src/vendor/`, `src/licences/` and necessary application/native source
   together. An upstream homepage link alone is not corresponding-source delivery.
4. Are proprietary/user firmware, imported media, credentials and private
   snapshots excluded? States may contain private RAM/media even when dedicated
   firmware regions are omitted. Review receipts/logs/screenshots separately.
5. Has the rights holder reviewed the original-work MIT scope, assets, trademarks
   and combined distribution, and has actual browser/mobile acceptance passed?

No public-release approval, legal clearance or successful browser test is inferred
from completing the mechanical checks below.

## Mechanical recheck

From repository root, in a fresh checkout before tests regenerate artifacts:

```sh
python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py
python3 vintage-workbench-ui/scripts/build-licence-index.py --check
python3 vintage-workbench-ui/tests/test_licence_package.py
python3 vintage-workbench-ui/tests/test_c64_vice_package.py
python3 vintage-workbench-ui/tests/test_release_documentation.py
```

Focused review evidence is in `vintage-workbench-ui/artifacts/release-readiness/`.
The 825-test run remains the earlier recorded combined runtime validation, not a
new aggregate performed by this documentation audit.
