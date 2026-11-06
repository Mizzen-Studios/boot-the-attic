# Private manual acceptance checklist

This is a development checkpoint, not a deployment or submission. Automated evidence uses real CPU/compiler implementations under Node plus application/scene test doubles. Actual browser rendering, mobile input and physical cartridge/PC hardware remain acceptance gates.

## Start

1. Extract the complete preview folder, keeping all vendor files and licence notices.
2. From that folder run `python3 serve.py --port 8779`.
3. On the same computer open `http://127.0.0.1:8779/`. Use that exact address, not `file://` or `localhost`.
4. Use a modern browser with WebAssembly SIMD, module Workers and Canvas2D. The room additionally uses WebGL. No account is needed to build or run a sample. The helper serves static assets only.

Record browser/version, operating system, viewport size, the checkpoint hash in CHECKPOINT.txt, and any console error. Do not include account tokens or unrelated browser information in a bug report.

## Build, play, change, export

- **Game Boy:** Build & run the default Ghost Garden. Enlarge screen, focus keyboard, move with arrows and change palette with Z. Stop, edit START_X, rebuild and confirm the sprite starts elsewhere. Export the .GB.
- **DOS PC:** Switch to IBM-compatible PC. Build & run the NASM example. Focus keyboard and type `a`: the real DOS program should calculate `ASCII = 0x61`. Stop, edit the banner, rebuild and verify the changed screen and binary hash. Export the .COM.
- **NES:** Switch to Nintendo NES and wait for Lantern Patrol source to load. Build & run. Arrows move the lantern; Z changes the star-field colour once per press. Stop, edit START_X, rebuild and confirm a changed initial position and binary hash. Export the .NES. This target supports NTSC iNES mapper 0 (NROM), not all NES cartridges.
- **Commodore 64:** Switch to Commodore 64 and load Firefly Field if you have older notes. Build & run; allow the replacement firmware to boot and execute the generated SYS loader. Arrows move the yellow hardware sprite, and Space/fire changes the background once per press. Stop, edit START_X, rebuild and confirm a changed position and hash. Export and reimport the .PRG. Only the documented $0801/SYS2061 machine-code format is supported; replacement BASIC is incomplete.
- For each native export, import that file, select **Run imported file**, and compare with the earlier output. Imported native files are independent of source documents and must not be labelled as newly compiled editor source.
- Introduce an assembly syntax error. Build must show a compiler diagnostic, not silently run a substitute sample. Restore the source and rebuild.

## Room and input

- Explore the shelf, select all six models and return to the desk. DOS, Game Boy, NES, C64 and Atari 2600 each need their own correctly proportioned live screen. Atari 800 must remain labelled a preview with no Build/run claim.
- Test keyboard focus, Escape release, Pause/Resume, Stop, and holding/releasing each touch button. Moving focus to the source editor must stop emulator key capture.
- Hide the tab during a build and during gameplay. It must pause when appropriate without a stuck held key. Return, resume and stop.
- Check a narrow viewport around 320 px, portrait orientation, browser zoom, keyboard-only navigation, visible focus and reduced-motion preferences. Check physical mobile touch separately; desktop resizing is not a mobile pass.
- Test without WebGL if your browser offers a normal supported way to do so. The flat emulator screen and editor should remain usable. Do not change system security settings for testing.

## Project safety

- Name and save a project, edit it, then switch machines. **Cancel** must retain source and the current runtime. **Save & switch** must preserve the edits. **Discard & switch** must restore the last clean source on return.
- Export a source project, reload the page, then load it from Project disks and import the exported document. Name, machine and source must survive. A source project does not store emulator RAM, cartridge save data or a real floppy image.
- While compilation is pending, Stop or switch machines. A late result must not start the old machine or replace the new screen.
- Import an invalid, oversized or wrong-machine native file. The current valid project/session must stay intact and an error must be shown.
- If you have a historical GNU AS DOS source project, load it. It must remain unchanged, show a compatibility warning and refuse the NASM build path. Replacing it with **Load NASM example** must require an explicit decision.

## Known limitations

Audio is muted. Live own-account Kiro acceptance, embedded 3D-screen chat, Atari 800 runtime, emulator snapshots, real disk images, broad cartridge mapper support and physical-device verification are unfinished. Project storage is local to this browser and address. Export copies before clearing browser data or moving computers/ports. No public hosting, deployment, push or competition submission is included.

## Optional private Kiro page

The ordinary static server remains account-free. Optional Linux-only setup is separately documented in KIRO-PRIVATE.md. It has not passed live login/chat acceptance and is not a hosted per-user service. Never paste a Kiro password or credential into a project or chat message. The local pairing token belongs only in the dedicated pairing field. No source/editor text is sent automatically; inspect and explicitly approve any text you choose to send. Disconnect keeps the isolated login saved, as explained by that interface. Do not use shared/public hosting for this private helper.

## Atari 2600 addition

Follow BROWSER-ATARI2600.md for manual compile, all-direction movement, fire, reset, export/reimport, source edit, 4:3 CRT, native import limits, project retention and mobile checks. The new Node results do not complete these browser checks. Review the complete application’s licences before public redistribution; the current Atari core uses pinned MIT source, while other components and historical commits retain their own obligations.

## Mobile renderer and shelf-only selection

Follow `MOBILE-RENDERING.md`. The normal 3D view uses physical shelf models rather than a bottom button strip. Keyboard focus reveals native selector buttons; failed 3D keeps the native selector visible. Exact failure details must persist across example loading and build/save status changes. Real Android browser testing remains required.
