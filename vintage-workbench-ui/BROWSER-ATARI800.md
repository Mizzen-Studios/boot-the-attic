# ROM-free Atari 800 native homebrew

This remains a focused seventh homebrew lane, not a complete Atari 800. The latest ANTIC expansion adds all fourteen standard text/bitmap modes with narrow/normal playfields; see [implementation and full-machine next steps](ATARI800-ANTIC-COMPATIBILITY.md). It compiles unchanged single-file ca65 6502 assembly with the already-vendored, hash-checked ca65/ld65 WASM binaries. Native Atari DOS `.XEX` exports contain RAM machine code and RUNAD records. The source and runtime execute locally; no remote compiler, Atari OS, BASIC ROM, commercial game or replacement firmware is supplied.

## Actual supported hardware

- Pinned MIT 6502.ts cycle-stepped CPU, including real instructions, bus accesses, flags and stack. The separate `vendor/6502ts/cpu.mjs` is bundled from the existing unchanged, provenance-checked upstream source, without TIA/RIOT, RNG, event packages or test ROMs.
- 48 KiB RAM, direct native XEX RUNAD entry, NTSC 262 scanlines at approximately 59.92 Hz.
- ANTIC modes 2–7 use user-defined RAM character sets, including mode-3 descenders, mode-4/5 multicolour tiles and mode-6/7 per-character colours. CHBASE alignment and CHACTL blank/inverse/reflection are implemented. No OS font is included.
- Bitmap modes 8–F, narrow/normal playfield widths and per-mode row repetition/byte stride. Screen and character-name bytes are cached once per mode line; glyph rows are fetched each scanline.
- Blank instructions, LMS, scanline-consuming JMP, persistent JVB target, live DLIST pointer, VCOUNT, WSYNC and the 1 KiB display-list / 4 KiB memory-scan address wraps.
- GTIA playfield/background colour registers; ANTIC F uses COLPF2 hue and COLPF1 foreground luminance. An original mathematical NTSC palette approximation, not a copied ROM or palette file.
- Active-low PIA joystick 0 arrows, GTIA trigger 0 on Space, console START on Enter. Input releases on pause, stop, focus loss and hidden pages.
- A 384×240 border-inclusive framebuffer, displayed at 4:3 on its own physical CRT texture and in accessible flat view. The distinct tan Atari 800 desk/shelf case and keyboard are integrated with the artist’s revised portrait workstation layout; see [ATARI800-PORTRAIT-INTEGRATION.md](ATARI800-PORTRAIT-INTEGRATION.md).

This is **not a general Atari 800 emulator**. No Atari OS/BASIC services, wide playfields, suspended display-list DMA, active-mode DMACTL width changes, player-missile sprites/collisions, GTIA special modes, DLI/VBI/IRQ, scrolling, POKEY sound/timers/keyboard/serial, disks or cartridges. Unsupported registers and missing ROM accesses fail visibly rather than falling back to a fake display. ANTIC refresh/DMA stealing and WSYNC timing are approximations, not cycle-accurate video contention. Fetches/register effects are scanline-level, with no mid-scanline raster history, precise bus arbitration or abnormal DMA/display-enable behavior. Select narrow/normal width before display, during a blank instruction or during Vblank; changing width in an active mode line fails visibly. Colour is not calibrated composite output. External-emulator/physical-Atari compatibility and browser/mobile rendering are unverified.

## Native workflow

Select Atari 800 and build **Beacon Pond**, an original assistant-authored sample. Wait a few initialization frames. Arrows move the small gold beacon; Space changes its colour and Enter recentres it. Stop, change both `lda #$2e` instructions to `lda #$4e`, rebuild and compare output. Export the XEX and reimport it using Run imported file. Source save/load is a separate project document; export returns the exact original compiled/imported binary, not current RAM or a save state.

