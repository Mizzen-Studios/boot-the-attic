# Private toolchain provenance follow-up

Base checkpoint: `172575ae516730eacbdbe0dfad971b57ca72c914`.
Prepared 2026-11-06. No deployment, publication, external contact or paid service.
This is technical evidence, not legal advice or blanket release clearance.

## Current main integration (2026-11-07)

The missing toolchain work from remote commit
`2feb4d65bbd7a1b716d2dc026b476446bbb853ac` is integrated on the current product
rather than replacing its later runtime, recovery, licence or safety work.
All recovered branch file bytes were checked against their Git blob identities.
The cc65 version/hashes and only their explanatory memory-limit comments change;
the existing 64 MiB cap, integrity verification and Worker/resource controls remain.
All later Atari800, VICE notice repairs, CD-ROM and MinZX records are retained.

The acceptance counts and validation receipts below describe the historical
2026-11-06 branch, not the integrated main tree. Existing current-product timing
receipts are not overwritten. Run the current offline gate for the exact merged
commit; it discovers the added cc65 provenance suite automatically. This merge
makes no fresh SDK-rebuild, browser, legal-clearance or public-release claim.

## DOS runtime adaptation (2026-11-09)

The local [PS/2 snapshot compatibility hook](vintage-workbench-ui/DOS-PS2-SNAPSHOT.md)
preserves pending input queues alongside the saved interrupt state. Pinned v86
JavaScript/WASM bytes and hashes are unchanged. The note distinguishes a proven
controller-state defect from the unproven cause of an earlier duplicate-key
failure and from startup deadlines. It makes no new toolchain rebuild or release
claim and preserves all historical receipts below.

## Historical outcome

- **cc65 current runtime provenance resolved through replacement:** unchanged
  pinned cc65 source was built with the official WASI SDK 31.0 archive, verified
  against its published SHA-256. SDK metadata identifies exact LLVM/compiler-rt
  and wasi-libc revisions. Three clean-directory builds produce identical
  ca65/ld65 bytes, including a sanitized-environment run. Maps, link traces,
  tool hashes, selected runtime-object hashes, full libc source, its WASI
  submodule, complete compiler-rt subtree and their notices are retained.
- **Originals preserved:** old ca65/ld65 files and original manifest are under
  `vintage-workbench-ui/artifacts/toolchain-provenance/cc65-original/`, outside
  served assets. All prior source archives remain. No other runtime binary or
  shim changed. Exclude this private recovery folder from any later reviewed
  public snapshot; the old libc identity remains unresolved.
- **NASM evidence improved:** full official DJGPP 2.05 library source and all
  historical notices are verified. Those packages' libc build strings do not
  match NASM's embedded string. Exact historical runtime/libgcc correspondence
  and exception conditions remain open, with no replacement or legal claim.
- **FreeDOS kernel evidence improved:** the official package holding the exact
  kernel bytes includes a linker map. It identifies Open Watcom Linker 2.0 beta
  Oct 25 2021, 49 modules, and only internal device.lib in Libraries Used.
  FreeCOM/kernel sources are compared with exact release-tag commits. The
  compiler/runtime pin and working configuration are not fully established.
- **FreeCOM remains blocked:** its source recipe uses a rolling Watcom URL.
  An exact official dated candidate for a future rebuild is documented but was
  not installed or used. A new Watcom build alone would not settle the
  FreeCOM GPL/runtime compatibility and source-delivery review.

## Historical replacement acceptance

Before changing production assets, a staging copy passed 36 focused genuine
compiler tests, then the complete current **216/216 Node tests** across 47
files with no failures or skips. These include supported machine-core execution,
real assembler/linker output, input/output changes, diagnostics, integrity,
resource bounds and Worker termination. The first incomplete staging layout
had one missing-sibling-file failure and one unset-ROM skip; after supplying
those baseline fixtures, the full 216-test run passed. This was a fixture issue,
not a compiler change or waived failure. Both logs are retained.

The final tree passed 216/216 Node tests, 131/131 bridge tests, 5/5 cc65
provenance tests, 9/9 licence tests with 357 local links, three route tests,
59 DOS hashes and the deterministic CSP-patch check. Evidence is under `vintage-workbench-ui/artifacts/toolchain-provenance/validation/`.
Browser launch was previously denied by the environment; no retry or bypass was
attempted. Node Worker/Canvas bridges are not browser, WebGL or mobile evidence.
Physical hardware, live Kiro and broader release/legal gates remain unverified.

The official SDK/libc were not independently rebuilt. Pinned provider artifacts,
source pins, selected-object hashes and repeated application-tool builds establish
this replacement's technical inputs; they do not certify every SDK dependency or
any release-wide licence conclusion.

## Review and reproduction

- `vintage-workbench-ui/src/vendor/cc65/REBUILD-PROVENANCE.md` has SDK download,
  digest, source routes, build script and limitations.
- `vintage-workbench-ui/tests/test_cc65_provenance.py` verifies the current
  compiler hashes, source retention, exact notices, maps and private originals.
- NASM's `DJGPP-HISTORICAL-PACKAGE-EVIDENCE.json` and FreeDOS's
  `TOOLCHAIN-PROVENANCE-REVIEW.md` preserve exact research sources and limits.
- `RELEASE-COMPLIANCE.md` keeps the updated release gates. The original-work
  MIT scope is unchanged. Do not publish the private Git ancestry.

## Detached clean-checkout confirmation

Commit `25f9f97fbbba98072870f6576f5460815b1e0e31` was checked in a detached
clean worktree. All 2,338 tracked manifest entries verified, then 216/216 Node,
5/5 provenance and 9/9 licence tests passed, including 357 local links.
Output is retained in `validation/clean/`. Subsequent changes only add this
confirmation, logs and a source-patch clarification; no executable code changed.
