# SECOND LIFE private checkpoint

Five genuine browser-local development targets are included: DOS PC, Game Boy, NES, a focused Commodore 64 machine-code lane, and Atari 2600 NTSC 4 KiB homebrew. Atari 800 is still a display-only preview. This is not a public deployment or competition submission.

## Run the room

1. Extract the whole archive and keep its sibling folders together.
2. Open a terminal in `vintage-workbench-ui`.
3. Run `python3 serve.py --port 8779`.
4. On that same computer open `http://127.0.0.1:8779/`.

The helper serves static assets only. Building and emulation happen in the browser. Use a modern browser with WebAssembly SIMD and module Workers. The room needs WebGL; the flat screen/editor are intended as a fallback.

Read `vintage-workbench-ui/MANUAL-TESTING.md` for the browser acceptance checklist. Real browser/WebGL/mobile acceptance remains unverified in this checkpoint. Node-hosted CPU/compiler evidence is included and clearly labelled.

## Optional private Kiro page

The account-free room works without Kiro. Optional own-account text chat has separate Linux-only setup in `vintage-workbench-ui/KIRO-PRIVATE.md`. It requires the official Kiro CLI, bubblewrap and an isolated profile. Live login/chat remains unverified. Do not expose that helper publicly or reuse an existing credentials directory as its profile.

## Source and evidence

- `vintage-workbench-ui/MACHINE-REGISTRY.md`: exact target support, formats, firmware and limits.
- `vintage-workbench-ui/BROWSER-*.md`: toolchain/runtime evidence and notices.
- `vintage-workbench-ui/artifacts/combined-private/`: current offline integration results.
- `vintage-workbench-ui/artifacts/browser-c64/`: actual C64 framebuffer captures and reproducible core-build/firmware evidence.
- `MANIFEST.json`: SHA-256 of tracked source files, excluding itself.
- `CHECKPOINT.txt`: the exact local commit packaged in this archive.

Historical native DOS proofs are retained for provenance, not used by the browser product. Run `serve.py`, not the historical `server.py`. No credentials or signed-in profile is included. The current Atari core uses pinned MIT 6502.ts. Public redistribution still needs a combined-licence review of the complete application; this change does not relicense other components or historical Javatari commits. See BROWSER-ATARI2600.md.
