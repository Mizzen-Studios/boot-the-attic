# Native Kiro handoff: implementation and evidence

Base: `80a8d32ae09bc195c61dfff3cd981233181113c6`.

## Result

The workbench can now bring an answer from the user's native Kiro session back
into its existing Learn or reviewed-source workflow. The hosted page never calls
Kiro, signs in, checks native billing or receives credentials. This is a manual
round trip, not an automated companion integration.

Prepare → exact text review → explicit copy consent → manual native Kiro use →
paste JSON → review. Build has a second, separate source approval; Learn never
stages source. The existing private-service route and its accounting/origin gates
are unchanged. No paid fallback, storage, file upload or automatic retry was added.

## Genuine Kiro contribution

Two bounded development sessions used actual Kiro CLI 3.1.0 native named subagents:

1. `second-life-handoff-council` delegated once to
   `second-life-handoff-builder`. The child authored `src/kiro-handoff.mjs` from
   supplied exact source and a scoped design. Its module was integrated unchanged:
   SHA-256 `46571beed4ee823ec2bb78c5e5f5e33aafc79b9a3f423d89f8542c810a0c231c`.
2. `second-life-handoff-acceptance-council` delegated once to
   `second-life-handoff-acceptance-replier`. The child answered an actual
   app-generated DOS Build envelope. Its original JSON reply is retained unchanged.

Each parent was configured with only its named subagent selector. Each child was configured with no tools, MCP,
resources or hooks, with all capabilities denied. Returned native-subtask events
confirm completion. Zero permission requests were approved. Both processes were
cleaned up. These are two top-level ACP prompts, not a claim about exact internal
model turns or credit cost. The authenticated Free-plan/billing preflight was
checked privately; no account identifiers, session tokens or balances are included.
Dashboard usage is delayed and is not per-request cost proof. Billing was unchanged.

Kiro wrote text, not files, and did not run tests. The assistant wrote the UI,
integration, documentation and acceptance harness. Independent engineering wrote
its own adversarial tests and review. A full-Room regression caught a silent Undo
busy guard; the assistant restored the existing explanatory wait message while
retaining the guard. The pure Kiro-authored module required no correction.

Original child output, sanitized receipts and configuration capability summaries
are in [artifacts/kiro-native-handoff](artifacts/kiro-native-handoff/).

## Boundaries verified

- One exact-schema envelope; reject duplicate/escaped-duplicate/extra keys, wrong
  mode/ID, invalid types, NUL, depth overflow and input above 120,000 UTF-8 bytes.
- Reuse existing source-proposal and ASCII/source-size validation. Imported text
  is rendered with `textContent` or textarea values. No HTML, URLs or commands run.
- Correlation ID is explicitly not author proof. All imported content is external.
- Source, file, revision, target, mode, context choices and captured evidence checks
  prevent stale imports and applies, including edit-back and clipboard races.
- Approval is consumed; import alone never edits or builds. Apply needs separate
  approval. Undo cannot replace newer work or interrupt an active build.
- Hosted manual actions produce no network calls. Existing private one-shot
  consent, cancellation, cleanup blocking and accounting behavior are retained.

## Tests and real native observation

- Independent core/controller suite: **79/79** (45 core + 34 DOM/controller).
  Five deliberate safety regressions were detected in disposable test copies.
- Adjacent Room-based Kiro tests: **47/47**; existing private-page harness:
  **23** internal assertions; pure proposal contract harness: **39** cases.
- Complete deterministic Room baseline: **157** internal cases.
- New actual-Room manual route tests: **3/3**, including the genuine reply fixture,
  explicit approval, source changes and stale contextual Learn state.
- Actual native pipeline: unchanged Kiro reply → parser → separate approval →
  genuine NASM 2.16.03 in v86/FreeDOS → **28-byte COM** → observed `SECOND LIFE`.
  Both workers exited; 74 unchanged dependency Git identities match the base.

Native source SHA-256:
`0c96d8429a7fbb63f44b5a56577fbd2be4e9301b5e3717414f5e984c66fd44c5`

Native COM SHA-256:
`cea089f446587d8554dbc7b02284d09d4a9ba4dd88500f3462ff1fd4a386d487`

Commands from `vintage-workbench-ui`:

```sh
node --test --test-concurrency=1 tests/test_kiro_handoff.cjs tests/test_kiro_handoff_ui.cjs tests/test_kiro_handoff_room.cjs tests/test_kiro_request_flow.cjs tests/test_kiro_local_mode.cjs tests/test_grounded_kiro_ui.cjs tests/test_kiro_account_panel.cjs tests/test_kiro_readiness_ui.cjs tests/test_private_kiro_ui.cjs
node tests/test_kiro_proposals.cjs
node tests/test_room_ui.cjs
node tests/test_kiro_handoff_native.mjs
```

The native test needs the repository's vendored DOS assets and uses Node Worker/file
shims. Other tests use DOM/HTTP/compiler doubles. Native execution does not prove
rendered browser behavior. Exact-build hosted rendering, real clipboard/mobile/
screen-reader UX and automatic own-account chat remain unverified. This package
changes browser runtime and needs a new protected preview plus hosted acceptance.
No public submission or video was produced. No production backend change is part
of this package.
