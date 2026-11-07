Independent read-only integration review probes, retained with fresh rerun output.
Run from vintage-workbench-ui:
node artifacts/window-gameboy-integration/review-probes/transition-buttons-lcd.cjs
node artifacts/window-gameboy-integration/review-probes/screen-sightlines.cjs

Both scripts reuse only the harness prefix of tests/test_room_scene.cjs, then run
independent checks against real bundled Three.js geometry with WebGLRenderer,
DOM and input doubles. Both optional decorations are active at all six sizes.
Transition coverage uses normal motion and room/editor to Game Boy paths.
Button/LCD overlap coverage checks projected centers, not padded target edges.
Screen coverage uses a 5-by-5 grid across all seven machines in room, overview,
editor and machine views. Neither probe proves browser or GPU acceptance.
