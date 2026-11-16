# Your Kiro on the modern computer

## Manual native Kiro round trip · 16 November 2026

Use the Kiro app you already have, then bring its answer back into the workbench.
This is **manual copy/paste, not browser sign-in or automated companion chat**.
All seven local computers remain usable without an account.

1. In **Your Kiro**, choose **Build** or **Learn**, write a question and select only
   the context you want to share. **Prepare for native Kiro** shows the exact text.
   Source and diagnostics are off by default. Review it, approve sharing, then
   **Copy approved request**. The page has not sent anything.
2. Check your account, permissions and free credits in native Kiro. Paste the
   request there yourself. Bring back its complete JSON answer and choose
   **Review pasted reply**. Keep the tab open and the project unchanged.
3. **Learn** shows feedback as plain text; you type and test the answer yourself.
   **Build** shows the exact before/after source. Separately approve that change,
   then apply only or apply and build locally. One-step undo cannot overwrite newer
   edits and does not undo execution.

Pasted answers are labelled **external, author unverified**. The request ID only
matches an answer to this tab; it cannot prove Kiro wrote it. Instructions, URLs
and commands inside answers have no authority. No links are auto-followed and no
host commands run. Build source reaches only the existing reviewed local compiler
path. The request asks native Kiro for a tool-free response, but the page cannot
enforce another app's permissions, plan or billing. Do not paste credentials.

Changes to source, file, target, mode, context choices or captured learning state
invalidate the handoff. Late clipboard results cannot restore stale approval.
If clipboard copying fails, the exact reviewed text is selected for manual copy.
Discard clears this tab's handoff, not its clipboard. Nothing is stored by this
route; reloading loses the pending handoff. Imported content never auto-sends.

### What was actually verified

- A genuine named Kiro CLI 3.1.0 subagent authored the new bounded parser and
  envelope module. Its unchanged output, sanitized native-delegation receipts,
  source hashes and the assistant's integration work are recorded in
  [manual-handoff evidence](KIRO-NATIVE-HANDOFF-20261116.md).
- A second real native Kiro subagent answered an app-generated Build request.
  The returned envelope passed the existing proposal and separate-approval gates;
  its exact source compiled with actual NASM and ran in v86/FreeDOS, displaying
  `SECOND LIFE`. This used Node Worker/file shims, not a rendered browser.
- Independent hostile-input, consent, stale-context, clipboard-race and private-
  service regression tests pass. Full Room deterministic tests pass separately.
- Hosted rendering, real clipboard/device UX and live automated companion chat
  remain unverified for this change. No public submission or video was produced.

### Private-service route remains separate

**Prepare private-service request** retains **Send once** and the existing guarded
Linux service described in [KIRO-PRIVATE.md](KIRO-PRIVATE.md). Manual handoff does
not bypass or loosen its origin, authentication, usage or free-credit checks.
The installed/account-selected ACP behavior does not advertise the usage extension
required by that service, so automated chat still fails closed. Native login alone
is not proof that automated in-product chat works. Dashboard usage is delayed and
cannot establish an immediate per-request cost. No paid fallback was added.

**Cancel / disconnect** cancels private work and ignores late replies. **Unpair**
also clears the tab's token, prompt and review state; the private profile retains
its saved login. Closing the panel is not confirmed server cancellation. If
cleanup is uncertain, stop the private service before restarting.

---

## Historical 6 November implementation record

The following records that checkpoint only; its then-unverified login/model
statements are not the status of the manual route above.

Date: 6 November 2026. Assistant-authored implementation on top of portrait
integration `9eb1462`. Private local work only; no deployment or new Kiro call.

## What is implemented

Choose **Your Kiro** on the modern computer's native screen. The editor switches
to the Kiro panel on the same physical display. Ordinary source/build controls
and all seven browser-local targets remain available without an account.

1. Start the optional private Linux service described in [KIRO-PRIVATE.md](KIRO-PRIVATE.md).
   Complete sign-in on its account setup page yourself, then return to the room.
   Pair this room tab with the local control token and connect the saved login.
   Do not make requests simultaneously from the setup tab and room tab.
