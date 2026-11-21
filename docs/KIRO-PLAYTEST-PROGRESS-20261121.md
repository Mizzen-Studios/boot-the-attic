# Kiro-guided NES playtest checkpoint

Base: `2bd74e2`. A named Kiro CLI specialist proposed a state-derived pickup count and a short verify-next cue. Native delegation emitted pending, in-progress and completed events. Proposal SHA-256: `dbfffeb8a39bf642318e23e3d0de9a9119e619f2c294af37a546752ba23775b7`. This was a source-only implementation proposal, not a claimed Kiro test or deployment run.

Integration reused the existing live status rather than adding the proposed second progress node. The count uses the actual playtest state; the next action appears only after an attempted move. Blocked attempts still count, restarting clears the hint, and stopping does not show stale counts. The independent tests extend the existing fixture rather than duplicating its browser shim.

## Independent verification

- Focused Node checks: 57 passed, including the native judge replay, blocked and successful attempts, reset and stop. Release documentation: 7 passed.
- Fresh local Chrome 157, desktop 1440×900 and emulated portrait 390×844, with 3D intentionally disabled for these two runs: selected NES, opened the real Start here flow, painted the two cells, recorded four moves with the visible controls, and observed one pickup with two remaining. Native replay measured floor `$00` at attempt 4, frame 92, while the cartridge retained signal `$02`. The challenge downloaded without proof. Import staged it, explicit replacement cleared the old proof, re-verification passed, and the verified cartridge started running. No uncaught page errors recorded.
- An independent fresh desktop Chrome run at 1024×720 began in the local 3D workroom, opened **Full workspace**, and completed the same flow without uncaught page errors. A separate 1440×900 software-WebGL run without Full workspace reached native memory measurement and downloaded the challenge, but exceeded its 240-second test limit before reopening and playing. That is not an application failure diagnosis or a performance claim for hardware-accelerated browsers.
- The browser drove visible controls programmatically, not via a human learner. These checks were local, not hosted or from a physical phone, and do not establish learning effectiveness, screen-reader compatibility, or release eligibility.

## Delegated browser walkthrough

On November 21, Olly delegated the hands-on pass. The hosted URL redirected the test browser to Vercel sign-in. No access settings were changed. The served local application tree was byte-identical to protected preview source `23bea71` (Git tree for `vintage-workbench-ui/src`: `23a301ddb8f072ce2c7a893aa796bd6668023d04`).

Fresh Chrome desktop (1024×720, software WebGL, Full workspace) accepted 24 hit-tested mouse activations. Chrome portrait (390×844, emulated touch, flat fallback) accepted 19 hit-tested taps. Both painted the two pixels, recorded one collected and two remaining, rejected a wrong prediction then confirmed native RAM `$00` versus cartridge `$02`, saved and reimported without preserving verification, verified again, and started the verified NES cartridge. No uncaught page errors were observed. Select values and the local file chooser were driven by the test harness. Neither run proves the hosted sign-in journey, real-phone behavior, or audience performance.
