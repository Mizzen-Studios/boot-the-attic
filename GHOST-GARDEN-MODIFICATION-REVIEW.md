# Ghost Garden modification disclosure, 13 November 2026

This is a retrospective assistant review of the Ghost Garden source in commit
`f6c0704e72a44a5f4f239a60b73c69b1a24f6064`. It is not a new Kiro request, model
receipt, build result or whole-project authorship claim.

The preserved Kiro response and the current source differ in three ways:

1. Twelve `EQU` definitions gained `DEF` for the supported RGBDS syntax.
2. `WaitVBlank` now returns with the LCD disabled, leaves an existing VBlank,
   then waits for the next one. This avoids a disabled-LCD wait and repeated
   updates within one VBlank.
3. The trailing un-commented response summary was removed from compilable
   assembly. It remains in the preserved original response.

These are assistant corrections to Kiro's original foundation. No other byte
differences were observed in the comparison. Original response and receipt bytes
are unchanged. The source file itself is unchanged by this disclosure.

The separately dated [machine-readable disclosure](tools/provenance/ghost-garden-modifications-20261113.json)
pins the original and current SHA-256 values and identifies the reviewed commit.
The bounded auditor now accepts this record only when its exact fixed paths,
schema and both hashes agree with the retained receipt and actual source bytes.
Absent disclosure still reports `modified_unverified`; malformed evidence fails;
later source changes do not inherit approval. Historical failing audit records
remain valid for their original scope and have not been replaced.

Run `python3 tools/audit_kiro_provenance.py --json`. A resulting
`modified_disclosed` status checks consistency of this disclosure. It does not
independently attest model authorship, historical change timing, free-credit
usage, runtime correctness, competition eligibility or a complete release.

The auditor still does not cover every Kiro contribution or the whole project.
In particular, the blocked historical NES request remains
`no_authorship_evidence`; Lantern Patrol is not newly attributed to Kiro.
