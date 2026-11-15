# SECOND LIFE private checkpoint

**Private review. Not publicly released or submitted.** SECOND LIFE is a browser-local workroom. You change an original drawing or map, or a licensed source, compile native programs, see real emulator output and keep editable work.

For reviewers, the [judge guide](JUDGE-START-HERE.md) has one complete route: draw a sprite, test a NES quest route, verify it on a real compiled cartridge and play those exact bytes.

## Run it

1. From the repository root run `python3 vintage-workbench-ui/serve.py --port 8779`.
2. Open http://127.0.0.1:8779/room.html on the same computer. Keep the complete source, vendor and licence tree.
3. Use a modern browser with WebAssembly SIMD and module Workers. The 3D room needs WebGL; a flat editor and screen fallback exists.

Save or export work before switching machines or resetting.

## First choices

The first rail button, **Start here**, offers:

- **Draw a game**: opens Game Foundry.
- **Remix SNEK**: selects the pinned licensed NES source only. A separate **Open guided remix copy** or **Open editable copy** step is required.
- **Explore Game Boy source**: the eight-step native export and reimport lesson.

**Learning** and own-account private Linux **Your Kiro** remain. The static protected preview does not sign in to or run Kiro, and native compilation needs no Kiro account.

## What this does not claim

- Seven supported lanes are not seven complete emulators; see the [machine registry](vintage-workbench-ui/MACHINE-REGISTRY.md).
- The verified route is one route on one NES cartridge, not all routes or physical hardware.
- Hosted UX acceptance is pending. No user research, assistive-technology, physical-mobile or physical-hardware result is claimed.
- Development Kiro sessions are external tooling records, not live tutoring proof. See [Kiro provenance](KIRO-PROVENANCE.md).

## Records

[Release readiness](RELEASE-READINESS.md), [Start here report](docs/START-HERE-20261115.md), [publication review](docs/START-HERE-PUBLICATION-REVIEW-20261115.md), [challenge capsule](docs/KIRO-CHALLENGE-CAPSULE-20261115.md), [challenge preview](docs/CHALLENGE-PREVIEW-20261115.md), [world playback](WORLD-PLAYBACK-INTEGRATION-20261113.md) and [milestone history](README.md#milestone-history). Older reports describe their own checkpoints, not the current state.
