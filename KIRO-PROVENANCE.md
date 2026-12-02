# Kiro contribution and acceptance provenance

Reconciled 7 November 2026. Historical evidence is preserved, not regenerated.
The new reviewed-generation implementation and root `.kiro` specifications were
written by the assistant. Their presence does not prove Kiro used them.

## Historical completed Kiro contributions

- Policy and policy tests: `kiroween-acp-bridge/evidence/development-receipt.json`,
  `kiro-authored-response.json` and `kiro-authored-response.txt`. The receipt records
  one text-only model request, 3987.45 → 3986.12 reported free credits, an observed
  1.33-credit delta and no tool approvals. Usage may have reported late. Subsequent
  assistant hardening is disclosed in `evidence/assistant-hardening.json`.
- Earlier UI: `vintage-workbench-ui/artifacts/kiro-ui-authorship/receipt.json` and
  its preserved response files. The receipt records the actual request and output.
- Project documents/state: `vintage-workbench-ui/artifacts/kiro-disk-authorship/`.
  Consult its receipt and `recovery.json` for generated source versus later edits.
- Game Boy homebrew: `vintage-workbench-ui/artifacts/kiro-gameboy-authorship/receipt.json`
  and preserved response. It records one request, `end_turn`, original source hash,
  3983.48 → 3983.47 reported free credits and no tool events. This is historical
  authorship, not a fresh own-user sign-in or new workbench inference test.
- The later NES request did not produce a response and was not retried. Its
  attempt material is under `vintage-workbench-ui/artifacts/kiro-nes-authorship/`.
  Lantern Patrol and Firefly Field remain assistant-authored.

Original hashes and receipts identify original output, not every later edited
version of the file. No complete-project Kiro-authorship claim is made.

## Separate tests and their limits

1. The stricter historical offline ACP bridge failed actual CLI initialization.
   Its `verification.json` reports zero model calls for that probe only. This does
   not erase the separately authorized successful developer run above.
2. The optional private own-account service is newer single-user scaffolding.
   Genuine user login, live protocol/config compatibility and end-to-end chat
   acceptance remain unverified. Its fake-agent tests are not model evidence.
3. The 6 November reviewed source workflow uses fake Kiro response fixtures and
   real browser-toolchain WASM under Node. No real Kiro request was made for it.
   The earlier network-denied authentication route remains blocked and was not
   retried. No cost was incurred by these offline checks.
4. Real browser/mobile visual acceptance, hosted multi-user access and public
   deployment are not established by any of these offline test records.

Root `.kiro/steering/` and `.kiro/specs/reviewed-retro-generation/` now document
actual constraints and implemented/open work. There is no claimed hook execution,
Kiro spec-generation log or new model receipt for those files.

The Atari800 mature-core integration updates reviewed-proposal guidance to the
actual replacement-firmware machine, while preserving the strict ca65 compiler
layout independently of segmented native XEX import. The offline proposal fixture
now executes the production Atari800 WASM wrapper. These are assistant-authored
changes and deterministic fixture tests, not a Kiro response or live account run.

The following ATR disk/persistence work, its original CIO/SIO boot probes and
recovery tests are assistant-authored. Reviewed proposal guidance distinguishes
the disk-native route from ca65 XEX source builds and source-project saves. No
new Kiro account request, generated response or live acceptance is claimed.


## Learning workbench

The current 47-lesson Learning catalog (Game Boy 6, DOS PC 9, NES 6, Commodore 64 6,
Atari 800 6, Atari 2600 7, ZX Spectrum 7) is recorded here in two parts. The
historical 42-lesson catalog (six challenges for each of seven machines), its expansion from the historical eight-lesson catalog, event model, native panel,
progress schema and associated tests are assistant-authored. The original eight
lesson IDs remain valid; older receipts and reports retain their original scope.
The Game Boy lessons reuse the existing Ghost Garden source whose genuine historical Kiro provenance is recorded above.
No new Kiro authentication or model request ran for this implementation, and
local answer checks, generated prompts and test fixtures are not Kiro outputs.
The optional question handoff uses the existing private Learn scaffold and still
requires an authenticated, available account, preview and explicit Send once.
No live learning feedback or competition judgment is claimed. See
`vintage-workbench-ui/LEARNING-WORKBENCH.md` for exact evidence boundaries.

The five later lessons (DOS move, text colour and wall; Atari 2600 limit; Spectrum
wall) and the three portable goals (Move a character, Change a colour, Stop at a
wall, each mapped to one lesson on all seven machines) are not part of that
historical 42-lesson record. Kiro CLI authored the portable-goal wiring plus the
five new lessons and their scoped tests, in scoped Kiro CLI sessions on 2 December
2026. Local test execution and review are separate from that authorship. No
archived receipt for those sessions is published in this repository, and no
historical receipt above covers them. No live in-product Kiro feedback or hook use
is claimed. The catalog source's own "assistant-authored" label for its additional
lessons is not updated by this record. Provenance of their bundled sample sources
is not asserted here and must be recorded separately. Choosing a goal needs no
account or sign-in.


## 8 November 2026 bounded auditor run

One owner-authorized, text-only Kiro CLI V3 request on the Box produced two
complete auditor/test file objects before its summary stream timed out. No
end-turn completion or zero-credit-consumption claim is made. Current auditor
source includes separately disclosed assistant security/correctness repairs;
original output remains unchanged. See [the run and review record](KIRO-AUDITOR-RUN.md)
for exact hashes, accounting observations, tests and the pending aggregate
publication gate. This does not change any historical receipt or broaden old
whole-project authorship claims.



## 9 November 2026 Foundry import lifecycle fix

One authorized text-only Kiro CLI V3 request completed with `end_turn` and
proposed the two accepted production changes that cancel stale world imports
across panel closure. Source/test paths were corrected during review, and its
faulty proposed test was replaced with an independently written six-case
regression. The original response and both startup receipts are retained.
See [the contribution and validation record](KIRO-FOUNDRY-IMPORT-RUN.md).

The focused and related deterministic suites passed 80 tests in an isolated
copy. This is a separate local candidate on 7e70e48, not a complete aggregate
gate pass, browser acceptance, GitHub publication or deployment. No historical
receipt, authorship attribution or failed release-gate record is replaced.

## 13 November 2026

[Sprite review](KIRO-SPRITE-IMPORT-RUN.md) and
[Ghost disclosure](GHOST-GARDEN-MODIFICATION-REVIEW.md) retain originals and identify
assistant edits. The SNEK guide is assistant-authored; no live tutoring claim.
