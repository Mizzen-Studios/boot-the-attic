# Your Kiro: private login, text chat and reviewed source proposals

This is assistant-authored integration scaffolding. It adds an optional private
service without changing the browser-only compilers or emulators or weakening
the original offline ACP bridge. It is **not a public multi-user service** and
does **not yet have a live-account end-to-end chat acceptance pass**. The
terminal login-only acceptance below does not clear that gate.

## 16 November: choose the right login provider

A matching email does not mean a matching Kiro account or credit balance. In an
actual CLI 3.3.0 check, piped login with `--social google --use-device-flow`
selected Builder ID. Selecting **Use with Google** in the official interactive
menu produced the separate SocialGoogle identity. Do not infer the provider from
a flag or from successful login alone.

The new `login_kiro.py` helper preserves the production private-profile sandbox
and lock, requires a real terminal, and lets the official CLI present its provider
menu. After login it checks the supported `whoami --format json` result and shows
only a validated provider and email. It sends **no model request**, checks no credit
balance, copies no credentials and installs nothing. Unknown identity formats
fail closed; the login may still be saved. Google and Builder ID are the observed
identity formats supported by this helper. A Builder ID result is accepted and
reported, not silently treated as Google.

This is **login onboarding, not a working-chat claim**. The exact reviewed helper
completed a real CLI 3.3.0 Google device login in a fresh isolated profile and
reported the intended SocialGoogle identity with exit 0. Independent tests also
exercise real terminal cleanup, including cancellation.

Current runtime probes of CLI 3.1.0 and 3.3.0 did not advertise the
account-usage extension required by the companion. Signing in does not remove
that blocker. The existing accounting and safety gates are unchanged. There is
no manual-balance bypass or paid fallback.

[Evidence, Kiro review and exact limitations](KIRO-PROVIDER-LOGIN-20261116.md).

## 10 November notification reliability and capability correction

[The current ACP reliability record](KIRO-ACP-NOTIFICATION-RELIABILITY.md)
fixes queued notifications whose acceptance depended on pipe-read timing.
It also supersedes the 7 November sign-in diagnosis below: advertised
`authMethods` do not establish whether an account is signed in. Missing usage
support still blocks sending, without directing an already signed-in user to
repeat login. This is offline-tested assistant work, not live Kiro acceptance.

## Safe setup and preview modes

The Vercel preview and the private Linux service are different modes. Hosted
pages disable pairing and account actions before a token can be entered or sent.
They can still prepare the exact Build/Learn request locally for review. They
cannot reach your computer's private service or sign you into Kiro.

Only pages opened from the service's printed **http://127.0.0.1:PORT** address
enable pairing. The UI says **private service not yet verified** until an
authenticated status read succeeds. A loopback address alone does not mean
`serve_kiro.py` is running: ordinary `serve.py` serves the account-free room only.
Use the exact printed address, not `localhost`, a tunnel or a hosted proxy.

The new `check_kiro_setup.py` is a passive preflight. It checks Linux, Python,
CLI/bubblewrap executable-file metadata and profile-path eligibility. For an
existing Second Life profile it reads only its bounded dedicated-profile marker,
not credentials, logs or chats. It does not execute either program, test a
sandbox, create a directory, install software, sign in, change account settings,
or use the network. A passing result is **not a working Kiro integration verdict**.

CLI version/provenance, runtime provisioning, actual namespace isolation,
profile locking/internal configuration, service access, login, free credits and
model output still require separate verification. Do not bypass a failed check
or use another account's credentials to make the service work.

## 8 November in-panel account flow

[Own-account controls on the modern PC](KIRO-IN-PANEL-ACCOUNT.md) now puts the
existing private Builder ID sign-in, device link/code and status checks directly
inside **Your Kiro**. The separate account page is optional, not a required
second tab. The hosted preview still cannot sign in. This is an offline-tested
UI improvement, not a successful live-account acceptance run. No sandbox,
credential, free-credit, permission or network restriction was relaxed.

## 7 November ACP contract update

[Own-account ACP contract](KIRO-ACP-CONTRACT.md) now distinguishes an advertised
sign-in flow from missing usage support and rejects invalid empty JSON-RPC
envelopes. Fifteen new HTTP-to-stdio subprocess tests cover the real adapter with
a fake peer. These are offline results; live authentication remains blocked and
unverified. No network restriction was bypassed.

