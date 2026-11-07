# Design

Assistant-authored, 6 November 2026. The isolated service is not a hosted backend.

The browser calls the existing narrow private text endpoint after pairing. The
service launches official Kiro V3 ACP with CLI-owned authentication, negotiates the
usage extension, selects the fixed no-tool agent through session metadata and
requires acknowledgement of safety configuration. Missing options fail closed.
No model is selected through an invented provider API.

The browser takes an immutable local project/revision snapshot. A pure request
builder includes target limitations and only explicitly selected context. Build
responses parse into format/machineId/summary/source; project validation supplies
the ASCII and 32 KiB source boundary. No response can call a host or emulator API.
The local user approval handler applies source through RoomController, then may
stop and restart the existing browser compiler/emulator with a fresh race check.
Learn returns plain feedback without entering this proposal pipeline.

The account setup page remains responsible for user-completed sign-in. Tokens and
project snapshots stay in tab memory. No external storage or source telemetry is
added. The existing browser project store retains its explicit Save behavior.

Remaining risks: genuine V3 account/mode/config/usage compatibility is unverified;
usage may lag; generated source may be wrong; shared OS/browser malware is outside
this boundary; this version is single-owner only; real browser and mobile layout,
sign-in expiry/revocation and complete live generation require acceptance tests.
