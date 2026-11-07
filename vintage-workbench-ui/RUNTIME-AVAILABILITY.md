# Runtime availability

The full private product registers seven browser-local compiler/runtime lanes.
The machine registry and each emulator's documentation define their supported
formats and limits; a shelf model by itself is not an installed emulator.

A reduced build can leave a lane unavailable. In that case the screen says
`NOT INCLUDED`, its controls say `Not in this build`, and build/native import
remain disabled. An available lane offers an explicit return action, preferring
Game Boy when its compiler and runtime are wired. The action uses the normal
`requestMachine` flow, including unsaved-source and writable-media protections.
It never silently discards notes or starts a program. The mirrored physical
controls preserve the real button's hidden and disabled state.

The screen header says `READY TO BUILD` while idle, and `REAL EMULATION` only
while a runtime is running or paused. DOS is identified as v86 + FreeDOS.

This incorporates the useful UI changes from historical
`fix-runtime-availability` (`a86295cc38b1727d975b88479208d85176bff8b1`)
without reinstating that branch's obsolete reduced-preview descriptions or
earlier emulator limits. Its historical tests and deployment records remain
available in Git history, not presented as current acceptance evidence.

Verification in the main consolidation checkout: 149 deterministic Room UI
cases and the physical-surface suite pass, including save/cancel return and
mirrored controls. These are offline checks, not a real-browser/device claim.
