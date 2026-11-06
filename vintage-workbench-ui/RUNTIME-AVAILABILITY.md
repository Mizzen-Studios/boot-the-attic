# Runtime availability and the reduced hosted preview

This is a local usability correction based on private integration `172575a`.
It does not deploy additional emulators, connect Kiro or claim browser acceptance.

## Why the hosted old PC says archive preview

The recorded protected deployment `dpl_HVoj76pqc5PpVnP2HM6ahdEakUqq`
(version `second-life-private-preview-dhj4xb1ux-ols-ols4.vercel.app`) is the
51-file Game Boy-only subset of scene commit `24c6cb3`. Its local deployment
receipt records matching remote source hashes, but not real-browser verification.

The subset's `machine-catalog.js` imports only RGBDS and binjgb. DOS, C64, NES,
Atari 2600, Atari 800 and ZX Spectrum are deliberately `live:false` models with
source-note storage only. Its `room.js` `blankScreen()` chooses `ARCHIVE PREVIEW`
for every such model. Selecting the IBM-compatible PC therefore cannot start
DOS in that deployment. This is a packaging boundary, not evidence of a broken
v86 boot. Simply setting the flag to true would not supply missing assets.

That subset also removes the Kiro UI modules and all backend/account routes.
The modern screen is a real native HTML source editor with local project storage
and the optional first-creation guide. It is not an emulated modern OS, a hosted
Kiro IDE or an active Kiro service.

## What the full private source actually runs

`src/machine-catalog.js` registers real compiler/runtime adapters for seven lanes:

- Game Boy: RGBDS WASM to .GB, executed by binjgb WASM.
- DOS PC: NASM in v86 + FreeDOS to .COM, executed by v86 + FreeDOS.
- NES: ca65/ld65 WASM to NTSC mapper-0 .NES, executed by JSNES.
- C64: ca65/ld65 to focused SYS2061 .PRG, executed by chips WASM with Open ROMs.
- Atari 2600: ca65/ld65 to unbanked NTSC 4 KiB .A26, executed by 6502.ts.
- ZX Spectrum: explicitly limited Z80 assembler to .SNA, executed by a real Z80
  core and focused ROM-free 48K hardware implementation.
- Atari 800: ca65/ld65 to .XEX, executed by real 6502 and focused ROM-free ANTIC
  E/F, GTIA and PIA hardware. No OS/BASIC or general software compatibility.

The full `room.js` routes source through these compilers, sends native bytes to
the selected adapter and displays its actual frames on the vintage screen.
These are development lanes, not complete general-purpose computers with every
original application or peripheral. See `MACHINE-REGISTRY.md` for exact limits.

The modern screen remains the source workbench in this full build. Its optional
**Your Kiro** panel can prepare reviewed Build/Learn requests and apply approved
source through the real browser compiler. This is a separate Linux loopback
service using an isolated profile and official CLI, not a static-hosting feature.
`serve.py` has no Kiro API. `serve_kiro.py`, bubblewrap, account sign-in and live
usage/safety negotiation are required. Real own-account login-to-chat acceptance
has not passed; deterministic fake-ACP tests do not establish that it works.

## Correction in this branch

- Unavailable screens now say **NOT INCLUDED** with an explicit missing-runtime
  reason, and selector/status text says **Not in this build**.
- Such a screen has a **Use Nintendo Game Boy** action when that lane is present
  (otherwise the first actually wired available lane). The action uses the normal
  save/cancel machine switch, preserving unsaved notes unless discarded explicitly.
- The action is mirrored in vintage transport controls and is hidden for available
  machines. Hidden state is mirrored alongside disabled state and text.
- The screen header claims real emulation only when a runtime is running or paused.
- DOS selection names v86 + FreeDOS rather than the obsolete DOSBox label.

All runtime flags, compilers, emulators, firmware, account policies and hosted
files remain unchanged. The deployed preview has not received this correction.
If preparing a new reduced preview, port these application/HTML changes together;
the old sanitizing scripts do not automatically preserve new controls.

## Actual next step toward the requested product

For account-free local testing, preserve the complete private checkout and run
`python3 serve.py --port 8779` from this directory. Open the loopback URL on that
same computer, select a shelf machine, choose **Build & run**, then focus the
vintage screen/keyboard. Save and switch and export/reimport must be checked on
real desktop and phone browsers. Offline CPU/compiler tests do not replace this.

For a fuller hosted experience, first clear the applicable distribution gates
in `RELEASE-COMPLIANCE.md`, then package the selected actual assets and verify
that exact deployment in the browser. Do not upload denied firmware content or
bypass deployment protection. No upload/deployment is performed by this branch.

Kiro needs a separately accepted real own-account end-to-end flow. A hosted,
multi-user version also needs the tenant isolation and account lifecycle work
listed in `KIRO-PRIVATE.md`. Do not expose the loopback helper publicly or use a
developer's account as a shared service account. No paid request or authentication
retry was attempted here.
