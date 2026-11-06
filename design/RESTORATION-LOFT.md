# SECOND LIFE: Restoration Loft

## Approved direction

The three approved concept originals are preserved, unchanged, in `design/references/`:

1. **Restoration Loft**: the first implemented environment and default art direction.
2. **Midnight Signal Lab**: approved future selectable environment.
3. **Cabinet of Second Lives**: approved future selectable environment.

The PNGs are art references, not screenshots of completed software. The other two environments are not implemented in this checkpoint. Keep this distinction visible in any settings menu. No external model, image, font or HDRI dependency was introduced into the running application.

## Composition and materials

The camera faces a substantial timber workbench. The modern editor monitor sits on the left; an authentic vintage framebuffer and its own physical device sit on the right. A low central floppy tray leads to saved projects. The shelf shows the seven real catalog entries, with Atari 800 still clearly a planned preview. The reference's Macintosh is not substituted for the actual IBM-compatible DOS implementation.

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


## Responsive composition and fidelity pass

The desktop composition now gives both monitors more of the frame, larger archive models and warmer task lighting. Improved UVs keep the grain continuous over timber and stop repeated material patterns from stretching across hardware. Ivory ABS uses fine restrained patina, keyboards have staggered key widths and muted modifier keys, and the room includes curved ivy, a ghost-illustrated ceramic mug, a small glass ghost candle and soft contact shadows. These remain original local geometry and procedural textures, with no added runtime dependency.

Portrait viewports below 0.90 width/height use a **physical two-tier workbench**. The editable modern monitor and keyboard sit on the lower main desk; the vintage hardware and its keyboard/controller sit on a dedicated raised timber desk. The raised desk is high enough to clear the modern monitor’s entire glass and bezel. The same seven archive devices move onto two smaller shelves. Very tall phones receive a little more vertical separation. Source, emulator state and selection do not change. Returning to landscape restores the original poses, and the physical shelf selection bounds refresh after every layout change. The room is never an image stretched to fill a phone.

Focused screens fit the real glass within the available viewport, with explicit clearance for top navigation and the separate native transport controls. The camera frames the editor or vintage plane itself; an app window is not substituted. The independent screen-interface patch removes the old automatic mobile detachment and keeps readable mode an explicit choice.

The geometry suite checks both screens remain visible, portrait surface coverage, vertical separation, refreshed shelf raycasts, rotation back to desktop, exact framebuffer aspects and focused view clearance at phone, short-landscape and desktop sizes. Offline desktop and portrait renders remain composition studies only. Actual browser layout, WebGL output, touchscreen interaction and GPU timing still need acceptance testing.


## Portrait station order, after preview feedback

The modern PC is now the lower, primary workstation. Each vintage system, including its corresponding keyboard, handheld controls, console or joystick, is on the raised extra desk. The support height and physical poses keep the lower modern screen unobstructed. Project disks remain within reach on the main desk. Returning to landscape restores the approved side-by-side composition. Native screen aspect ratios, focus, keyboard feedback, shelf selection and accessible readable mode are unchanged.


## Atari 800 hardware distinction

Atari 800 now has its own tan keyboard-computer case, dark keyboard, raised cartridge deck and front badge on both desk and shelf. Selecting it hides the IBM system unit and generic PC keyboard. The physical Atari model uses the same responsive raised station in portrait. This is presentation work only: the catalog, compiler/runtime and native display routing remain the authority for whether it runs.

## Window, lamp and painted-wall correction

The post-preview art pass compares these three details directly with approved reference 01. The wall is matte olive painted tongue-and-groove, not large exposed wood grain or a repeating wallpaper motif. Its original small paint texture has subtle vertical pores and mottling; each physical board has a hairline seam and restrained edge wear.

The casement now has a deep timber frame, putty/seals, a latch and a leaning attic silhouette. Five depth layers combine a locally generated blue evening sky, distant gables, closer houses with amber windows, irregular tapered bare branches and rain beads on the glass. A single static alpha sheet provides the rain; the phone tier uses a quarter of the desktop texture pixels. There is no photo backdrop, remote asset, per-frame rain simulation or refraction pass.

The brass task lamp has a turned weighted base, paired structural arms, three stepped pivots, two open-coil springs, a power cord and a hollow bell shade. The shade has an enamel interior, rolled rim, crown vents and a separate bulb. Its warm local light is restrained, without adding a shadow map. The lamp, window and wall remain inert decoration, outside screen, keyboard, camera and emulator ownership.