## 7 November connection-readiness update

[Connection readiness and safe failure handling](KIRO-READINESS.md) adds passive
connection-stage diagnostics, actionable sanitized errors, conservative warnings
about attempted requests, stricter protocol parsing and profile-file checks.
The complete Python suite now passes 148 offline cases. These are assistant-authored
improvements, not a new login, live account run or Kiro-authored response.

## 6 November reviewed-generation update

[Your Kiro on the modern display](KIRO-REVIEWED-PROPOSALS.md) adds Build/Learn,
opt-in source/diagnostics, exact outgoing text review, validated source proposals,
revision-safe apply/build and local undo directly inside the workroom's native
modern-computer screen. This page remains the separate sign-in/account setup
surface. No live Kiro/authentication request was made for the new feature.

The private adapter also corrects V3 launch/mode selection and negotiates required
usage and safety configuration before prompting. See the newer verification record
for current tests; numbers in the original checkpoint section below are historical.

## Start on your own Linux computer

Requirements: Python 3.11+, installed official Kiro CLI V3, `/usr/bin/bwrap`
(bubblewrap), and working unprivileged user/PID namespaces. No packages are
installed by this code. A supported Kiro engine/runtime and network access to
Kiro/AWS are also needed. An old CLI or an unavailable engine fails closed.

From `vintage-workbench-ui`, replace these example paths with your own. Start
with the read-only setup check (`--json` is optional):

```sh
python3 check_kiro_setup.py --cli /absolute/path/to/kiro-cli \
  --profile-root /absolute/path/to/NEW-private-second-life-profile
```

Exit 0 means its metadata checks passed, not that live Kiro works. Exit 1 lists
setup blockers; nothing is repaired automatically. Install missing prerequisites
only from the official Kiro instructions and your Linux distribution's packages.
Do not disable sandboxing or lower the free-only checks.

If you need to sign in or choose a different provider, stop the private service
first and run this in a **real terminal**, using the same paths as the setup check:

```sh
python3 login_kiro.py --cli /absolute/path/to/kiro-cli \
  --profile-root /absolute/path/to/NEW-private-second-life-profile
```

Select the intended provider in the official menu, open its device page and
confirm the matching code. Check the reported provider and email afterward.
Do not pipe a provider choice, paste credentials into the workroom, or reuse a
general Kiro home as the private profile. Cancellation is not retried; a completed
login may remain saved. Login success says nothing about available credits or
whether the companion can connect.

Then start the service explicitly:

```sh
python3 serve_kiro.py --cli /absolute/path/to/kiro-cli \
  --profile-root /absolute/path/to/NEW-private-second-life-profile --port 8779
```

The profile must be a NEW path outside the **entire repository**, with an existing
writable parent directory, or a previously created Second Life profile.
Do not use your home, your existing `.kiro` directory, or
any existing credentials directory. The server never imports another login.
It prints a private pairing-token file path, never its contents. Read that file
locally and paste its 43-character token into **Your Kiro → Connect your own
Kiro account** at `http://127.0.0.1:8779/room.html`.
The token is a local control secret, not a Kiro credential. Keep it private.
Do not include it in a URL, screenshot, message or hosted page. The token changes
when the service restarts; reload the page and pair with the new token then.
If ordinary `serve.py` already uses port 8779, stop it first or choose a different
`--port` and open the address printed by the private service. Never expose this
one-owner loopback service through a public proxy or tunnel.

If the UI says **Static preview**, use the printed loopback address on the same
Linux computer. If local pairing says **no private Kiro service**, check that you
started `serve_kiro.py`, not `serve.py`, and used its port. If pairing is
**unauthorized**, use the current launch's local token, never an account password.
If namespace, runtime, login or usage checks fail, follow the displayed fixed
guidance and stop rather than trying an unsandboxed or paid fallback.

The in-panel sign-in button still chooses Builder ID and can replace a saved
Google login. To keep the provider selected with `login_kiro.py`, pair and use
**Connect**, not the in-panel **Sign in** button. Account checks may still block.

1. Choose **Sign in with Builder ID** only if that is the intended account. This starts exactly
   `kiro-cli login --license free --use-device-flow` in the isolated profile.