2. Choose **Build** or **Learn**. Write a request. Source and build diagnostics
   are excluded unless their individual checkboxes are selected.
3. **Prepare request for review** captures the target and exact current revision.
   Inspect the exact text, including target/toolchain constraints, then separately
   approve sharing that request. Nothing is sent during preparation.
4. **Send once** uses the existing text-only endpoint and live free-credit checks.
   There are no tool approvals, model-provided commands, automatic retries or
   background source uploads.
5. Build replies are validated as one source proposal. Review complete before/
   proposed source, check approval, then apply only or **Apply, build & run locally**.
   This calls the existing browser compiler and emulator, never a host runtime.
   Newer edits or a changed target invalidate the proposal. Source is still unsaved.
6. One-step source undo is available only while the applied source/revision is
   unchanged. It does not undo runtime execution or automatically rebuild.
7. Learn returns feedback without staging or applying source. The learner types
   and runs their own program.

**Cancel / disconnect** cancels private work and ignores late replies. **Unpair**
also clears the tab's token, prompt, response and review state. Saved Kiro login
remains in the dedicated server profile. Closing the panel or tab is not confirmed
server cancellation. If cancellation is uncertain, stop the private server.

## ACP compatibility correction

The adapter now removes the CLI V2-only `--agent` launch flag, sends the fixed
text-only mode via V3 session metadata, and checks the returned mode. It requires
the advertised usage extension before calling it and only sets safety options/
values advertised by that session. Missing or changed metadata fails closed.
The supported route is official CLI ACP; no provider endpoint or credential proxy
was added. These protocol changes are fake-agent-tested, not live-account-tested.

Official references checked 6 November 2026:
- https://kiro.dev/docs/acp/
- https://kiro.dev/docs/cli/v3/acp-migration/
- https://kiro.dev/docs/cli/acp/
- https://kiro.dev/docs/models/
- https://kiro.dev/pricing/

The public Free plan currently lists 50 monthly credits. Existing historical bonus
credit receipts are separate and do not prove today's balance. Model eligibility
varies by plan. This change does not choose a premium model or change billing.
The inherited bridge's strict free-only account gate and 20-credit reserve remain;
usage reporting may lag, so a reserve is not an exact per-request cost cap.

## Verification and unresolved gates

- Deterministic contract/UI tests use clearly fabricated response fixtures.
- A fixture proposal is approved and compiled with actual RGBDS WASM, then run
  with binjgb WASM. The modified native framebuffer changes 108 sprite pixels.
  This proves the local proposal-to-native execution path, not model generation.
- Private adapter tests cover V3 launch, advertised capability/mode/config checks,
  free-only gating, isolation, cancellation, sanitization and terminal cleanup.
- See [verification](artifacts/kiro-reviewed-proposals/verification.json) for exact
  final commands and results.
- The previously denied Kiro authentication endpoint was not retried. No new real
  model response, login, token refresh, credit use or billing action was attempted.
- Actual own-account login → advertised V3 configuration → free usage → generated
  proposal → native run remains unverified. Do not present this as a live Kiro demo.
- Browser/WebGL/mobile/keyboard-screen-reader visual acceptance is not passed.
  The prior Chromium restriction was respected; this work did not retry it.
- Atari 800 now has strict ROM-free ANTIC E/F/XEX guidance, added during the
  assistant-authored integration. It is not a general Atari emulator; see
  [BROWSER-ATARI800.md](BROWSER-ATARI800.md). Live Kiro compatibility remains unverified.
- Root `.kiro` steering/spec files are truthful assistant-authored project context,
  not evidence that Kiro executed specs/hooks or wrote this feature. Historical
  contributions are indexed in [Kiro provenance](../KIRO-PROVENANCE.md).

## Later integrated checkpoint

The first-creation guide, Atari 800 and portrait workstations are combined in
[CREATION-KIRO-INTEGRATION.md](CREATION-KIRO-INTEGRATION.md). Its separate logs
cover the final seven-target package. Opening Your Kiro closes the guide without
resetting it; opening the guide closes Your Kiro without clearing pending work.
Programmatic panel coordination does not steal the initiating control’s focus.
