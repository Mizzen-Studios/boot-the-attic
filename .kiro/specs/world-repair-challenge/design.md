# Design

Pure Kiro-assisted core: deterministic uint32 seed → randomized iterative DFS tree over 7×5 logical cells on odd coordinates in the bounded world grid. Farthest endpoints define start/exit, three distinct other nodes hold signals, and one corridor on their path is closed. Reopening that corridor always restores a playable tree; other one-wall repairs are also accepted. A spanning-tree walk is below the 256-attempt route limit. Regenerate the baseline from the seed before assessing edits; the seed/id is not a cryptographic commitment.

The view stages a read-only grid plus a complete textual map. A consumed-once Use callback applies the map through existing Foundry history/invalidation. The current player drawing is retained. Existing map painting and Test map record the learner's route.

An optional observer on the existing native proof view reports accepted results only after generation, abort, revision and availability guards. The production path remains Worker compilation/replay followed by result validation. The repair view additionally binds current map, drawing, route and revision to the active challenge, requires the one-wall rule, a matched NES result, every ordered checkpoint, zero remaining signals and native victory. Clearing sends null. Observer failures cannot break the proof lifecycle.

No receipt importer can award completion. The observer is an internal capability, not a security boundary against arbitrary same-origin script. The result is unsigned, session-local evidence for one route. Generic capsules preserve world/drawing/route but not a repair award. Unrelated source documents and live sessions remain separate from captured Foundry inputs.
