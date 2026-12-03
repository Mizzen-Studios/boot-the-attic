# Boot the Attic

**Build, debug, and play on seven vintage machines from one browser workbench.**

[Open the workbench](https://boot-the-attic.vercel.app/room.html) · [Watch the 2-minute demo](https://youtu.be/Kr7mbQ8nSY8) · [Devpost entry](https://devpost.com/software/boot-the-attic)

A modern editor, seven different emulated machines, and interactive 3D circuit boards share one desk. Change a program, watch it run on the selected machine, then open the case to see the electronics it runs on. No installation or sign-in is needed for the core experience.

- **Try it:** go from a source edit to a running IBM PC program in the [judge quickstart](JUDGE-START-HERE.md).
- **How we used Kiro:** see [the specs, tested changes and evidence](JUDGE-START-HERE.md#kiro-evidence).
- **Kiro Crew bonus:** [Proof Before Merge](https://github.com/OlsOls4/proof-before-merge/tree/judge-v0.4.0) shows which CI jobs actually ran when a check was retried.
- **Release:** the [public runtime](/Mizzen-Studios/boot-the-attic/tree/4efad616f934787020aef8ffc325d94dc3dc0427) is fixed for judging. See [third-party notices and corresponding source](https://boot-the-attic.vercel.app/licences.html).

<details>
<summary>Archived development notes and private preview checkpoints</summary>

**Build games for seven vintage machines.**

[Open Boot the Attic](https://boot-the-attic.vercel.app/room.html) · [Third-party licences and source notices](https://boot-the-attic.vercel.app/licences.html)

The public workbench uses runtime commit `4efad616f934787020aef8ffc325d94dc3dc0427`. No sign-in is needed to use the workbench. The private checkpoints below are historical.

**Historical private review checkpoint · runtime 348e506. Not publicly released or submitted.** [Protected preview](https://second-life-private-preview-holkpo32b-ols-ols4.vercel.app/room.html)

Newest private preview app commit `348e5069e920833fea637b09c109f6aef0619b91`, deployment `dpl_FU52C3H4KFqAqMtXMWW6MvaiGwhW` (from deployment metadata), private, Vercel sign in required. These docs are staged separately; their text is not deployed and their commit is not the runtime. No public access, judge access, video or submission is claimed, and signed-out access is not available.

**Evidence for `348e506`.** 235 focused Node checks and 14 Python checks passed, and local Chrome ran at four viewports (1440x900, 390x844, 320x844 and 390x520). The prior revision `dcdf742` passed 415 configured suites. That is earlier baseline evidence, not a result for `348e506`. No hosted interaction was asserted on the newest URL, and `preview-build.json` was not inspected.

A beginner who changes a small game often cannot tell whether a difference comes from the game or from the machine. Boot the Attic replays one recorded route in two actual browser emulators. **First click path:** open the [protected preview](https://second-life-private-preview-holkpo32b-ols-ols4.vercel.app/room.html) and sign in to Vercel, choose **Game Boy** on the shelf, open **Full workspace** on a modern PC, then use **Learning**, which opens by default. The two-machine lab route `?lesson=compare` on the newest URL is untested, so use the Game Boy path above if it does not open. Nothing runs automatically.

**Historical measurements for `4f468cf` (older alias, not the newest URL).** For the earlier runtime `4f468cf` (tree `e09de96df40eb81bb8ce842800df8138c323b583`, deployment `dpl_8BnQUdhKuCsUrJJY2UdB6VFMxYHv`, 394 offline configured suites) on its older alias, a signed-in desktop Chrome stable session opened that alias's direct `?lesson=compare` route without autorun. After an explicit **Recorded run**, DOS and Game Boy each displayed 1 signal for Right and 2 for Up. Game Boy showed row 3, column 4 (Right) and row 3, column 3 (Up). DOS displayed counts only. Separately, local Chrome with real workers at desktop 1440 and 320 with touch emulation measured Game Boy position 35 (row 3, column 4) versus 34 (row 3, column 3), with the workspace unchanged. These are historical emulator readings for `4f468cf`. They were not re-measured on `348e506`, and the 394 suites are not a result for it. No physical phone or hosted 3D/mobile acceptance is claimed. Older `ea88ada` observations, including the since-removed room button, are also historical; see the [judge guide](JUDGE-START-HERE.md) and [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md#historical-evidence-superseded-checkpoints).

**Test failure and fix (no hook execution).** A Kiro spec for the replay feature ([requirements](.kiro/specs/cross-machine-replay/requirements.md), [design](.kiro/specs/cross-machine-replay/design.md)) fixed the sample start tile at 17. The first run passed 33 of 39, so 6 checks failed, from more than one cause. One was a product error: the `createWorld` default start was 33, not 17. Another was a fake `select` test-fixture issue. The default was fixed (`test_world_replay_sample`, lines 19 and 35), the fixture was fixed, and 39/39 then passed with no assertion weakened. See the [spec tasks](.kiro/specs/cross-machine-replay/tasks.md).

Boot the Attic helps curious beginners and retro creators connect a drawing or source file to a program that actually runs. Change a small NES quest, predict a memory cell, check a fresh emulator reading, then save, reopen and play your verified cartridge. The NES memory trace is an optional extra.

Start with the [three-step judge guide](JUDGE-START-HERE.md), [Start here](START-HERE.md) or [evidence appendix](docs/JUDGE-EVIDENCE-APPENDIX.md).

![Actual app drawing grid with two added top-row player pixels](docs/kiro-guide-visual-20261115/browser-drawing.webp)

*A small creative edit in the real local Chrome app. Editor view, not emulator output.*

Seven lanes are not seven complete emulators. Hosted 3D/mobile acceptance remains open (the older signed-in hosted desktop reading for `4f468cf` is historical and not a result for the newest URL). Learning effectiveness and physical-hardware acceptance also remain open.

<details>
<summary>Earlier development checkpoints (historical)</summary>

## Earlier development checkpoints

The following entries retain their original milestone wording and evidence limits. Use the current judge guide above for today’s entry controls and complete journey.

**Latest: [play the exact route-verified NES cartridge](WORLD-PLAYBACK-INTEGRATION-20261113.md).**
World Foundry now connects a matched native route proof to an explicit guarded
live run of the same cartridge bytes. Source stays unchanged; machine switching
and replacement retain their normal protections. Live play starts from reset,
not the proof finale. See the report for actual browser checks and input limits.

**Latest: [compact Cartridge Club opening](CARTRIDGE-MOBILE-OPENING-20261113.md).**
On narrow screens, Search and Filters share one row so cartridges appear first.
Secondary filters remain available in a native disclosure, with active-count and
empty-result recovery. [Kiro's follow-up record](KIRO-CARTRIDGE-MOBILE-RUN.md)
separates its image-bearing proposal from reviewed integration repairs.

**New: [Cartridge Club and World Foundry playtest](CARTRIDGE-CLUB-INTEGRATION-20261113.md).**
Browse illustrated cartridges from the real source catalogue, inspect the exact
export files, and explicitly open an editable copy. World Foundry now offers a
labelled editor-only map playtest before you review, apply or build source.
See the [genuine Kiro UI/UX record](KIRO-CARTRIDGE-CLUB-RUN.md) and
[playtest contribution](KIRO-WORLD-PLAYTEST-RUN.md) for authorship and limits.

**Start with the [judge/reviewer guide](JUDGE-START-HERE.md)** for the current capabilities, a short local demo and the exact evidence boundary. The [release-readiness checklist](RELEASE-READINESS.md) separates documented obligations from unresolved provenance. This remains a private checkpoint, not a public release.

**New: [independent coordinate practice](KIRO-COORDINATE-TRANSFER-RUN.md).**
Choose Game Boy, open Learning and expand **Can you reach a new coordinate?**
Work out the source values, build an attempt and check its native bytes and actual
replayed pixels. Kiro generated the initial specifications and proof; the run
record identifies review corrections, UI integration and exact test boundaries.
This local measurement checks the target, not learner understanding or a saved project.

**New: [remix a real NES game](vintage-workbench-ui/LIBRARY-REMIX-JOURNEY.md).**
Open Games & source and choose the guided SNEK remix. Build the original, inspect
it, change one palette constant, rebuild, explain the result and explicitly save
your editable project. See the [13 November integration review](COUNCIL-INTEGRATION-20261113.md)
for tested changes and remaining release gates.

[Sprite Foundry](vintage-workbench-ui/SPRITE-FOUNDRY.md) adds original 8×8 artwork for Game Boy and NES:
draw once, inspect both native byte layouts, review editable source, then build,
play and export real cartridges. Exact native framebuffer checks pass; rendered
browser/manual acceptance remains separate from the offline checks.

**[Follow my pixels](vintage-workbench-ui/FOUNDRY-PIXEL-EXPERIMENT.md)** connects your
Foundry drawing to both real linked cartridges and measured native frames. Build
both locally, inspect selected pixel bits/source/actual video output, then
explicitly export the exact cartridges and reproducible experiment receipt.
This bounded two-template experiment does not change your open editor or live game;
real-browser/device acceptance remains open.

The current [principal engineering review](ENGINEERING-REVIEW.md) covers safety,
project persistence and reproducible development tooling. Follow
[CONTRIBUTING.md](CONTRIBUTING.md) for direct-to-main development and the local verification gate.

[Council follow-ups](vintage-workbench-ui/COUNCIL-FOLLOWUPS.md) integrate the byte-lens source reveal and dated VICE source notices with a verified, byte-identical SDK rebuild. That earlier checkpoint passed 854/854 configured Node tests, 168 bridge tests and all 72 checks; those historical totals are not the current main gate. Browser/device, live Kiro and public-release acceptance remain separate.

## Milestone history

The reports below retain their checkpoint-specific scope. “Latest” and test counts inside older reports refer to those milestones; use the guide above and the current machine registry for the combined state.

The [bounded read-only DOS ISO reconstruction](vintage-workbench-ui/DOS-ISO-RECONSTRUCTION.md) adds optional D: CD-ROM media up to 32 MiB, source-built licensed drivers, explicit ISO export and schema-4 machine states. Genuine guest CD reads, DOS/raw-DMA write rejection, all-disk restores and disk-preserving failures are tested offline. Browser/device acceptance remains open.

The [bounded FAT16 C: reconstruction](vintage-workbench-ui/DOS-FAT16-RECONSTRUCTION.md) adds private 8/16/32 MiB data disks, explicit import/export and A:/B:/C: machine states. Actual FreeDOS write-after-restore checks pass; later ISO/CD-ROM work is linked above and browser acceptance remains open.

The [new DOS/C64 disk reconstruction](vintage-workbench-ui/REBUILT-DISK-INTEGRATION.md) combines five DOS FAT12 floppy sizes and A:/B: snapshots with opt-in VICE D64 writes, current-disk export and paused `.slvice` snapshots. This is new work on the exact recovered f4ffa40 source tree, not recovery of the lost later Git history. Browser/device, genuine 1541 DOS guest saves and release gates remain open. Later FAT16/ISO reconstruction is linked above.

The [optional VICE C64 compatibility lane](vintage-workbench-ui/C64-VICE-INTEGRATION.md) adds a reproducibly source-built, ROM-free mature C64 core with PAL/NTSC and local PRG/disk/tape/cartridge imports. It requires entitled local firmware. Real native/Worker probes pass; browser/device and broad software acceptance remain open. Disk imports are protected by default; explicit D64 write/export and supported VICE snapshots are now rebuilt in the linked reconstruction. Cartridge saves remain temporary. The default chips homebrew lane is preserved.

The current [machine-readiness integration](vintage-workbench-ui/MACHINE-READINESS-INTEGRATION.md) combines protected DOS disks and machine states, C64 native/firmware/state controls, safer private Kiro readiness and 42 local lessons across all seven systems. The full workbench, joystick play, consent and disk protections remain. Offline checks are separate from still-open browser/device, live Kiro, full-emulation and release-provenance gates. The full passing run uses the recorded Node settings; default-host crashes remain unresolved.

The [expanded Learning paths](vintage-workbench-ui/LEARNING-COURSES.md) now provide **42 practical
challenges, six for every machine**, with course navigation, explicit local
completion records and real native compiler/runtime regression checks. Browser,
mobile and live-Kiro acceptance remain separate open gates.

The earlier [seven-system Learning integration](vintage-workbench-ui/SEVEN-SYSTEM-LEARNING-INTEGRATION.md) combines the DOS/C64 capabilities, eight local learning challenges and screen-visible joystick play with the full-window workbench and protected Atari disks. Offline verification and the independent review are recorded separately from still-open browser/device, live Kiro and release-provenance acceptance. This is a private checkpoint, not seven completed emulators.

The optional [Learning workbench](vintage-workbench-ui/LEARNING-WORKBENCH.md) adds 42 hands-on predict/edit/run/explain challenges on the modern PC, explicit browser-local completion records and a reviewed optional Kiro Learn handoff. Actual native build/runtime evidence is separated from learner observations and still-unverified browser/mobile acceptance.

The [combined DOS/C64 checkpoint](vintage-workbench-ui/DOS-C64-INTEGRATION.md) preserves all seven runtimes, the clean full-window workspace and protected Atari disks while combining the DOS file/shell/disk workflow with C64 SYS media, input modes and opt-in SID. This remains a private offline-tested checkpoint, with browser/device acceptance and release-provenance gates open.

The [DOS workspace expansion](vintage-workbench-ui/DOS-WORKSPACE.md) adds real MZ EXE/file-set launch, an interactive FreeDOS shell, explicit full-disk download/reboot and opt-in PC-speaker tones. Real Worker guest file I/O and persistence tests pass offline. Browser/audio/download acceptance, broader PC peripherals and existing provenance gates remain open.

The [C64 capability follow-up](vintage-workbench-ui/C64-CAPABILITIES.md) adds bounded native SYS entries, replacement-firmware boot, selectable keyboard/joystick ports and opt-in real SID PCM. Source and native exports remain separate. That chips-lane milestone did not include disks/tapes/cartridges. The later optional VICE lane now imports those media and supports bounded D64 export and snapshots; full compatibility and browser/audio-device acceptance remain open.

The latest [clean workbench and mature Atari integration](vintage-workbench-ui/CLEAN-MATURE-INTEGRATION.md) combines full-window editing and the accessible Room menu with protected ATR persistence, mature Atari controls and the expanded NES/Spectrum history. Browser and live-Kiro acceptance remain open.

The latest [Atari ATR disk workflow](vintage-workbench-ui/ATARI800-DISK-WORKFLOW.md) adds real disk boot and sector writes, exact updated-disk export and explicit browser-local saved copies with revision protection. Imported originals and source projects remain separate; no autosave or automatic upload is performed.

The latest [Atari 800 mature-core integration](vintage-workbench-ui/BROWSER-ATARI800.md) runs source-built Atari800 7.2.1 with lawful Altirra replacement OS/BASIC, segmented XEX loading, real keyboard/console input and opt-in POKEY audio. This substantially broadens the machine, while additional media, whole-machine saves and browser/compatibility qualification remain open.

The [complete-machine audit and implementation plan](vintage-workbench-ui/FULL-EMULATION-PLAN.md) records the actual seven-system gaps and prioritized work beyond constrained demos. The latest [NES MMC1/MMC3 hardware follow-up](vintage-workbench-ui/NES-MMC-COMPATIBILITY.md) adds tested banking, RAM, CIRAM and IRQ-level corrections. MMC3 IRQ timing remains approximate. The [Spectrum 48K expansion](vintage-workbench-ui/BROWSER-SPECTRUM.md) adds strict SNA/Z80 snapshots, tab-local user-supplied firmware and opt-in beeper audio. Their [combined integration](vintage-workbench-ui/NES-SPECTRUM-INTEGRATION.md) preserves all seven targets; this is not seven completed emulators.

The latest [focused workbench](vintage-workbench-ui/CLEAN-WORKBENCH.md) removes redundant controls, adds full-window editing and Split/Unsplit icons, and moves the main action row behind one accessible Room menu. Browser acceptance remains pending.

The latest [combined native workbench](vintage-workbench-ui/LATEST-WORKBENCH-INTEGRATION.md) integrates the multi-file IDE, genuine physical controls and interactive lamp/window refinements. Offline verification is recorded separately from remaining browser/device and live Kiro acceptance.

The latest [multi-file native workspace](vintage-workbench-ui/ADVANCED-WORKSPACE.md) adds real file tabs, editable split groups, sidebar Search/Run, syntax colors and explicit entry/include builds. All project files persist together; remaining browser/device acceptance is documented separately.

For the extracted package, start with [START-HERE.md](START-HERE.md).

The latest [visual/IDE integration](vintage-workbench-ui/VISUAL-IDE-INTEGRATION.md) combines the modern code workbench, seven refined hardware models and the artist’s shelf/window/spirits. Fresh offline runtime, scene, package and independent checks pass. Real browser/device and live Kiro acceptance remain pending.

The [modern code workbench](vintage-workbench-ui/MODERN-WORKBENCH.md) adds a real file explorer, editable assembly tools, command picker, build output and truthful saved/running state to the physical PC screen. Guide and Kiro dock beside source on wide screens and switch panes on compact screens. Offline regression passes; actual browser/device acceptance remains pending.

The latest [window/Game Boy integration](vintage-workbench-ui/WINDOW-GAMEBOY-INTEGRATION.md) combines animated room details with background return and physical handheld controls. All seven systems and native fallback remain; offline checks pass and real browser/device acceptance remains pending.

The current [compliance/scene integration](COMPLIANCE-SCENE-INTEGRATION.md) combines
the licence/source package and all scene touch, camera and loft-detail changes.
It preserves seven native targets and the guide/Kiro workflow. Public release
remains gated; browser/phone/WebGL and live Kiro acceptance remain unverified.

[Licensing scope](LICENSING.md), [asset provenance](ASSET-PROVENANCE.md) and the
[private compliance report](RELEASE-COMPLIANCE.md) describe the provisional MIT
choice for original contributions and unresolved third-party release gates. The
workroom now has a **Licences & source** link. Keep this repository/history private.

The latest [Atari 800/portrait integration](vintage-workbench-ui/ATARI800-PORTRAIT-INTEGRATION.md) combines the real seventh native homebrew lane with the artist’s revised portrait workstations and distinct Atari hardware. The prior [portrait/screen integration](vintage-workbench-ui/PORTRAIT-SCREEN-INTEGRATION.md) combines the physical-screen fix and artist fidelity work into a full-viewport two-tier portrait loft, with a small room-action rail that leaves the upper shelf selectable.

The current integration combines Restoration Loft's procedural 3D environment with real native editor/emulator controls on its physical screens. See [Restoration Loft integration](vintage-workbench-ui/RESTORATION-LOFT-INTEGRATION.md) for exact source checkpoints, automated evidence and the remaining browser acceptance gate. Spectrum is now integrated into the loft with the same native screen interaction, a correctly aligned 4:3 display and its own animated keyboard. [Physical-screen focus correction](vintage-workbench-ui/IN-SCENE-SCREENS.md) keeps zoomed controls on the physical glass at phone and short-window sizes; accessible flat view is an explicit option. The mobile compatibility follow-up adds reduced phone graphics, bounded renderer retry and persistent exact failure details while preserving physical shelf selection and accessible flat controls. See [mobile rendering](vintage-workbench-ui/MOBILE-RENDERING.md); real-device acceptance remains unverified.

Start with `vintage-workbench-ui/BROWSER-ROOM.md`. Run the static-only `serve.py` and open its loopback URL. The combined room executes authentic DOS/Game Boy/C64 WASM and JSNES CPU/PPU locally in the browser; source/build coverage and remaining verification gates are documented per target. C64 retains the chips replacement-firmware homebrew lane and adds optional ROM-free VICE compatibility using entitled local firmware; see the current machine registry for media and state limits. Atari 2600 adds actual ca65/ld65 WASM compilation for NTSC 4 KiB homebrew, with 6502.ts CPU/TIA/RIOT execution and explicit unbanked 2K/4K, F8, F6 and F4 native .A26 imports without RAM. See vintage-workbench-ui/ATARI2600-CARTRIDGES.md for board selection and remaining limits. Atari 800 now runs the mature Atari800 core with replacement BASIC, segmented native XEX import, keyboard/joystick controls and POKEY audio, alongside the unchanged ca65 source workflow. See vintage-workbench-ui/BROWSER-ATARI800.md for exclusions and verification limits.

Historical native DOS proofs remain for provenance, not as the product runtime. This private checkpoint is not publicly deployed or submitted. Browser visual and mobile verification remain pending. A private acceptance checklist is in vintage-workbench-ui/MANUAL-TESTING.md.

Optional own-account Build/Learn and reviewed source proposals are available through **Your Kiro** on the modern display; see [reviewed generation](vintage-workbench-ui/KIRO-REVIEWED-PROPOSALS.md). Account setup is documented in [Private Kiro setup](vintage-workbench-ui/KIRO-PRIVATE.md). It uses a separate loopback-only Linux service and isolated profile; all seven emulator/compiler targets remain browser-only. This is private single-user scaffolding, not a hosted multi-user service. Real login-to-chat acceptance remains unverified.

The [hosted companion lifecycle prototype](kiroween-acp-bridge/HOSTED-KIRO-PROTOTYPE.md)
adds disabled, unmounted **fake-only** tests for authenticated ownership, quotas,
expiry, cancellation and cleanup. It does not enable hosted Kiro login, provision
workers or establish zero-cost hosting. The private-service boundary is unchanged.

Historical recovery note: the initial Atari 2600 expansion began from a recovered four-target archive. Subsequent checkpoints rebuilt and extended the current seven-target workbench; this does not imply recovery of the earlier lost state. Atari 2600 evidence and browser/licence gates remain in vintage-workbench-ui/BROWSER-ATARI2600.md.

## Isolated v86 DOS prototype

This branch replaces browser DOS/NASM's js-dos runtime with v86, source-built SeaBIOS and a minimal FreeDOS guest. See `vintage-workbench-ui/BROWSER-V86-PROTOTYPE.md` for functional evidence, exact-source notices and limits. It is not a permissive-only bundle, public release or legal clearance. Existing Atari implementation is preserved.

## Restored Spectrum lane

The integrated Spectrum lane adds ROM-free ZX Spectrum 48K homebrew with a strict, documented Z80 assembler subset, actual MIT Z80 CPU/ULA execution, keyboard/Kempston input, native .SNA/.Z80 import/export, optional tab-local firmware, opt-in instruction-timed beeper audio and a distinct room keyboard/screen. See `vintage-workbench-ui/BROWSER-SPECTRUM.md`. This is not Sinclair BASIC, a full assembler or general game compatibility. Real browser startup was blocked by this executor before browser acceptance checks.

## Combined first-creation and Kiro workflow

The optional account-free Ghost Garden guide and reviewed own-account Kiro proposals
share the physical code screen, with mutually exclusive panels and preserved source
and lesson state. All seven targets, Atari hardware and portrait workstations remain.
See [integration evidence](vintage-workbench-ui/CREATION-KIRO-INTEGRATION.md) for source provenance,
fresh offline tests and the remaining live-account/browser acceptance gates.

## Verify your own World Foundry route on NES

Create a playable signal quest, test a route, then choose **Verify route on NES**.
The workbench captures your map and artwork, compiles the exact NES cartridge
locally and compares production JSNES CPU state after every recorded attempt.
It shows the actual replay frame and offers the cartridge, exact assembly source
and an unsigned verification receipt. A match covers this recorded route only;
it does not certify all routes, other systems or physical hardware.

See [the native-route guide](vintage-workbench-ui/WORLD-NATIVE-PROOF.md),
[the genuine Kiro contribution](KIRO-WORLD-NATIVE-PROOF-RUN.md) and
[the combined integration evidence](WORLD-NATIVE-INTEGRATION-20261113.md).

</details>

</details>
