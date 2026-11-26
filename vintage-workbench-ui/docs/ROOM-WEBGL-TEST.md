# Run the 3D room smoke test without a GPU

Use a sandbox-capable [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) binary and Playwright Core. The test passed with Chrome for Testing 158.0.8127.88 (Linux x64 headless shell) and Playwright Core 1.57.0. Run this from `vintage-workbench-ui`:

```sh
CHROME_FOR_TESTING=/path/to/chrome-headless-shell \
PCB_SCREENSHOTS=/tmp/room-screenshots \
node tests/test_room_webgl.cjs
```

`PLAYWRIGHT_MODULE` optionally points at an existing Playwright Core install. Omit `PCB_SCREENSHOTS` to skip images. The runner stays on the local scene modules, intercepts test requests without a web server and rejects external requests. It does not need Vercel, GitHub or Kiro credentials.

Chrome uses ANGLE's [SwiftShader CPU backend](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md). The test keeps Chrome's own sandbox on and uses real WebGL, the checked-in Three.js, a 390×844 touch viewport and native touch input. It selects machines via the shelf, taps the screwdriver, opens and dismisses each of the seven views, focuses the IBM board, rotates to landscape and back, and repeats teardown after resizing. The test checks the scene in isolation, not Vercel authentication, full app boot or real-phone GPU behaviour.

## Local actual-page mobile QA

`tests/test_room_actual_entry_webgl.cjs` serves the real `src/room.html` and its local assets from a loopback server, with no generated HTML and no external requests:

```sh
CHROME_FOR_TESTING=/path/to/chrome-headless-shell node tests/test_room_actual_entry_webgl.cjs
```

It keeps the desktop keyboard check, then adds a mobile touch pass:

1. Load the page at 390×844, device pixel ratio 3, with touch enabled.
2. Tap the screwdriver once to open the default Game Boy hardware teardown.
3. Close it with a native tap on the panel's close button.
4. Rotate to 844×390 on the same page and assert the WebGL2 context is still live.
5. Tap once more and close again.

The run fails on a lost WebGL context, an uncaught page error, a failed same-origin request, a non-2xx response for `room.html`, `room-startup.mjs`, `room.js`, `room-scene.js`, `room-teardown.mjs` or `room-teardown-ui.mjs`, or any external request. The test adds no production hooks. It only listens for `webglcontextlost` from an init script.

Tap points are checked against the real default room for the stated CSS viewports: (312,446) in portrait and (738,319) in landscape. A single tap must open the Game Boy teardown each time. Recalibrate the points with a local screenshot if the prop or camera layout changes; do not silently replace the physical tap with a panel shortcut.

This is local QA of the actual page in emulated mobile Chrome with a software GPU. It is not firmware coverage, and it is not verification of a hosted deployment or a real phone.
