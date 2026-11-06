# Clean workbench and mature Atari integration

Private local merge of Atari disk workflow `fdce6e9` and full-window fallback-focus
workbench `432cae2`, with merge base `bdf951e`. The clean workspace directory was
still at `08cfe62`; this merge uses its `432cae2` successor, preserving the fallback
focus correction. Both histories remain parents rather than replacing one tree.

## Retained behavior

- All seven machine targets and the expanded NES MMC1/MMC3 and Spectrum 48K
  history, runtime bytes, compilers, firmware/source notices and licence downloads.
- Mature Atari800 XEX/ATR/BASIC operation, keyboard/console input and optional POKEY
  audio. Exact ATR originals, protected runtime copies, explicit local saves,
  revision conflicts, raw recovery/export and destructive-transition guards stay
  separate from source projects. No autosave or automatic upload.
- Native multi-file projects, split/unsplit icons, compact stacked groups and the
  same editor expanded to full window. The clean Room menu, keyboard alternatives,
  current geometry restoration and WebGL fallback inert-state fix remain intact.
- Existing Kiro proposal review and data-sharing boundaries. No live account call.

Conflicting HTML combines the clean primary editor label with the mature native
media controls and current capability notices. The room test harness loads both
Room controls and the expanded format/disk helpers. There are no changes to
production emulator, compiler, project-store, disk-store or Kiro modules.

## Review fixes

Independent source review found inherited physical Atari keycaps still using old
ROM-free demonstration bindings. SELECT and START now send F3 and F4; OPTION sends
F2. Actual pointer regions and native accessible equivalents use the mature key
allowlist. Physical ESC sends Backquote, the Atari Escape key; the host Escape
shortcut still releases capture. Typing needs Keyboard mode. SYSTEM RESET remains
inert and is described accurately. No emulator reset is silently introduced.

The physical hint and Spectrum limitations text now match these mature features.
Scene tests raycast each exposed Atari key at six viewport sizes, verify native
codes and pointer cancellation, and retain all seven-machine geometry budgets.
Room-menu tests exercise dirty ATR cancellation, project load cancellation and
console-key forwarding without changing source. Surface tests verify native ATR
dialogs take Escape before full-window restoration.

One pre-existing test could click Stop while a simulated save was still busy;
it now waits for the public-operation completion state before starting the next
same-name import. Production disk logic was not relaxed.

## Verification and remaining gates

Final results and exact commands are in `artifacts/clean-mature-integration/`.
Deterministic DOM/scene tests and real Node-hosted WASM are not browser acceptance.
An initial unfiltered discovery also picked up the two explicitly browser-only
entrypoints. Chromium failed before page load with `socket() failed: Operation not
permitted`; the failed run is retained and those tests remain unverified. No
security setting or browser launch restriction was changed. The final offline
aggregate uses the prior 64-entrypoint disk suite plus the clean-workbench suite.

Real browser Worker/CSP/WebGL/audio/IndexedDB, native dialog focus, mobile/touch,
assistive technology, long sessions, broad software compatibility and live Kiro
acceptance remain open. Acid800's earlier 24 pass / 32 fail / 2 skip result remains
a known limit, not a new full-machine compatibility claim. No deployment, public
release, submission, video or proprietary ROM acquisition was performed.

## Fresh checkout confirmation

A fresh detached checkout of merge `36c2c3e` independently passes all **518/518
Node tests in 65 entrypoints**, zero failures or skips, plus all documented bridge,
route, licence, Atari package, static dependency and source-index checks. All
2,769 tracked manifest entries match before and after testing. Generated reports
and ATR fixtures were retained before restoring historical evidence; the checkout
ends clean. Evidence is in `artifacts/clean-mature-integration/clean-checkout/`.
The follow-up checkpoint adds verification/manual-acceptance evidence only;
production source remains byte-identical to the tested merge.
