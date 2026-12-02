# Kiro contribution and acceptance provenance

Reconciled 7 November 2026. Historical evidence is preserved, not regenerated.
The reviewed-generation implementation and root `.kiro` specifications were
written by the assistant; their presence does not prove Kiro used them.

## Historical completed Kiro contributions

- Policy and policy tests: `kiroween-acp-bridge/evidence/development-receipt.json`,
  `kiro-authored-response.json`, `kiro-authored-response.txt`. One text-only request,
  3987.45 → 3986.12 reported free credits (observed 1.33 delta), no tool
  approvals; usage may have reported late. Later assistant hardening:
  `evidence/assistant-hardening.json`.
- Earlier UI: `vintage-workbench-ui/artifacts/kiro-ui-authorship/receipt.json`
  and preserved responses.
- Project documents/state: `vintage-workbench-ui/artifacts/kiro-disk-authorship/`;
  its receipt and `recovery.json` separate generated source from later edits.
- Game Boy homebrew: `vintage-workbench-ui/artifacts/kiro-gameboy-authorship/receipt.json`
  and response. One request, `end_turn`, original source hash, 3983.48 → 3983.47
  reported free credits, no tool events. Historical authorship, not a fresh
  own-user sign-in or workbench inference test.
- The later NES request produced no response and was not retried
  (`vintage-workbench-ui/artifacts/kiro-nes-authorship/`). Lantern Patrol and
  Firefly Field remain assistant-authored.

Original hashes and receipts identify original output, not later edited
versions. No complete-project Kiro-authorship claim is made.

## Separate tests and their limits

1. The stricter historical offline ACP bridge failed actual CLI initialization;
   `verification.json` reports zero model calls for that probe only, not the
   authorized successful developer run above.
2. The optional private own-account service is newer single-user scaffolding.
   Login, live protocol/config compatibility and end-to-end chat remain
   unverified; fake-agent tests are not model evidence.
3. The 6 November reviewed source workflow uses fake Kiro response fixtures and
   real browser-toolchain WASM under Node; no Kiro request, no cost. The
   network-denied authentication route stays blocked, not retried.
4. Browser/mobile visual acceptance, hosted multi-user access and public
   deployment are not established by these offline records.

Root `.kiro/steering/` and `.kiro/specs/reviewed-retro-generation/` document
constraints and open work. No hook execution, spec-generation log or new model
receipt is claimed.

The Atari800 integration, including reviewed-proposal guidance, ATR
disk/persistence work, CIO/SIO boot probes and recovery tests, is
assistant-authored. Its offline proposal fixture runs the production Atari800 WASM
wrapper; these deterministic tests are not a Kiro response, account request or
live acceptance.

## Learning workbench

The current 47-lesson Learning catalog (Game Boy 6, DOS PC 9, NES 6, Commodore 64 6, Atari 800 6, Atari 2600 7, ZX Spectrum 7) builds on the
historical 42-lesson catalog (six challenges for each of seven machines), which
expanded the historical eight-lesson catalog. That 42-lesson catalog, event model,
native panel, progress schema and tests are assistant-authored. The original eight
lesson IDs remain valid. Game Boy lessons reuse the Ghost Garden source with the
genuine historical Kiro provenance above. No new Kiro authentication or model
request ran for this work; answer checks, prompts and fixtures are not Kiro
outputs. The optional question handoff uses the private Learn scaffold and needs
an authenticated account, preview and explicit Send. No live learning feedback or
competition judgment is claimed. See `vintage-workbench-ui/LEARNING-WORKBENCH.md`.

The five later lessons (DOS move, text colour and wall; Atari 2600 limit; Spectrum
wall) and the three portable goals (Move a character, Change a colour, Stop at a
wall, each mapped to one lesson on all seven machines) are not part of that
historical 42-lesson record. Kiro CLI authored the portable-goal wiring plus the
five new lessons and their scoped tests, in scoped Kiro CLI sessions on 2 December
2026. Local test execution and review are separate from that authorship. No
archived receipt for those sessions is published in this repository, and no
historical receipt above covers them. No live in-product Kiro feedback or hook use
is claimed. The catalog source's "assistant-authored" label for its additional
lessons is not updated by this record. Provenance of their bundled sample sources
is not asserted here. Choosing a goal needs no account.

## 8 November 2026 bounded auditor run

One owner-authorized, text-only Kiro CLI V3 request on the Box produced two
complete auditor/test file objects before its summary stream timed out. No
end-turn completion or zero-credit-consumption claim is made. Current auditor
source includes disclosed assistant repairs; original output is unchanged. See
[the run and review record](KIRO-AUDITOR-RUN.md) for hashes, accounting, tests and
the pending aggregate publication gate.

## 9 November 2026 Foundry import lifecycle fix

One authorized text-only Kiro CLI V3 request completed with `end_turn` and
proposed the two accepted production changes that cancel stale world imports
across panel closure. Review corrected source/test paths and replaced its faulty
proposed test with an independent six-case regression. The original response and
both startup receipts are retained. See
[the contribution and validation record](KIRO-FOUNDRY-IMPORT-RUN.md).

Deterministic suites passed 80 tests in an isolated copy: a separate local
candidate on 7e70e48, not an aggregate gate pass, browser acceptance,
publication or deployment. No historical receipt, attribution or failed
release-gate record is replaced.

## 13 November 2026

[Sprite review](KIRO-SPRITE-IMPORT-RUN.md) and
[Ghost disclosure](GHOST-GARDEN-MODIFICATION-REVIEW.md) retain originals and identify
assistant edits. The SNEK guide is assistant-authored; no live tutoring claim.
