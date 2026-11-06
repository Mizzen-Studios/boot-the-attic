# SECOND LIFE: Restoration Loft

## Approved direction

The three approved concept originals are preserved, unchanged, in `design/references/`:

1. **Restoration Loft**: the first implemented environment and default art direction.
2. **Midnight Signal Lab**: approved future selectable environment.
3. **Cabinet of Second Lives**: approved future selectable environment.

The PNGs are art references, not screenshots of completed software. The other two environments are not implemented in this checkpoint. Keep this distinction visible in any settings menu. No external model, image, font or HDRI dependency was introduced into the running application.

## Composition and materials

The camera faces a substantial timber workbench. The modern editor monitor sits on the left; an authentic vintage framebuffer and its own physical device sit on the right. A low central floppy tray leads to saved projects. The shelf shows the six real catalog entries, with Atari 800 still clearly a planned preview. The reference's Macintosh is not substituted for the actual IBM-compatible DOS implementation.

A rainy blue casement and dark timber rafters frame the left edge. Warm brass task lighting, olive vertical paneling, worn oak, aged cream plastic, engraved-style archive labels, trailing ivy, manuals, chalk ghost and a ceramic mug establish the room. Materials and textures are generated locally from original procedural code. Keys have shared atlas legends, bevelled geometry and physical travel. Inert decoration is batched; live screen planes, visible-state controls and moving input hardware remain separate.

## Interaction contract

- Clicking the left monitor or keyboard focuses the editor with a real 3D camera move. It remains native editable HTML, not an image of code.
- Clicking the vintage screen or device focuses the active machine. Its pixels remain the actual emulator framebuffer. Hardware keeps the correct native aspect ratio, including Atari 2600's 4:3 television presentation.
- Escape / Back steps out and releases held input. Camera focus must not replace the current project or restart an emulator.
- The focused-screen DOM transform follows the projected four corners and the physical plane aspect. A readable flat view remains available for small screens, accessibility and text zoom.
- Typing animates the matching physical keys, handheld buttons or joystick only as visual feedback; the existing controller remains the owner of emulator input. Release happens on blur, hiding, stop, pause and focus changes.
- Shelf devices select targets through the existing unsaved-change flow. The floppy tray opens the existing projects interface.
- Resizing fits the room's targets rather than cropping them. Reduced motion uses immediate camera poses.

## Theme settings plan

Add a persistent **Environment** setting once each complete environment is built. Restoration Loft is the initial selectable entry. Midnight Signal Lab and Cabinet of Second Lives may be shown as unavailable previews, never as working choices. Keep themes separate from project state, machine choice, compiler/runtime ownership, saved source and keyboard bindings. Changing an available theme should release held keys, preserve source and emulator state, rebuild only presentation assets, and dispose of prior textures/geometries/listeners. Each theme must supply the same editor/machine planes, focus poses, shelf/project affordances and aspect metadata. Provide reduced motion, readable view and a lower-quality graphics option independently of theme.

## Verification boundary

The automated scene test executes the real bundled Three.js geometry, matrices, raycasts, frame copies, key travel, focus poses, aspect metadata and disposal. Browser and WebGL execution remain unverified in this environment. The optional Blender export renders this exact geometry for offline composition review only: it omits the native HTML editor overlay and is not a browser screenshot, emulator acceptance test or performance measurement. Light transport and tone mapping differ from Three.js.

No public deployment, submission, paid assets, remote push or license clearance is implied. The existing emulator/toolchain license obligations remain unchanged.
