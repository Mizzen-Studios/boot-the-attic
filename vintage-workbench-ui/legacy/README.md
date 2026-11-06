# Historical native prototype documentation

This document records the superseded native-server prototype. It does not describe the browser-local product. Use ../BROWSER-ROOM.md and ../serve.py instead. Original file paths below are relative to vintage-workbench-ui.

# SECOND LIFE: private vintage machine workbench

A recovered, working **local prototype**, with a Kiro-authored web interface and a real source-to-binary execution path:

**8086 assembly → GNU assembler/linker → DOS .COM → actual DOSBox execution → captured output + downloadable binary.**

This is not a prewritten animation or a Python CPU interpreter. DOSBox executes the emitted machine code. The original `/` engineering interface displays captured DOS file output. The new `/room.html` workroom uses actual live DOSBox SDL frames and keyboard events.

## New 3D workroom (local slice, browser QA pending)

Open **http://127.0.0.1:8765/room.html** after starting the same private server. The existing `/` interface remains available unchanged.

- Genuine bundled Three.js scene: desk, CRT, laptop, lamp, books, disk box and selectable computer shelf. Camera moves between desk and overview, with reduced-motion support.
- Actual DOSBox SDL framebuffer copied onto the CRT's texture and an enlarged accessible screen. This is not scripted terminal output or a fake animation. Explicit keyboard focus, Escape release, touch keys, pause, stop and a 120-second session limit.
- Source is compiled to a real 8086 `.COM` before live execution. Downloads verify the binary SHA-256 and are disabled when source differs from the compiled version.
- Per-machine source documents, strict import validation, local browser project disks, JSON exports, and save/discard/cancel before switching. Saves verify browser storage before switching. A cancelled or failed save leaves the current project intact; late saves/imports/connections cannot overwrite newer work.
- C64 and Atari shelf models are explicitly **archive previews only**. Neither target has an installed runtime, compiler, firmware, or native export. Their source notes can be saved, but no capability is invented.
- Zooming out keeps DOS running. Switching or loading another project stops the active emulator. Cancel retains the existing machine/session. Project documents do not contain emulator RAM or actual floppy images.
- Project disks are tied to the browser's local origin. Export them before clearing browser data or changing computers/ports. No credentials are stored in browser storage.

The 3D scene, controller, backend integration and tests are assistant-authored. `project-state.js` began as a real Kiro development response, recovered from malformed outer JSON and explicitly hardened by the assistant. See `artifacts/kiro-disk-authorship/recovery.json`; the original response and failed receipt are preserved. No additional inference was made to recover it. The third request's preflight recorded KIRO FREE, overages disabled and no add-on credits; a post-request credit delta was not recorded, so its usage is unknown.

Current verification: 26 Python backend/emulator/route tests, 19 DOM-double room integration tests, 117 controller assertions, 8 project-state suites, 232 scene/math assertions, and 35 original frontend assertions. **None is a browser screenshot or WebGL render pass.** Chromium still fails creating a local process socket in this environment. A real desktop/touch browser pass and visual review are required before claiming the room is visually verified.

The local worktree uses an existing verified DOSBox dependency symlink outside this repository. A portable bundle must install the official DOSBox package or reproduce the documented verified vendor layout. Bundled Three.js is 0.160.1 (MIT); its license ships with the source. No C64/Atari ROMs are included.

## What works in the original engineering interface

- Two-pane source editor and DOS output view.
- Explicit Build & run with one printable ASCII input character.
- Actual compiler diagnostics, bounded runaway execution, source/binary SHA-256, binary size, build ID, elapsed time, and authenticated COM download.
- Edit the banner and rebuild to observe different actual output and a changed executable.
- Build/Learn tabs. Learn provides clearly labelled local guidance and never edits the program or claims a live Kiro answer.
- Source survives mode switches, errors, disconnect and reconnect within the current page. Reloading the page loses unsaved source: there is deliberately no browser persistence.
- Failed builds preserve the previous successful output. Changed source or input marks that output stale. Late results from a disconnected session are ignored.
- A historical Kiro authorship receipt with original generated-file hashes, explicitly distinguished from current edited source.

## Run privately

Keep the three sibling directories together:

```
vintage-workbench-ui/
vintage-dos-proof/
kiroween-acp-bridge/
```

Requirements: Linux, Python 3.11+, GNU binutils at `/usr/bin/as` and `/usr/bin/ld`, libseccomp, and DOSBox. The existing development installation uses verified official Debian DOSBox 0.74-3 packages under `vintage-dos-proof/vendor/dosbox/`. The source bundle intentionally excludes third-party emulator binaries. Use the official distribution package at `/usr/bin/dosbox`, or reproduce the documented verified local layout. No installer runs automatically.

From `vintage-workbench-ui`:

```
python3 server.py --port 8765
```

