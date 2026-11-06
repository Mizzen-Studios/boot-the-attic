# Next direction: 3D room, living screens and disk shelf

The user's new direction is a real 3D scene with working vintage screens, a zoomed-out shelf for selecting computers, an unsaved-work prompt when switching, and floppy/disk save/load plus exports for real devices. This document records the architectural handoff, not delivered functionality.

## Keep the verified foundation, replace the presentation

The two-pane interface is a temporary engineering view. Preserve the tested source/build/artifact flow and provenance, but do not turn it into the final product's visual constraint. Put application state and target adapters behind a view-independent controller. The 3D scene, focused screen and accessible HTML fallback should operate on the same project and machine sessions.

Suggested state boundaries:

- `Project`: target ID, source files, explicit saved snapshot, dirty revision, build artifact references. Dirty state is based on source/project changes, not the animation or camera.
- `MachineSession`: emulator instance, actual framebuffer or terminal surface, focus/input capture, mounted-media identities, pause/stop capability. Capability flags distinguish live video/input from captured output.
- `BuildArtifact`: exact bytes, content hash, source revision/hash, target format, build log and build provenance. A file download must be these real bytes, never a renamed unsupported image.
- `MediaImage`: explicit format, supported machine/drive, contents, dirty state and export validation. Source documents, emulator save states, executable programs and actual disk images must remain distinct.
- `AssistantSession`: separately authenticated Kiro connection, current credit gate and source-sharing scope. The present UI has none. Never infer live connectivity from an old authorship receipt.

## 3D interaction contract

A shelf selection first checks dirty source and dirty mounted media. Present **Save and switch / Discard and switch / Cancel**. Cancel retains the current machine, source, emulator state, camera and keyboard focus. Saving must finish successfully before changing the active machine. A failed or cancelled save leaves the original state intact. Repeated selections or late save results must not switch to an obsolete target.

Zooming out is view navigation, not implicit machine reset. Define whether background machines pause or keep running and show that choice. Keyboard input reaches only the explicitly focused running machine. Escape releases emulator input before returning to scene navigation. Provide an accessible non-3D machine selector and reduced-motion camera transitions.

## Real screens, not an imitation

A monitor material may display a texture only when it comes from a real emulator framebuffer/canvas or a clearly labelled terminal/output surface. The current backend supplies captured DOS stdout, so it may appear as a labelled output monitor but cannot be sold as a live DOS screen. Interactive DOS needs a suitable emulator surface, actual key delivery and tested lifecycle/save behavior. C64 and Atari require their own real target runtimes, compatible compiler/program loading and legal ROM/firmware decisions.

Use adapters such as `loadProgram`, `mountMedia`, `unmountMedia`, `frameSurface`, `sendInput`, `pause`, `reset` and `dispose`, with explicit supported capabilities. Do not emulate missing features with scripted terminal text. Keep emulators and build tools separated from Kiro's source-assistance role.

## Save/load and real-device exports

Start with formats that can be proved end to end. Current DOS `.COM` output is a genuine flat executable for a compatible DOS environment, not a bootable disk or an assertion of physical-device testing. A future disk export needs the actual filesystem/disk geometry, a format-specific writer/validator, and a documented target loader. C64 PRG/D64 and Atari formats are candidates to research, not implemented support.

Use explicit save/export operations with clear filenames and formats. Verify export hashes after download and round-trip load the artifact into the corresponding emulator. Reject incompatible formats rather than silently converting or renaming. Physical-device compatibility requires further target-specific testing and documentation.

## Next acceptance tests

1. An actual emulator frame updates while its own program runs on a 3D screen; typing enters that machine.
2. Zoom out, select a different machine, cancel the unsaved-work prompt, and preserve everything in the first machine.
3. Save, switch, return and load the saved project/media; verify exact content and hashes.
4. Interrupt or fail a save; no lost edits or surprise machine switch.
5. Export a supported native artifact; reload it in the correct emulator and verify behavior.
6. Repeat switching rapidly, reload/close, detach assistant access and exhaust/deny credit checks without data loss or paid fallback.
7. Verify desktop and touch layouts, accessible controls and reduced motion in a real browser.

Update: the DOS-only 3D source implementation, real framebuffer/keyboard API and project save/switch controller are now built and covered by automated backend and DOM-double tests. Browser/WebGL visual QA remains blocked, so acceptance tests involving actual rendered interaction, desktop/touch layout and reduced-motion appearance are not yet completed. C64/Atari execution, actual floppy images, emulator snapshots and physical-device testing remain unimplemented. See README.md for current scope; this document otherwise preserves the original architectural direction.
