# Visible Kiro request review

This change builds on the source at remote commit
`6f331f603d1e6f9d8ebce7b18fec03ac39755cac`. It is a private UI checkpoint,
not proof of live Kiro, hosted sign-in, or mobile-device acceptance.

## User-visible changes

- The panel now shows three ordered steps: prepare, review the exact outgoing
  text, then approve sharing and send once. The request preview is always
  visible, rather than inside a closed disclosure.
- Sharing approval is unavailable until a request is prepared. Send stays
  disabled until consent is checked and the private account is ready. Adjacent
  status text explains what is missing, including the static-preview limit.
- Each send consumes consent. Editing source, instruction, mode or inclusion
  options revokes the prepared request. Source changes also clear its preview.
- A completed reply opens its disclosure. It does not move focus or reopen a
  panel the user has closed. Replies remain plain text, never executable HTML.
- The consent label has a 44px minimum touch target; narrow-screen fields use
  16px text, and long source paths wrap. These are source-level improvements,
  not completed browser/device accessibility acceptance.

## Contextual action contract

`prepareContextRequest({mode = 'learn', instruction, isCurrent = null}, confirm)`
prepares a local draft only. It asks before replacing a different unsent
instruction, clears prior review/approval, and leaves optional source and
diagnostic inclusion off. Existing `prepareLearningQuestion` delegates to it.

An optional synchronous `isCurrent` callback binds captured evidence to its
origin. It is retained in the prepared request and checked before preparing or
sending, when the workspace notifies changes, when a reply arrives, and before
applying a proposal. A stale callback or callback error fails closed. A late
reply may still be shown as text but cannot become an applicable proposal.
Explicit manual instruction editing takes ownership of the draft and removes
the contextual guard while revoking preparation and sharing consent. Ordinary
source/revision protection still applies.

No API, origin, account, credit, cancellation or storage permissions were
expanded. No Kiro process, actual login, model request or network account action
was run to produce this checkpoint.

## Verification, 2026-11-08

The relevant files were recovered through the connected GitHub reader at the
exact remote commit above. This is a focused source snapshot, not the complete
repository or its required aggregate clean-checkout gate.

Passed:

```sh
node --test vintage-workbench-ui/tests/test_kiro_request_flow.cjs \
  vintage-workbench-ui/tests/test_kiro_account_panel.cjs \
  vintage-workbench-ui/tests/test_kiro_local_mode.cjs \
  vintage-workbench-ui/tests/test_creation_kiro_integration.cjs \
  vintage-workbench-ui/tests/test_kiro_proposals.cjs \
  vintage-workbench-ui/tests/test_private_kiro_ui.cjs \
  vintage-workbench-ui/tests/test_learning_ui.cjs
node vintage-workbench-ui/tests/test_room_ui.cjs
git diff --check
```

Results: 61/61 Node test entries and 157 deterministic room integration cases.
The Node entries include 16 new request-flow cases, the existing 39 proposal
contract assertions, and 23 private-UI lifecycle assertions. DOM, HTTP and
runtime doubles are explicitly used; these are not model or browser tests.

An independent source review found no blocker and independently reran 46 test
entries, including all 16 new tests and the existing Kiro contract/lifecycle
checks. It did not claim rendered accessibility or live-account acceptance.

Blocked/not run:

- Real-browser panel review: a local-only fixture served HTTP 200 within its
  execution environment, but the available cloud browser returned connection
  refused for its loopback address. No rendered or mobile-device result is
  claimed. The disposable fixture is not part of the deliverable.
- Full repository aggregate gate, real account-to-response acceptance, actual
  screen-reader/touch testing, and public-release review remain separate.

Integrators must combine this change with the contextual-action work, refresh
the staged checkpoint manifest, and validate the final combined tree before
publishing. This patch itself was not published.
