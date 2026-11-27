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

The run fails on a lost WebGL context, an uncaught page error, a WebGL shader error, a failed same-origin request, a non-2xx response for `room.html`, `room-startup.mjs`, `room.js`, `room-scene.js`, `room-teardown.mjs` or `room-teardown-ui.mjs`, or any external request. The test adds no production hooks. It only listens for `webglcontextlost` from an init script.

Tool pot and component tap points come from the actual Three.js scene geometry in the test fixture, then are checked with real mouse/touch events on the full page. Two small native PCB-side buttons are tested with mouse, touch and keyboard. They appear only when the focused board has a real counterpart; clicking bare board material does not switch sides. Revalidate projected positions after scene or camera updates; do not use a panel shortcut for the physical interaction.

This is local QA of the actual page in emulated mobile Chrome with a software GPU. It is not firmware coverage, and it is not verification of a hosted deployment or a real phone.

### Scene clash regression checks

- `node --test tests/test_room_portrait_console_clashes.cjs tests/test_room_parked_cover_clashes.cjs tests/test_ibm_tandon_clashes.cjs tests/test_atari800_card_clashes.cjs tests/room-pointer-lifecycle.test.cjs` checks real Three.js geometry and pointer handling. These tests do not imply every object pair or every animation frame is collision-free.
- With the Chrome and Playwright settings above, `node tests/test_room_overlap_webgl.cjs` checks the real room at four viewport sizes. It opens all seven machines through the HUD and confirms native touch reaches the intended picker and that a real background tap closes teardown in every case. The optional reference catalog lives in Room controls, never over the canvas by default.
- Parallel Kiro CLI development produced the portrait case clearance, Tandon ribbon route, picker clearance and parked-cover work. The merged positions were checked against surrounding geometry rather than treating all bounding-box contacts as faults.

### Physical tool pot, board inspection and cold startup

- `node --test tests/test_room_screwdriver_clearance.cjs` checks that a solid ray can reach the seated tool pot and toggle teardown directly in all seven machines, both open and closed, at four viewport sizes. The closer chip inspection camera still favors the board rather than framing the entire table.
- `node --test tests/test_room_pcb_camera.cjs tests/test_room_pcb_flip.cjs tests/test_atari800_key_seating.cjs` checks the fitted camera, bounded drag and wheel zoom, native two-way side controls, and seated Atari key travel. The actual-page browser check also makes a native front/back/front round trip without a teardown panel.
- `node tests/test_room_initial_graph.mjs` guards the initial import graph against pulling in PCB meshes, the optional Library and Learning catalogs, unrelated runtime frontends and the NES proof engine. Teardown preparation starts after the first scene frames and prepares at most one board in idle time; Save-Data keeps it on demand. The first use of a machine still loads its runtime as needed.
- With `PLAYWRIGHT_MODULE` and `CHROME_FOR_TESTING` set, run both startup profiles:

  ```sh
  BENCH_PROFILE=desktop BENCH_GPU=default BENCH_TAP=immediate,delayed POT_DELAY_MS=1000 node tests/bench_room_startup.cjs
  BENCH_PROFILE=mobile BENCH_TAP=immediate,delayed POT_DELAY_MS=1000 node tests/bench_room_startup.cjs
  ```

  Each profile runs three isolated, no-cache page loads with uncompressed local assets and fixed 65 ms latency / 1.5 MB/s throughput. Desktop uses a 1280×800 mouse viewport with the browser's default GPU; mobile uses 390×844, DPR 2 and touch with SwiftShader. The reported renderer confirms which backend actually ran. The tap coordinate is projected before navigation. `BENCH_TAP=immediate,delayed` measures separate cold contexts for an immediate input after the room paint proxy and a first input after `POT_DELAY_MS`. It records actual input delay, DOM activation and the post-open paint proxy. That double-animation-frame proxy is not a GPU presentation timestamp or a guarantee for a physical phone.

Startup requests now defer Library and Learning until needed. The renderer queues the initially visible shaders without waiting on hidden devices; it keeps the full-size shadow map and settled scene detail. The same pinned Three.js r160 release is delivered as the [official minified npm build](https://registry.npmjs.org/three/-/three-0.160.0.tgz), with the integrity and licence inventory updated.

Normal 3D teardown loads the selected machine’s board modules and a lightweight reference index; the full catalog remains available for the non-WebGL reference view. The native browser test checks that opening Game Boy does not pull the full catalog or other machines’ geometry.

The desktop teardown entry starts the selected machine's downloads alongside the shared builder shell. The compact renderer keeps the previous load path: the parallel warm-up did not improve the mobile median in the controlled run. The desktop benchmark measured 0.97 s from immediate click to active teardown, versus 1.16 s for the prior release in the same test setup.

### Compact Game Boy screwdriver scheduling

Chrome resource timing found the unchanged 321,795-byte JACK03 data module, shared by the fitted and detached meshes, was first discovered 438–453 ms after a cold tap. On a new compact Game Boy teardown request, start that same module alongside the existing builder and reuse the browser module cache. This does not change PCB fidelity, the static startup graph, desktop scheduling, or other machines.

Four interleaved fresh Chromium contexts per variant at 390×844, DPR 2, SwiftShader and simulated 65 ms latency / 1.5 MB/s download: median tap to active teardown dropped from 1.502 s to 1.133 s; median tap to measured post-open paint dropped from 1.529 s to 1.232 s. This is a local simulated network/phone profile, not a physical device or Vercel timing. Separately deferring CPU-06 geometry did not improve the median and was not included.