The strict import lane accepts one payload beginning at `$2000` and ending no later than `$BFFF`, plus one RUNAD record at `$02E0–$02E1` pointing inside that payload. It rejects INITAD, overlapping/multiple payloads, invalid lengths, out-of-range entries and ROM/I/O loads. Optional native `$FFFF` separators are accepted. Compiler CODE begins at `$2000`; ZEROPAGE allocates `$80–$FF`; optional RODATA, DATA and BSS fit in RAM. BSS reserves addresses, is not serialized and must be initialized by programs for external hardware use. No includes, linker runtime libraries or source rewriting. Source diagnostics preserve user line numbers.

The additional `src/examples/antic-field-guide.asm` is an original mixed-mode example using only a geometric RAM font. Paste it into the Atari source editor, build and run; edit its glyph bytes to change the character-mode output. `artifacts/atari800-antic/ANTIC.XEX` is its native export. This does not replace Beacon Pond or change saved projects.

## Offline and lifecycle boundary

All production imports and WASM assets are local same-origin static files. After assets are available, there are no external-network dependencies. A loopback static server works with internet disconnected. This is not a service-worker/PWA cache: an offline reload of a remote website still requires cached assets or the local static server. Tests deny network fetch for the core and feed compiler WASMs from local files.

Every compile uses a disposable Worker with abort/timeout; execution uses a separate disposable module Worker. Frame batches are bounded to 1–3 and one in flight. Startup/frame watchdogs stop hung workers. Late results cannot revive a stopped/replaced session.

## Provenance and rebuild

6502.ts commit `9c59f7d01e316a290480dd432a41cbab4e0238a9` / version 1.1.4, MIT, is already in `vendor/6502ts/upstream`. The original licence, source hashes and Git blobs remain unchanged. `native/atari800/build-core.mjs` verifies every file in the existing provenance manifest, builds only `cpu-entry.ts` with pinned esbuild 0.28.2 and emits `cpu-build-inputs.json`. No new upstream dependencies were downloaded or installed. Rebuild from the UI directory using an existing exact esbuild installation:

```
ESBUILD_MODULE=/absolute/path/to/esbuild node native/atari800/build-core.mjs
```

The resulting CPU bundle retains the complete MIT notice. Existing cc65 and combined-workbench licence obligations remain; this does not make the whole bundle permissive-only or establish public-release clearance.

## Evidence

`tests/test_atari800_antic.mjs`, `test_atari800_compiler.mjs`, `test_atari800_hardware.mjs`, `test_browser_atari800.mjs` and `test_atari800_workers.mjs` cover genuine WASM output, CPU/rendering/input/address-wrap semantics, unsupported feature rejection, offline execution, adapter lifecycle, production workers, edits and export/reimport. Room tests cover selectors, source/native workflow, physical texture geometry and 4:3 display using DOM/renderer doubles.

`artifacts/browser-atari800/worker-results.json` records native binary and pixel hashes. The PNGs are exact CPU-generated framebuffer captures under Node, **not browser screenshots**. No WebGL/real Worker-CSP/mobile acceptance is claimed: browser startup remains blocked in this execution environment. Nothing in this checkpoint was deployed, publicly submitted or purchased.

The latest `artifacts/atari800-antic/` evidence covers all modes and RAM-font source edits through production Workers hosted by Node. PNG chunks now use the correct CRC-32 polynomial and are checked independently with Node zlib; the initial/moved/edited Beacon PNGs were regenerated to fix their prior invalid CRCs.

### Historical clean-checkout regression

The complete executable checkpoint `e1bbcdb` passed 190 Node tests across 39 files in a fresh detached worktree, with zero failures and zero skips (including the optional real Game Boy ROM case). This covers all seven compiler/runtime lanes and 73 room UI cases / 4,010 genuine Three geometry assertions. Product routes, DOS static dependencies and the deterministic v86 CSP patch also pass. CPU-only source rebuild reproduces the committed bundle and input graph exactly. See `artifacts/browser-atari800/verification.json` and the clean test logs. These results remain Node/static evidence, not real-browser acceptance.
