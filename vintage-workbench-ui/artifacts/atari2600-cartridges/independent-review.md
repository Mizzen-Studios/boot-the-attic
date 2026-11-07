# Independent settled-source review

No blocking hardware, validation, lifecycle, race, or misleading-claims finding
remains. 37 focused Atari tests pass, the final Room rerun passes all 149 cases,
and git diff --check is clean. The resolved 2K/4K metadata clarification is
implemented. A transient stale `auto` assertion observed during concurrent edits
was corrected and the settled-source Room rerun passes.

Reviewed ranges and behavior: F8/F6/F4 hotspot ranges, immediate new-bank read
values, mirrored addresses, deterministic final-bank startup, nonmutating peeks,
exact-size selection, validation-before-stop, retained import board identity,
selection/read cancellation and source-build independence. Current docs distinguish
these native boards from strict source builds, physical power-on behavior and
browser/device acceptance.

The separate original probes in `independent-probes.mjs` pass all eight CPU
read/write address mirrors, all banks, A12-clear bus gating and actual-core Reset
press/hold/release retaining CPU-selected bank zero instead of restoring startup
bank. Run from the repository root:

```
node --disallow-code-generation-from-strings vintage-workbench-ui/artifacts/atari2600-cartridges/independent-probes.mjs vintage-workbench-ui
```

These are real CPU/bus tests under Node, not browser or physical-hardware proof.
Full aggregate and package/manifest verification are recorded separately.
