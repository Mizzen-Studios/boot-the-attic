# Run the 3D room smoke test without a GPU

Use a sandbox-capable [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) binary and Playwright Core. The test passed with Chrome for Testing 158.0.8127.88 (Linux x64 headless shell) and Playwright Core 1.57.0. Run this from `vintage-workbench-ui`:

```sh
CHROME_FOR_TESTING=/path/to/chrome-headless-shell \
PCB_SCREENSHOTS=/tmp/room-screenshots \
node tests/test_room_webgl.cjs
```

`PLAYWRIGHT_MODULE` optionally points at an existing Playwright Core install. Omit `PCB_SCREENSHOTS` to skip images. The runner stays on the local scene modules, intercepts test requests without a web server and rejects external requests. It does not need Vercel, GitHub or Kiro credentials.

Chrome uses ANGLE's [SwiftShader CPU backend](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md). The test keeps Chrome's own sandbox on and uses real WebGL, the checked-in Three.js, a 390×844 touch viewport and native touch input. It selects machines via the shelf, taps the tool pot, opens and dismisses each of the seven views, focuses the IBM board, rotates to landscape and back, and repeats teardown after resizing. The test checks the scene in isolation, not Vercel authentication, full app boot or real-phone GPU behaviour.

## Local actual-page mobile QA

`tests/test_room_actual_entry_webgl.cjs` serves the real `src/room.html` and its local assets from a loopback server, with no generated HTML and no external requests:

```sh
CHROME_FOR_TESTING=/path/to/chrome-headless-shell node tests/test_room_actual_entry_webgl.cjs
```

It verifies desktop keyboard entry and native component hover, then adds a mobile touch pass:

1. Load the page at 390×844, device pixel ratio 3, with touch enabled.
2. Tap the tool pot once to open the default Game Boy hardware teardown.
3. Tap a component to pin its tooltip. Tap the background to close the case.
4. Rotate to 844×390 on the same page and assert the WebGL2 context is still live.
5. Open with the physical tool pot, inspect a component and close again.

The run fails on a lost WebGL context, an uncaught page error, a failed same-origin request, a non-2xx response for `room.html`, `room-startup.mjs`, `room.js`, `room-scene.js`, `room-teardown.mjs` or `room-teardown-ui.mjs`, or any external request. The test adds no production hooks. It only listens for `webglcontextlost` from an init script.

Tool pot and component tap points come from the actual Three.js scene geometry in the test fixture, then are checked with real mouse/touch events on the full page. Two small native PCB-side buttons are tested with mouse, touch and keyboard. They appear only when the focused board has a real counterpart; clicking bare board material does not switch sides. Revalidate projected positions after scene or camera updates; do not use a panel shortcut for the physical interaction.

This is local QA of the actual page in emulated mobile Chrome with a software GPU. It is not firmware coverage, and it is not verification of a hosted deployment or a real phone.

### Scene clash regression checks

- `node --test tests/test_room_portrait_console_clashes.cjs tests/test_room_parked_cover_clashes.cjs tests/test_ibm_tandon_clashes.cjs tests/test_atari800_card_clashes.cjs tests/room-pointer-lifecycle.test.cjs` checks real Three.js geometry and pointer handling. These tests do not imply every object pair or every animation frame is collision-free.
- With the Chrome and Playwright settings above, `node tests/test_room_overlap_webgl.cjs` checks the real room at four viewport sizes. It opens all seven machines through the HUD and confirms native touch reaches the intended picker and that a real background tap closes teardown in every case. The optional reference catalog lives in Room controls, never over the canvas by default.
- Parallel Kiro CLI development produced the portrait case clearance, Tandon ribbon route, picker clearance and parked-cover work. The merged positions were checked against surrounding geometry rather than treating all bounding-box contacts as faults.

### Physical tool pot, board inspection and cold startup

- `node --test tests/test_room_screwdriver_clearance.cjs` checks that a solid ray can reach the seated tool pot and toggle teardown directly in all seven machines, both open and closed, at four viewport sizes. The closer chip inspection camera still favors the board rather than framing the entire table.
- `node --test tests/test_room_pcb_camera.cjs tests/test_room_pcb_flip.cjs tests/test_atari800_key_seating.cjs` checks the fitted camera, bounded drag and wheel zoom, native two-way side controls, and seated Atari key travel. The actual-page browser check also makes a native front/back/front round trip without a teardown panel.
- `node tests/test_room_initial_graph.mjs` guards the initial import graph against pulling in PCB meshes, unrelated runtime frontends and the NES proof engine. Teardown preparation starts after the first scene frames and prepares at most one board in idle time; Save-Data keeps it on demand. The first use of a machine still loads its runtime as needed.
- Set `PLAYWRIGHT_MODULE` and `CHROME_FOR_TESTING`, then run `node tests/bench_room_startup.cjs` for three isolated room loads. It serves the same uncompressed local assets, uses 390×844 Chrome emulation with cache disabled and a fixed 65 ms latency / 1.5 MB/s throughput, and prints payload, request count and room-ready time. Add `POT_DELAY_MS=1000` to time a native Game Boy teardown tap one second after the paint proxy. The double-animation-frame marker is a paint proxy, not a measured GPU presentation timestamp.

On the Mac test runner, comparing the November 26 previous preview with this build: median room-ready 5.14 s → 3.19 s, median paint proxy 6.82 s → 4.99 s, 301 → 142 completed startup requests, and 4.93 → 2.89 MB of uncompressed startup assets. These are controlled local measurements, not guaranteed hosted or phone timings.