On that same computer, open `http://127.0.0.1:8765/room.html` for the 3D workroom, or `http://127.0.0.1:8765` for the original engineering interface. Paste the local control token from `vintage-workbench-ui/.connection-token` into the connection field. The token is not a Kiro credential. Do not share it or expose the port through a tunnel.

The server binds only loopback and prints the token file location, never the token. The browser holds it only in page memory. Direct SIGINT and SIGTERM remove the file; abrupt process/tool termination may leave a stale token file, and the next launch replaces it. Token files are excluded from source control and the bundle.

## Verification

Current recorded checks:

- 76 bridge/policy tests, including assistant-added fail-closed credit-accounting cases.
- 26 local backend/emulator/route integration tests (including live HTTP framebuffer and keyboard coverage), including actual DOSBox execution, changed source, repeated builds, compiler failure, 386 rejection, runaway timeout/reaping, authentication, Host/Origin restrictions, concurrency, downloads and normal signal cleanup.
- 35 deterministic frontend behavior assertions using DOM test doubles and the actual frontend script. These cover reconnect/source preservation, mode and hint behavior, duplicate requests, stale output, failed builds, restore cancellation, late responses, downloads, authorization and non-JSON errors.
- JavaScript syntax check.
- Separately recovered baseline and edited COM programs each passed **95 of 95 printable-ASCII cases** in genuine DOSBox. Their rebuilt bytes match the saved originals.

Commands:

```
python3 -m unittest discover -s tests -v
node --check src/app.js
node tests/test_frontend.cjs
node tests/test_room_ui.cjs
node tests/test_room_controller.cjs
node tests/test_room_scene.cjs
node --test tests/test_project_state.cjs
cd ../kiroween-acp-bridge
python3 -m unittest discover -s tests -v
```

See `artifacts/RECOVERY-STATUS.json` and saved test logs for the final record. Frontend assertions are not browser rendering tests.

**Browser/visual verification is blocked in this execution environment.** Installed Chromium cannot create its required local process socket, including after a permitted escalation retry. The separate cloud browser cannot reach this executor's loopback service. No screenshot, responsive-layout pass, or end-to-end browser pass is claimed. The next visual test must run in an authorized environment where browser and server share reachable loopback networking.

## Honest Kiro authorship

Kiro CLI v3 made two recorded, authorized, text-only development requests using free credits:

1. Policy layer and tests: observed 3987.45 → 3986.12 remaining free credits (1.33).
2. HTML, JavaScript and CSS frontend: observed 3986.12 → 3983.97 (2.15).

Both runs verified `KIRO FREE`, disabled overages and no purchased add-on credits before inference, and confirmed Autopilot off, memory reflection off and content collection disabled for the session. Both had zero tool events/approvals. Observed combined delta for those first two requests is 3.48 free credits; usage reporting may lag. These are historical snapshots, not a current entitlement promise.

Original prompts, responses, hashes and receipts are preserved. The policy and UI needed assistant corrections, all disclosed with original/current hashes. The DOS proof, offline bridge, local build service, integration tests, hardening, documentation and packaging are assistant-authored. Do not describe the entire app as exclusively written by Kiro.

- UI originals: `artifacts/kiro-ui-authorship/`
- UI integration changes: `artifacts/assistant-integration.json`
- Policy originals and fixes: `../kiroween-acp-bridge/evidence/`

There is **no live Kiro model endpoint** in this web interface. Local hints are not model output. `request_kiro_ui.py` is a one-shot development harness, refuses an accidental repeated request, and requires the original separately managed Kiro account environment. It is not part of the server and is not needed to use the editor/build flow.

## Security and current limits

- Trusted local source only. **Not a hostile-code or filesystem sandbox.** Do not expose this service publicly or run unknown programs.
- Fixed assembler/linker/emulator commands, no arbitrary shell or path API.
- A narrow source directive allowlist rejects includes, macros and host-file directives; this intentionally supports a limited 8086 assembly subset.
- Compiler and emulator children run with bounded resources/time, a minimal environment, closed inherited descriptors and the existing fail-closed network filter.
- DOSBox mounts only a fresh temporary drive, then enters secure mode. There is no host network from the build child.
- API bearer authentication, exact loopback Host/Origin, no CORS, restrictive CSP and exact static routes.
- The last 32 compiled artifacts are held in server memory. A failed emulator run may still have produced a real binary; the UI only exposes successful-run downloads.
- DOSBox is configured as a 386-compatible machine executing instructions constrained to the 8086 architecture. This is not cycle-accurate physical 8086 hardware verification.
- C64/Atari execution, high-level C compilation, live Kiro tutoring, account pairing, arbitrary legacy projects and hosted judge access are not implemented. The new room provides DOS-only framebuffer video and keyboard input; it does not provide audio or emulator snapshots.
- Nothing has been pushed, publicly deployed, submitted, purchased or upgraded.
