# Own-account Kiro controls on the modern PC

8 November 2026. Assistant-authored UI work on source checkpoint `191165b`.
This does not claim a successful live Kiro login, model call, credit check or
Kiro-authored change. The previously denied native diagnostic was not attempted
or replaced with a less restricted process.

## What users can do

The **Your Kiro** panel now includes the existing private service's account flow:

1. Open the room served by `serve_kiro.py` on the user's own Linux computer.
2. Open **Connect your own Kiro account**, then pair this tab with that service's
   local control token. It is not a password, API key or account token.
3. Explicitly choose **Sign in with Builder ID**. The existing backend runs the
   fixed official CLI device-flow command in its dedicated private profile.
4. Follow the checked AWS device link and compare the displayed code and Kiro
   application before personally authorizing the login at AWS.
5. After login finishes, explicitly choose **Connect saved login**. A successful
   device process alone is not represented as a verified free account or session.
6. Prepare and review each Build/Learn message, explicitly share it, and review
   any source proposal before applying it. Existing source-consent and revision
   checks are unchanged.

The panel polls only the authenticated local status endpoint while login is
pending. It never retries login, connects a session, or sends a model prompt
automatically. **Check account status** can recover observation after a failed
status read. An uncertain status blocks new login/connect actions until checked
or disconnected. Failed/expired login requires a disconnect before another login.

Cancel/disconnect immediately clears the device display, cancels observation and
ignores late results. Unpair additionally forgets this tab's control token and
local Kiro context. Neither action revokes saved Kiro credentials. Closing the
panel preserves pending work and says so; it is not a cancellation shortcut.
Repeated clicks cannot start duplicate login operations. Cleanup uncertainty
remains terminal for that server launch.

The browser independently allows only the existing AWS Builder ID device URL
shape, validates the code and rejects disagreement between URL and displayed
codes. Arbitrary URLs, HTML, query parameters and provider data are not rendered.
The login link is a normal user-clicked external link with `noopener noreferrer`.
The control token stays in memory and never enters a URL or browser storage.

## Official interface and deliberate limits

Kiro documents [custom ACP applications](https://kiro.dev/docs/acp/) and
[CLI-owned authentication for V3 ACP](https://kiro.dev/docs/cli/v3/acp-migration/).
The integration retains those supported interfaces. It does not reverse-engineer
OAuth, ask for Kiro account credentials in the browser, or borrow a developer
account. [Kiro's authentication guide](https://kiro.dev/docs/getting-started/authentication/)
documents device flow and restricts API-key generation to paid plans. Therefore
this free-only implementation does not add an API-key entry field or key proxy.

[Kiro's billing guide](https://kiro.dev/docs/billing/related-questions/) describes
fixed Free limits without add-on credits. The existing backend still verifies
Free-only usage and unpurchased credits before each request, fails closed on
unknown accounting, and never changes a plan or billing setting. A credit reserve
is not a guaranteed per-request cost cap and usage can lag. These public docs do
not prove this project's installed runtime or end-to-end flow works.

The protected hosted preview contains static browser assets only. It cannot run
the CLI, sign a visitor into Kiro, or access their local service. Its account UI
says this explicitly and disables token entry and pairing away from the exact
HTTP IPv4 loopback origin. The token is not submitted to Vercel to discover that
the API is absent. Local pages remain unverified until pairing succeeds; static
`serve.py` is not represented as the private service. The setup page provides
local prerequisites, a read-only `check_kiro_setup.py` preflight and the launch
command, without installing software or creating an account. The one-owner
loopback server must not be publicly proxied as a multi-user service. Hosted
per-user isolation, session security, revocation and live-account validation are
still required before a hosted sign-in product can be claimed.

## Verification

New deterministic integration tests execute the actual room/controller/panel
with DOM and HTTP doubles. They cover explicit sign-in, status-only polling,
separate connect, repeated clicks, close/reopen, disconnect/unpair with late
responses, unknown status recovery, terminal cleanup, hostile/mismatched device
links and a static preview without the private API.

Run them with:

```sh
node --test --test-concurrency=1 vintage-workbench-ui/tests/test_kiro_account_panel.cjs
node --test --test-concurrency=1 vintage-workbench-ui/tests/test_creation_kiro_integration.cjs vintage-workbench-ui/tests/test_kiro_readiness_ui.cjs
python3 vintage-workbench-ui/tests/test_kiro_setup.py
node --test --test-concurrency=1 vintage-workbench-ui/tests/test_kiro_local_mode.cjs
```

The passive setup addition has 17 Python fixture tests. Seven new deterministic
mode tests cover hosted/unsupported origins, no initial service probe, loopback
pairing status and the standalone account page. These tests do not execute Kiro
or bubblewrap and do not make a real account or network request.

The standard `ci/run_dev_checks.py` automatically discovers the new test file.
Its full final-commit report is retained separately by the integrating worker.
These checks do not establish real-browser visual acceptance, real device login,
account revocation, model output, installed-runtime compatibility or free balance.
No native Kiro process, runtime download, network diagnostic, account change,
credential copy, model request or deployment was performed for this UI change.