2. Open the displayed AWS device URL. Check the device code and the Kiro app,
   then complete login and consent yourself at AWS. No password enters this app.
   Unknown device URL formats are not exposed; an unrecognized/failed flow
   requires CLI compatibility work, not a copied arbitrary link.
3. Choose **Connect saved login**. The bridge verifies live free-plan usage,
   initializes one ACP session and checks required safety configuration.
4. Enter only the text/source/errors you want to share. Check the sharing box
   for that message and send. Code and errors are never read from the editor
   automatically. Review and copy any proposed code yourself.

The separate account page remains an optional alternative; use one paired tab at
a time. Reviewed Build/Learn is available through **Your Kiro** on the 3D modern
computer; source is shared only when selected, reviewed and approved. Starting with ordinary `serve.py` still
runs the original account-free, browser-only workroom; the chat page explains
that it needs the optional service.

## Guarantees implemented and limits

- IPv4 loopback only, exact Host and Origin checks, no CORS, bounded body and
  connection counts, random 256-bit per-launch pairing token. It is held only
  in this browser tab's memory, not URLs, cookies or browser storage.
- One OS owner, one private profile, one process lock, one session. An HTTP
  request cannot supply a profile, username, CLI path, session ID, arbitrary
  RPC, host command, MCP server, filesystem path or token to Kiro.
- Bubblewrap hides the host home, source tree, other profiles and pairing
  token. It exposes system binaries/libraries read-only, minimal TLS/DNS files,
  an isolated PID namespace and only this profile read-write. Direct outbound
  networking is needed for Kiro and is **not** isolated or destination-filtered.
  Bubblewrap is mandatory; there is no unsandboxed fallback.
- The bridge creates a fixed agent with no tools, resources, hooks, powers or
  MCP servers, plus a deny-all capability rule. ACP advertises no client
  capabilities. Permissions are cancelled, client file/terminal requests are
  refused, and tool-call events terminate the session. Before chat, autopilot
  and memory reflection must confirm off and content collection disabled.
  The actual installed CLI's behavior with this new profile still needs live
  acceptance testing. This is not a claim of audited hosted-tenant security.
- Only literal text prompts and text replies cross the browser boundary.
  Responses use `textContent`, not Markdown/HTML execution. Credentials, account
  identifiers, session IDs, arbitrary stderr and errors are not returned.
- A fresh free-plan check is required before every message, and again after.
  Paid/enterprise accounts, enabled/possible overages, purchased credits,
  missing/malformed accounting, or fewer than 20 free credits are denied. No
  billing configuration changes, top-ups, subscriptions or paid fallback exist.
  This reserve is not a model-token or credit-cost cap; usage can report late.
  The Free account/overage restrictions are the charge-prevention boundary.
- One request at a time, 24,000 input characters, 100,000 output characters,
  120-second prompt deadline, 20 attempted prompts per launch, 3-second spacing,
  request-ID duplicate protection and no automatic retries. Failed/uncertain
  attempts are not replayed. Disconnect terminates the process namespace and
  invalidates late replies. Closing a tab does not cancel server work; use
  Cancel/disconnect or stop the server. A pending model response may have
  consumed free credits before cancellation.
- If worker cleanup cannot be confirmed, that server launch is permanently
  blocked. Stop the private server before restarting. Repeating Disconnect,
  Connect or Sign in cannot reopen the profile while cleanup is uncertain.
  Login cleanup records actual termination success, not just watcher exit;
  ACP request cancellation and completed process cleanup are tracked separately.
- Login waits at most ten minutes. Cancel removes the pending device display.
  Disconnect preserves credentials. Unpair also forgets local conversation
  display and the control token. There is no sign-out/revoke button yet.
  To stop all access now, stop the server; to revoke a saved login, use Kiro's
  account/session management yourself. Never delete another account's files.
- The CLI may persist its conversation and logs inside the private profile.
  Do not use a shared OS account or shared browser. Pairing is local owner
  authentication, not a user database. Same-OS-user malicious software is
  outside this boundary. Keep profile backups private.

## Historical verification at the original checkpoint

- 47 focused Python tests pass: real sandbox host-file isolation, profile
  locking and isolation, filtered environment, login lifecycle, cancellation,
  shutdown, duplicate submissions, free-only and configuration failures,
  denied permissions/files/tools, wrong-session data, malformed/oversized
  protocol, HTTP host/origin/token/path/framing checks, and plain-text reply.
