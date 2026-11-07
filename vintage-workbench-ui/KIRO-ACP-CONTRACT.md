# Own-account Kiro: ACP contract checkpoint

7 November 2026. Assistant-authored follow-up to source checkpoint `413c434`.
This is an offline integration improvement, **not a new live Kiro connection**.
No account login, credential creation, model request, paid plan, public endpoint
or deployment was performed. The previous authentication/network restriction
was neither retried nor bypassed.

## Supported architecture

The workbench's own-account lane is:

1. A local browser opens the private server's loopback origin.
2. A per-launch pairing secret authorizes that browser to control one private
   profile. It is not an account credential and stays in tab memory.
3. The Python adapter starts the installed official Kiro CLI in the mandatory
   bubblewrap boundary, using `acp --agent-engine v3 --auth-method cli`.
4. ACP uses newline-delimited JSON-RPC over stdio. The CLI owns its authentication.
   The browser and adapter do not ask for or relay access tokens.
5. The adapter negotiates capabilities, verifies free-plan usage, creates a
   text-only session, and verifies its safety configuration before accepting
   explicitly reviewed, consented text. Compilers and emulators remain local.

The hosted static preview supplies step 1's assets only, not this private server
or CLI. It does not automatically contact a visitor's loopback port, inherit a
shared developer account, or obtain credentials from the hosting service.
Hosting the current server behind a public proxy is not a supported shortcut.
See [private setup and limits](KIRO-PRIVATE.md).

[Kiro's V3 migration guide](https://kiro.dev/docs/cli/v3/acp-migration/)
documents explicit engine selection, CLI-owned authentication, capability
negotiation, session inputs and configuration, and the advertised usage extension.
ACP v1 does not identify the Kiro engine: V2 and V3 both negotiate that version.
No V2 fallback, generic RPC bridge or undocumented token API is introduced here.

## Signed-out compatibility fix

[Kiro's ACP sign-in documentation](https://kiro.dev/docs/cli/acp/) describes a
signed-out initialization stub in CLI 2.37 and later: initialization can return
an authentication descriptor before the normal agent is available. Sign-in is
followed by a fresh ACP connection. The prior adapter could label this situation
only as missing usage support.

When the required usage method is absent and valid bounded authentication
methods are advertised, the adapter now returns `kiro_sign_in_advertised` with
fixed local guidance: sign in using the private setup page, then reconnect;
if already signed in, check CLI compatibility. An advertisement alone does not
prove a signed-out account. If usage is advertised, normal verification proceeds
even when authentication methods are also present.

Descriptors never become executable commands, links, account labels or browser
output. The client does not advertise terminal authentication because it does
not implement a general interactive terminal. Its separate explicit, fixed
Builder ID device flow is unchanged. No `authenticate`, `logout`, token callback,
terminal or environment forwarding was enabled. This respects the distinction
between protocol-driven and terminal authentication in the
[ACP v1 authentication specification](https://agentclientprotocol.com/protocol/v1/authentication).

Malformed/missing usage advertisements still stop before session creation or
prompts. An invalid JSON-RPC object with neither method nor response ID is now
rejected rather than silently ignored. This does not reject unknown well-formed
optional notifications.

## Offline end-to-end contract coverage

`kiroween-acp-bridge/tests/test_acp_http_contract.py` connects an actual HTTP
client to the production `KiroServer`, `PrivateKiro` and `ACP` classes, and then
to a separate fake-agent subprocess through real stdio pipes. Only the profile
launcher is substituted. The fixture never runs Kiro, reads account files or
uses an external service. Its wire log contains synthetic data in a temporary
owner-only file and is removed after the test.

Fifteen tests verify:

- Exact initialization, requested isolated workspace path, no client capabilities/MCP, safety
  setting requests, exact consented text and pre/post usage ordering.
- Passive status and repeated connection do not launch additional processes or
  send extra usage/model requests.
- Signed-out guidance, authentication descriptors on otherwise usable agents,
  malformed capabilities, wrong protocol, and unsafe paid usage.
- Fragmented pipe input and concatenated answer chunks.
- Missing consent and injected paths, credentials, sessions or MCP definitions
  never reach ACP.
- Permission cancellation and rejection of token requests, with real pipe writes.
- Authentication failure, transport loss, duplicate submission after reconnect,
  explicit HTTP cancellation and absence of automatic retries.
- Completed text survives a failing post-response credit check, while further
  chat is blocked. Invalid JSON-RPC envelopes fail closed.
- Cross-origin requests and another server's pairing secret cannot launch a
  process or share a profile.

Five additional unit tests cover local capability/descriptor bounds, strict
protocol-version types and incomplete wire-log polling. The bounds (32 auth
methods, 512 extensions and 256-character names/IDs) are defensive choices in
this adapter, not maxima defined by ACP.

All **168 Python tests** pass, including the 20 new cases. The **23** private
setup-page assertions, **8** workbench/panel cases and **39** reviewed-proposal
contract cases pass. Python compilation, JavaScript syntax and diff checks pass.
These are scoped offline results, not a fresh run of every emulator test and not
real-browser or live-account acceptance.
See [verification results](artifacts/kiro-acp-contract/verification.json).

## Remaining live gate

The exact open action is an authorized own-account run through official Kiro
sign-in, runtime startup, safety/configuration negotiation, free usage, one
explicitly shared benign prompt, cancellation and reconnect. The current
execution environment's previously denied authentication/network route remains
unavailable. Its denial was not retried; no outcome is uncertain for this slice
because no live request was attempted.

On a permitted user-owned environment, acceptance must still verify the actual
runtime's agent configuration and safety options, login consent, isolated
account storage, current free-plan accounting and lack of paid fallback. Missing
capabilities or unverified billing must remain blocking, not be relaxed for a
demo. Account authorization must follow the applicable confirmation flow. No
credentials should be pasted into chat or moved into the source repository.

Successful offline tests leave `liveCliIntegrationVerified: false`. The static
preview, third-party provider login, logout/revocation, streaming browser output
and hosted multi-user service are not made complete by this checkpoint.


## Buffered notification boundary

The adapter validates every complete frame already received with an RPC response
before reporting success. Thus a coalesced usage response followed by a tool call,
unsafe mode/configuration change or unsolicited answer cannot authorize a prompt.
Before each new RPC it also rejects leftover partial frames or already-readable
idle data, conservatively closing the session rather than assigning such data to
another request. This can reject a runtime that sends otherwise benign idle
notifications; compatibility must be investigated without relaxing safety checks.
This is not an atomic guarantee against a remote agent changing state after the
check. Later asynchronous notifications are handled during the request, and the
text-only agent configuration and OS isolation remain necessary boundaries.
