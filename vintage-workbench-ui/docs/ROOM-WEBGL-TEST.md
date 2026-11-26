# Run the 3D room smoke test without a GPU

Use a sandbox-capable [Chrome for Testing](https://googlechromelabs.github.io/chrome-for-testing/) binary and Playwright Core. The test passed with Chrome for Testing 158.0.8127.88 (Linux x64 headless shell) and Playwright Core 1.57.0. Run this from `vintage-workbench-ui`:

```sh
CHROME_FOR_TESTING=/path/to/chrome-headless-shell \
PCB_SCREENSHOTS=/tmp/room-screenshots \
node tests/test_room_webgl.cjs
```

`PLAYWRIGHT_MODULE` optionally points at an existing Playwright Core install. Omit `PCB_SCREENSHOTS` to skip images. The runner stays on the local scene modules, intercepts test requests without a web server and rejects external requests. It does not need Vercel, GitHub or Kiro credentials.

Chrome uses ANGLE's [SwiftShader CPU backend](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md). The test keeps Chrome's own sandbox on and uses real WebGL, the checked-in Three.js, a 390×844 touch viewport and native touch input. It selects machines via the shelf, taps the screwdriver, opens and dismisses each of the seven views, focuses the IBM board, rotates to landscape and back, and repeats teardown after resizing. The test checks the scene in isolation, not Vercel authentication, full app boot or real-phone GPU behaviour.
