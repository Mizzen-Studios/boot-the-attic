# Private Kiro readiness and failure handling

7 November 2026. Assistant-authored changes, based on `525d071`. No live Kiro
login, model prompt, credit check, account change or public deployment was made.
These tests use fake ACP agents; real bubblewrap tests launch Python, not Kiro.

## What changed

The optional private server now returns a passive `connectionStage` and a copied
`lastFailure` in its authorized status response. Reading status does not launch a
process, sign in, check an account or send a model request. A failed action records
its phase, a fixed diagnostic code, local guidance and
`modelRequestMayHaveBeenSent`. That final flag is conservative: it means the
prompt transport was attempted, not that Kiro acknowledged or charged it.

Both the separate account page and the native workbench panel show the safe
message. The standard ACP authentication-required code (-32000) is distinguished
from other errors. Service/protocol failures no longer incorrectly tell everyone
to sign in again. The HTTP action error can include the same safe diagnostic;
authorization, framing and unknown-route errors never include account diagnostics.
Raw CLI errors, account identifiers, tokens, URLs and filesystem paths are not
copied into either response. Unknown exceptions use fixed generic guidance.

After an attempted prompt, failures explicitly warn that free credits may have
been consumed. Nothing is retried automatically. Existing request-ID protection,
free-only checks, cancellation and terminal cleanup blocking remain in place.
A completed answer is still preserved if its post-response usage check fails,
with further chat stopped and a warning not to resend it. A successful new
connection clears the old failure; it does not manufacture live acceptance proof.

Protocol parsing now rejects duplicate JSON keys, nonfinite constants, mixed
request/result envelopes and malformed errors. An empty completed answer is not
accepted as useful output. Answer text arriving outside a prompt is rejected,
including text received during pre-prompt usage checks, rather than silently
mixing it with a later answer. Unknown optional notifications remain ignorable;
permission requests and tool events retain their original fail-closed behavior.

The bridge rechecks all owner-only profile directories before each process
launch, including the nested `.kiro/agents` directories. Its marker and fixed
agent configuration must be bounded owner-only regular files, not symlinks,
hardlinks, FIFOs or oversized files. No permissions are automatically changed and
no existing account credentials are read, copied or rewritten. This closes stale
configuration/path problems, not the already-excluded threat of malicious
software concurrently running as the same OS user.

## Compatibility

HTTP routes and prompt request bodies are unchanged. `connectionStage`,
`lastFailure`, error `message` and optional error `diagnostic` are additive.
The reviewed Build/Learn request, source consent and application approval
interfaces are unchanged. The optional Learning question remains a local draft
until the user previews it and explicitly sends it.

No new setup endpoint, automatic sign-in, API key, runtime download, public
transport, billing change or paid fallback was introduced. Installed profiles
with unsafe permissions/configuration fail rather than being silently repaired.
The static preview still has no live Kiro service.

## Verification

Evidence is in `artifacts/kiro-readiness/`:

- All **148 Python tests** pass, including 17 new cases. This includes the existing
  offline bridge/policy suite, real sandbox boundary/process-cleanup tests, HTTP
  authorization tests and fake-agent lifecycle tests.
- **23** private setup-page lifecycle assertions pass.
- **8** creation/Kiro panel and new readiness UI integration tests pass.
- All **146** deterministic room cases, **11** Learning UI tests and **4**
  seven-system Learning integration tests pass.
- All **39** reviewed-proposal contract cases and **2** real-WASM proposal fixture
  tests pass. The latter run RGBDS/binjgb and Atari800 native compilation/execution;
  their model responses are explicitly assistant fixtures.
- Python compilation, JavaScript syntax and the tracked-file manifest checks pass.

There are no skips or failures in those suites. This is a scoped Kiro regression,
not a fresh run of every emulator/media test. It does not establish browser/mobile
visual acceptance, real downloads, live authentication, current free-credit
balance or live inference. The previously denied authentication/network route was
not retried or bypassed. Genuine account-to-prompt acceptance remains blocked
pending legitimate network access and the required account authorization.

## Protocol references

- [Kiro ACP client architecture and capability negotiation](https://kiro.dev/docs/acp/)
- [Kiro CLI V3 migration](https://kiro.dev/docs/cli/v3/acp-migration/)
- [ACP v1 authentication](https://agentclientprotocol.com/protocol/v1/authentication)
- [Kiro network requirements](https://kiro.dev/docs/privacy-and-security/firewalls/)