All assets in this pass are original procedural geometry/materials. Desktop and phone scene budgets, disposal, native screen projection and input regressions are tested. Offline Blender composition studies are labeled diagnostics; actual browser/WebGL appearance and GPU performance remain unverified.

## Lightweight window motion and physical easter eggs

The window now retains independently batched distant roofs, near houses and branches. They respond at different strengths to the existing small camera look offset, while rain scrolls through a texture offset and branches sway slowly. No textures or geometry are regenerated per frame. Motion stops while a screen is focused, while the page is hidden, when the user pauses it, and under Reduce Motion. A native Room details disclosure exposes the pause control.

The ghost mug and bell jar are real physical click targets. The mug toggles restrained steam geometry; the jar wakes a small floating/turning ghost and a slightly warmer light. Repeating either action restores rest. Under Reduce Motion the same state changes are immediate and still. The same actions have 44px native buttons and a polite text status for keyboard and assistive-technology users. Neither action changes the project, source, emulator, keyboard capture or audio. The props move onto the lower workbench in portrait.

Floppy labels use new bold, high-contrast, aspect-matched local canvas textures, 896×416 on desktop and 448×208 on the compact tier, with anisotropic filtering and no scene tone mapping. The Projects button remains the readable native alternative when the physical disks are tiny in an overview. All work remains local pending integration and browser verification.

## Window opening and shelf display correction

The back wall now has a real cutout behind the tilted window, with four deep oak reveals joining the front frame to that opening. Exterior sky/roof layers no longer pass through a continuous painted wall. The lamp folds to the left of the first display instead of obscuring it.

Shelf hardware sits inside an independently tilted display group, supported above the wood by small display cradles. Atari 800, Atari 2600 and Spectrum present their top faces more clearly. Nameplates stay upright: shorter names, bold dark sans-serif lettering, pale faces, physical backing and spacing between neighboring plaques. Each shelf is batched once while the responsive plaques remain independent. Live screen and input geometry is unchanged in this pass.

## Playful original spirit iteration

The jar now contains a newly modeled, softly rounded ivory ghost with two elongated dark eyes, a scalloped hem and a little waving fin, replacing the candle-like cylinder, round pupils and flame. Official Kiro images were consulted for broad visual direction, but no logo/mascot artwork was imported or traced. Reference URLs and the rights boundary are recorded in `ASSET-PROVENANCE.md`.

Awakening it produces a small rising pirouette, a wave, occasional blinks and three restrained orbiting lights. The mug gives a tiny greeting wobble and releases a miniature steam spirit that rises and fades. These effects reuse their geometry and materials. Pause and Reduce Motion keep a clear still awake state; focused screens stop the motion. The desktop jar moves inward to remain fully visible.


## Lamp power, C64 cradle and exterior ground

The C64 shelf cradle is now tilted 0.66 radians with brass supports so its key layout is easier to see. The lamp's upper paired arms sit to the left of the shade, with a connected yoke above the cap instead of an arm passing through the bell. Its base contains a real rocker switch. Clicking it or the native Room lights toggle removes warm room/lamp illumination and dims environment reflections, leaving cool moonlight and screen glow for navigation. Switching back restores the exact lighting values. Lighting is immediate, independent of reduced motion and does not alter editor/runtime state.

Room floorboards end at the inner back wall rather than extending outdoors. The exterior has its own rain-dark slate base, receding lane and quiet puddle highlights; a wider sky backing prevents oblique edge gaps. Existing rain, layered parallax and interactive screens remain intact. Final geometry/light/input checks and labeled offline diagnostics are recorded with this iteration; browser/WebGL acceptance remains a separate gate.


## Plumb window and refined everyday objects

The user's later realism feedback supersedes the previous angled casement: the window now sits square and vertical in the wall. Its measured sill underside clears the desktop, both rafters pass above the frame, and an enlarged exterior backing covers oblique sightlines. The outdoor lane is distinct from the trimmed interior floor. These are physical geometry changes rather than hiding intersections with a flat overlay.

The mug uses a closed lathed ceramic shell around a genuinely hollow interior, a recessed coffee surface, small crema bubbles, shaped handle and foot ring. The two 3.5-inch floppies have nearly square clipped-corner shells, actual holes in their metal shutters, write-protect recesses and inset paper labels. Repair books have individual cloth covers, separate page blocks, rounded spines, foil bands and an original shared title atlas. Fine details share materials and remain within the existing geometry budget. All existing prop actions and native alternatives remain intact.
