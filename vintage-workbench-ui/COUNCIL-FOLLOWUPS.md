# Council follow-ups: source reveal and VICE notices

Private integration on `0b87f3e1ca1468e04df59b74fbb4bf379ab7135a`.
Input milestones: source reveal `48e2cc69684d8283303c240c2fc4194cd998d697`;
VICE source notices `174c2a0099be636bb67a62216527d07170c3e4c1`, verified SDK
rebuild `a3cefa3b265365e9852d621ccaced5d97a51f181`, and full input regression
`97c51e01b9fe79970726f37bc589a3ab5f021073`.

## Combined behavior and provenance

- **Find the consuming instruction** now selects and scrolls the native source
  textarea to the exact instruction, preserving focus and source/build state.
  Metrics account for editor height, line height and padding. See
  [source-reveal details and regressions](TRACE-SOURCE-REVEAL.md).
- Prominent notices dated 2026-11-07 were added to VICE `Makefile.common` and
  `include/config.h`. The dates describe these notice additions, not unknown
  original edit dates. The other 4,114 source files remain byte-identical.
- Two clean extractions/builds using official Emscripten 4.0.10 produced matching
  core static archives, JS and WASM, also matching the shipped runtime bytes.
  [VICE evidence](artifacts/vice-source-notices/README.md) retains build logs,
  SDK/source/array records and native writable-D64 checks. The upstream compiler
  logs have warnings; this is not a warning-free build or general upstream cleanup.
- Shared manifest conflicts were regenerated from the integrated tree. Product
  source merged without textual conflicts; current documents and served licence
  indexes reflect both follow-ups. No new Kiro-authored contribution is claimed.

## Combined verification

A fresh no-hardlinks checkout of `351881cd1ed2918384663db1dcf55c7e7626e997`
passed **854/854 configured Node tests across 106 offline entrypoints**, with zero
failures, skips or cancellations. The aggregate took 530.90 seconds on Node
v24.22.1 with `--wasm-num-compilation-tasks=0 --no-wasm-tier-up` and concurrency 1.
All **72 configured commands** passed on their first run, including the **168
Python ACP bridge tests**, 7 release-documentation checks, firmware/package/licence,
routes, repeated Room checks, syntax and both manifest checks.

Exact commands, exclusions, output and regenerated artifacts are retained in
`artifacts/council-followups/full/`. Generated evidence was preserved before
restoring historical tracked artifacts. The six generated untracked ATR files
were also byte-verified against their preserved copies before local cleanup;
the validation checkout then ended clean. Five browser scripts and three retired
server/DOSBox suites are explicitly excluded, not silently counted as passes.

The independent review found no must-fix correctness, security, lifecycle or
provenance issue. Its separate focused run passed 21/21 tests and VICE package
checks passed 7/7, without retries. Direct comparisons confirm both retained
build outputs match the integrated runtime/provenance, both static archives match,
and all 4,116 source files match both retained build extractions. The comparison
script and machine-readable report accompany `independent-review.txt`. This was
verification of the two existing builds, not an unclaimed third compilation.

A fresh package checkout at `70cb52879e4bac3212ac6950c00d1a54cf828693`
then passed all **73 package recheck commands**, including 112/112 focused Node
tests, the 168 bridge tests, companion checks, both manifests and integrity of all
five raw-log archives. It ended clean. Product source, native build inputs and
tests were byte-unchanged from the full-run checkpoint; the only served-content
difference was the corrected RELEASE-COMPLIANCE documentation copy. The reviewer
also checked the final documentation/evidence consistency with no blocker. This
closeout adds only those records, documentation and the updated manifest.

The source-reveal input's first fresh focused run passed 111/112 because the
unchanged Room C64 native-import test observed its asynchronous validator before
completion. Its identical rerun passed 112/112 and three Room repeats passed.
Both results remain in `artifacts/trace-source-reveal/`. No source, assertion,
timer or timeout was changed to turn that failure into a pass. A passing rerun
does not establish default-host stability.

## Acceptance boundaries

The configured Node tests use explicit WASM stability flags and serial test
execution. Browser/device, native keyboard/accessibility, WebGL/mobile and live
Kiro acceptance remain separate. The new browser regression is syntax-checked
but excluded from the offline aggregate; its earlier Chromium launch failed
before page load. No rendered-browser pass is claimed here.

The original VICE archive and proprietary firmware are not included. Dated
notices, matching builds and byte-exclusion scans are engineering evidence,
not legal clearance; original edit dates and all other release gates remain.
See [release readiness](../RELEASE-READINESS.md). No deployment, remote push,
external publication or live Kiro request was made by this integration task.
