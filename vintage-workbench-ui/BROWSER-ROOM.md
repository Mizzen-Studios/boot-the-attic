# Combined browser-local workroom

Start with the [judge/reviewer guide](../JUDGE-START-HERE.md) for a short demo,
current capabilities and the boundary between offline evidence and acceptance.
This is a private checkpoint, not a public release or competition submission.

## Run locally

From this directory run `python3 serve.py --port 8779` and open
http://127.0.0.1:8779/ on the same computer. This serves static files only.
All seven compiler/runtime lanes execute on the browser device. The optional
own-account Kiro helper is separate and is not needed for local examples/lessons.

Keep the complete `src/` tree, including vendor sources and notices. Static web
hosting would distribute those components too; hosting is not release clearance.
Use `serve.py`, not the historical DOSBox/GNU `server.py`. Current DOS execution
and NASM compilation both use v86 + FreeDOS, not DOSBox or js-dos.

## Current machine scope

- DOS: native COM/MZ execution, NASM builds, shell/file sets, protected FAT12/FAT16
  disks, bounded read-only ISO and explicit machine states.
- Game Boy: RGBDS assembly to native GB and actual binjgb output. NES: ca65/ld65
  NROM builds and selected mapper imports through JSNES; MMC3 timing is approximate.
- C64: chips PAL homebrew with replacement firmware, plus optional ROM-free VICE
  PAL/NTSC with entitled local firmware. PRG, disk, tape and cartridge imports
  have distinct limits. Opt-in writable D64/export, selected T64 PRG launch and
  supported paused .slvice snapshots are now available; this is not full compatibility.
- Atari 800: the mature Atari800 core with replacement OS/BASIC, segmented XEX,
  protected ATR disks and opt-in POKEY. The earlier focused MIT implementation
  is historical, not the production runtime.
- Atari 2600: NTSC 4 KiB source builds through ca65/ld65 and 6502.ts, plus explicit native 2K/4K/F8/F6/F4 .A26 imports without RAM. Choose the cartridge author's board before import; source builds remain independent. See ATARI2600-CARTRIDGES.md.
- Spectrum 48K: strict Z80 assembler subset, SNA/Z80 imports, optional entitled
  local firmware, keyboard/Kempston and opt-in beeper; no bundled Sinclair ROM.

The [machine registry](MACHINE-REGISTRY.md) gives exact limits and per-target
source, licence and verification links. Source projects are not floppy images,
cartridges or emulator states. Imported original media remain separate from
writable runtime copies; downloads and saved local copies are explicit.
Keyboard/touch controls release on focus loss, pause, stop and hidden pages.

## Verification boundary

The [T64/fallback integration](T64-FALLBACK-INTEGRATION.md) records the latest
combined configured-host offline run: 825/825 Node tests and companion checks.
It exercises real bundled compilers/emulators, Three geometry and DOM-double
workflows, not actual browser/WebGL/mobile acceptance. Its exact flags, source
commit and three excluded browser scripts are retained with the evidence.

Use [MANUAL-TESTING.md](MANUAL-TESTING.md) for remaining browser/device checks.
Earlier Chromium launch failures are not browser passes. The reconstructed
fallback has deterministic tests but still needs actual CSS, pointer and device
verification. Live Kiro, broader software compatibility, default-host reliability
and public-release provenance/licensing remain separate open gates.

Historical reports, runtime probes and Kiro receipts are preserved, with their
original dates and scope. No paid call, deployment or submission was performed
by this documentation reconciliation.
