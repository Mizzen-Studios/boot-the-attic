# Choose the intended Kiro account safely

16 November 2026. This is a **terminal login-only improvement**, not a working
hosted sign-in or end-to-end companion chat claim. Use the
[setup instructions](KIRO-PRIVATE.md) on your own Linux computer. Browser-only
compilers, emulators and the protected preview are unchanged.

## Verified problem and result

With official CLI 3.3.0, a non-interactive
`login --social google --use-device-flow` attempt selected Builder ID. Choosing
**Use with Google** in the actual terminal menu instead produced SocialGoogle.
The same email can represent distinct identities with different credits.

The new [login helper](login_kiro.py) therefore requires a real terminal and lets
the official CLI own provider choice and device authorization. It checks the
bounded `whoami --format json` result afterward. It reports the actual provider,
not a provider inferred from an email or flag. Google/SocialGoogle and Builder ID
are the observed supported formats; other formats fail closed.

The exact reviewed helper completed a real Google device login inside the
production isolated profile, confirmed the intended SocialGoogle identity and
exited 0 on the user's Linux box. No credentials were imported. A separate
interactive native `/usage` inspection used that exact profile and was exited
without a model prompt. Account data and device/session identifiers are omitted
from this repository. These are operator-observed acceptance results, not an
independently rerunnable authentication recording.

## Safety and evidence

- Only fixed interactive login and bounded identity inspection are added. There
  is no model request, automatic provider choice, usage call, retry, installation
  or billing change in the helper.
- Existing private-profile locking, sandbox command, credential separation,
  origin checks, consent and accounting gates are unchanged. A general Kiro home
  or repository-contained profile is not accepted.
- Terminal settings are restored after cleanup, including tested SIGTERM/SIGHUP
  cancellation. Failures disclose that a login may already be saved. SIGKILL,
  power loss and hostile same-OS-user software remain outside this guarantee.
- **238 available Python tests passed**, including **53 independent helper
  cases**. The same 53 cases also passed on the Linux box; that is a repeat, not
  53 additional unique tests. Real local PTYs cover interrupted terminal menus,
  and real pipes cover bounded identity output. Most orchestration tests use
  doubles; they do not themselves authenticate or run Kiro.
- The initial complete-suite attempt had nine errors caused by five absent
  fixture inputs. Those inputs were recovered only after matching their existing
  Git blob identities; the rerun passed all 238. This is not a full repository CI
  or new browser/native-emulator regression claim.

See the [independent review](../.kiro/evidence/terminal-provider-login-20261116/independent-review.md),
[Python result](../.kiro/evidence/terminal-provider-login-20261116/python-tests.log),
[box repeat](../.kiro/evidence/terminal-provider-login-20261116/simular-helper-tests.log)
and [acceptance scope](../.kiro/evidence/terminal-provider-login-20261116/verification.json).

## What Kiro actually contributed

The helper was authored by the integration assistant. An actual named native
Kiro subagent, `second-life-login-reviewer`, reviewed its initial source through
the narrow `second-life-login-council` parent. The child had no tools and did not
edit files, run tests or observe login. The parent could invoke only that child.

Kiro identified missing terminal restoration, SIGTERM/SIGHUP cleanup and
partial-login disclosure, plus the old Builder-ID-only documentation. An
independent reviewer had also reproduced the terminal defect. The integration
assistant fixed those issues, and independent tests verified the corrections.
Kiro's suggested silent handling of terminal-state errors was **not** adopted;
the final helper refuses to continue or reports a fixed actionable error.

The [original completed child review](../.kiro/evidence/terminal-provider-login-20261116/kiro-review-original.md)
is unchanged. Its recommendations describe the earlier source, not the final
code. The [privacy-filtered receipt](../.kiro/evidence/terminal-provider-login-20261116/kiro-review-receipt.json)
records source hashes and native delegation. It is not a complete raw session
transcript. No claim is made that Kiro authored or accepted the final helper.

## Still blocked: live companion chat

Zero-prompt startup probes of CLI 3.1.0 and 3.3.0 did not advertise
`_kiro/account/getUsage`, which the existing companion requires. This is the
project's conservative accounting gate, not a claim that Kiro requires that one
API for every integration. The policy's example usage shape is not a verified
live accounting contract. Login success and a manually visible balance do not
make that contract valid, so automatic sending remains blocked.

The official [billing FAQ](https://kiro.dev/docs/billing/related-questions/)
describes fixed Free limits, no Free add-on purchase, and pausing when available
credits are exhausted. The specific promotional-credit exhaustion path was not
exercised or independently established. A time/prompt cap or balance attestation
is not a no-charge guarantee. No alternate manual-balance sending mode or paid
fallback is enabled.

In installed CLI 3.1.0, a separate diagnostic using non-interactive `/usage`
was routed as a model turn rather than handled as a slash command. It was not
read-only accounting and is not reused here. Interactive `/usage` worked as the
native account panel. The [current slash-command documentation](https://kiro.dev/docs/reference/slash-commands/)
also describes interactive use; do not assume a non-interactive string is a
read-only command.

The companion uses the official CLI's [ACP editor interface](https://kiro.dev/docs/cli/acp/),
not extracted credentials or a direct model API. That architecture is consistent
with an editor integration, but this is not vendor certification that this
particular product satisfies every billing/usage term. Hosted pages still cannot
pair with the private service or sign in. The in-panel Builder ID button can
replace a terminal-selected Google login; use **Connect** to keep the selected
provider. No live contextual model-response/proposal acceptance is claimed.

## Reproduce the offline checks

From the repository root, on Linux with Python 3.11+:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s kiroween-acp-bridge/tests -v
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s kiroween-acp-bridge/tests -p 'test_login_kiro_provider.py' -v
python3 vintage-workbench-ui/login_kiro.py --help
```

The first command includes the second command's cases. The real-login acceptance
used an unmodified official CLI 3.3.0 binary with SHA-256
`8128eb9c1a2146827065274a0e292021022b49541d2e36796e15e75dd826e00e`,
extracted separately from the vendor's versioned package. The existing 3.1.0
installation was not replaced. No binary or account profile is included here.
