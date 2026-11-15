# Design and trust boundary

`world-challenge.mjs` is a dependency-light immutable data format. `createWorldChallenge`, `serializeWorldChallenge`, `parseWorldChallenge` and `summarizeWorldChallenge` share strict validation. The summary is reference simulation, never native evidence. File fields are exactly format/version/title/world/pixels/route. There is no source, cartridge, hash or observation field.

`world-challenge-view.mjs` owns title/export/file-input/review controls. A generation token plus source revision, availability and route-change invalidation bind asynchronous reads to current user intent. File reading does not call restore. Explicit restore consumes the stage before calling the host; partial failures are reported without claiming nothing changed. Focus returns to a visible control on explicit cancel/restore, not external navigation.

World Foundry integrates the map and sprite histories and restores the recorded simulation through `world-playtest-view`. Postconditions compare the accepted map, pixels and route. Native proof is invalidated before restoration, even when the drawing is unchanged. The existing production native pipeline freshly regenerates source, compiles pinned ca65/ld65, executes JSNES checkpoints and checks identities only after the learner requests verification.

An unsigned historical receipt or self-consistent JSON is not independently verified proof. The existing playback helper assumes a current trusted production-Worker result supplied by the proof view; capsule data cannot reach that path. Adding a separate expected-input argument alone would not authenticate arbitrary imported ROM/observations. No arbitrary proof-import path is added here.

Limits: one bounded screen, no arbitrary game port, no remote collaboration/server, no route undo, no physical-console certification. Title validation permits 80 Unicode code points; HTML maxLength is 160 UTF-16 units to avoid incorrectly excluding astral characters, so the precise limit is checked at export.