- 20 deterministic JavaScript UI lifecycle assertions pass (pairing, consent,
  safe text rendering, cancellation ignoring late replies, and unpairing).
- The separate Playwright real-browser test was attempted but could not start:
  this execution environment denies Chromium socket creation. The supported
  cloud browser also cannot reach this executor’s loopback server
  (`ERR_CONNECTION_REFUSED`). Browser visual, mobile and end-to-end acceptance
  are therefore **not passed**; no public tunnel or deployment was opened.
- The installed real CLI help confirms the fixed login and ACP flags.
- A fresh-profile real CLI agent validation returned **not logged in**;
  real ACP initialization disconnected before success. No existing credentials
  were copied or mounted, no live device login was requested, and no model
  request or credit consumption occurred during this implementation's checks.
- Therefore the real own-user login → runtime provision → config loading →
  usage → prompt path remains **unverified**. Fake ACP tests are labeled as
  such and must not be presented as a live Kiro demonstration.

The unchanged offline/policy suites plus the hardened adapter total **123 passing
Python tests**. Three-platform browser-room checks also pass: 38 deterministic UI
cases, 148 controller assertions, all browser compiler/emulator suites, and static
module/asset routing under both servers. These are not real-browser claims.

Integration is based on the DOS/Game Boy/NES checkpoint `9b462292` and the private
bridge source `311fe1b`. Emulator, compiler and vendor files remain unchanged.
See [integration verification](artifacts/private-kiro/integration-verification.json)
for command results and the cleanup hardening review. The original
`verification.json` remains the earlier implementation's historical record.

The optional historical native-DOS suite was also attempted: 24 of 26 tests
passed, with two failing because its separate worker cannot find `/usr/bin/dosbox`
or a checkout-local native vendor binary. Pointing the parent test process at the
already installed vendor copy did not change that worker's lookup. No new
software was installed, and no browser runtime was replaced with a native one.

Run focused tests from `kiroween-acp-bridge`:

```sh
python3 -m unittest discover -s tests -p 'test_private_kiro.py' -v
```

The deterministic UI test needs Node only. The optional browser test needs
Playwright and a usable Chromium (`CHROMIUM_PATH` can choose an installed one).
Both tests are explicitly fake and never launch Kiro:

```sh
node vintage-workbench-ui/tests/test_private_kiro_ui.cjs
node vintage-workbench-ui/tests/test_private_kiro_browser.cjs
```

## Before a hosted, per-user version

Do not put this loopback server behind a public reverse proxy. A hosted version
requires an application sign-in session with CSRF protection and TLS, server-
owned mapping from authenticated user to worker, separate UID/container or VM
and credential storage for every user, lifecycle/logout/revocation controls,
secrets-at-rest protection, egress controls, operator access policy, quotas,
expiry and abuse controls. Never let a client choose `userId`, profile path or
another ACP session. Every device authorization must belong only to that user's
worker; the app's developer login must never become the service account.

Then verify real device flow, account switching/revocation, expired tokens,
paid/exhausted accounts, actual tool isolation, concurrent tenants and restart
recovery. A Kiro worker may run on a remote host after those controls exist.
Emulators and compilers remain browser-only in that architecture.

References checked November 6, 2026:
- https://kiro.dev/docs/cli/authentication/
- https://kiro.dev/docs/custom-agents/configuration-reference/
- `kiro-cli login --help` and `kiro-cli acp --help` on the installed official CLI.

Builder ID remains the only in-panel sign-in provider. The terminal helper above
adds explicit provider selection outside the browser; it does not enable chat
where accounting or safety checks fail. The older limitation below concerns the
in-panel flow, not the terminal helper. In-panel Google/GitHub social
login, enterprise accounts, streaming replies and account revoke/sign-out remain
future work. The later source-editor handoff is explicitly reviewed, not autonomous.

## Four-target combined checkpoint

The later combined worktree adds C64 without changing private Kiro's account boundary. Its replacement firmware, full PRG compiler and emulated hardware stay on the browser device. The optional server is also tested to serve C64 modules/WASM/ROM bytes unchanged; native compiler/runtime API routes remain absent. See [combined verification](artifacts/combined-private/verification.json) for current offline results rather than treating the earlier three-target report as current. No live Kiro request was made to validate this merge.
