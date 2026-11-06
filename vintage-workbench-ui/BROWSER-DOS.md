# Browser DOS vertical slice

This slice replaces server-side DOS execution with a real, owned browser Worker running DOSBox WebAssembly. It is independent of the previous token/server runtime and does not use `/api/live/*` or launch an OS process. The original `room.html` has not been changed; integration into the combined multi-machine room is a separate step.

## Run privately

From `vintage-workbench-ui`:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory src
```

Open `http://127.0.0.1:8766/browser-dos.html`. Use any ordinary static server that serves `.js` as JavaScript and `.wasm` as `application/wasm`. Opening `file://` is unsupported. No account, runtime token, backend API, cloud save service or paid service is required. Files are vendored; there is no third-party request during program execution.

If embedding under a content security policy, permit same-origin module scripts/workers and WebAssembly compilation (`wasm-unsafe-eval` where required). The adapter itself needs no `unsafe-eval`, blob worker or SharedArrayBuffer. Actual browser URL loading/CSP remain unverified in this environment.

## Files and integration contract

- `src/emulators/browser-dos.js`: reusable lifecycle adapter.
- `src/browser-dos.html`, `.css`, `browser-dos-page.js`: static 3D/flat-screen and mobile keyboard slice.
- `src/programs/dos/KEYPROOF.S`, `KEYPROOF.COM`, `build.sh`, `com.ld`: genuine original 8086 input/hex diagnostic and native binary.
- `src/vendor/js-dos`: exact pinned runtime, license, source archives and integrity manifest.

```js
const dos = createBrowserDosAdapter({
  onFrame(canvas) { scene.setFrame(canvas); },
  onStatus(status) { /* idle/loading/running/paused/stopping/error */ },
  onOutput(text) { /* actual DOS stdout */ }
});
await dos.start({ program: comBytes, filename: 'PROGRAM.COM' });
dos.key('KeyA', true); // KeyboardEvent.code
// Send key-up; never leave held keys on focus loss.
dos.key('KeyA', false);
dos.pause(true);
dos.pause(false);
await dos.stop(); // Worker terminated, including during startup.
await dos.dispose();
```

`onFrame` receives one owned reusable HTML canvas containing actual opaque DOSBox pixels. Consume it synchronously with `scene.setFrame(canvas)`/`drawImage`; copy it if retaining a historic frame. `status` includes `state`, `error`, `frames`, `width`, `height`, `runtime`, `version`, and `location`. `releaseKeys()` is also available. The adapter rejects unpinned runtime builds, invalid `.COM` sizes, command-injecting filenames, oversized framebuffers, stale callbacks and repeated start while active.

The custom same-origin Worker transport uses upstream `emulators.backend()` so cancellation can terminate startup immediately. Production code contains no Node runtime or native emulator call. Node is used only in the verification harness.

## Android behavior

The page is responsive, includes 44–48 px touch targets, a US ASCII text field, real emulated modifier keys and explicit arrow/Enter/Space/Escape controls. It does not depend on hardware key events or keyboard lock. Hidden tabs pause; switching focus, pausing and stopping release held keys. 3D failure leaves the real flat framebuffer usable.

This is an Android-oriented implementation, **not physical Android validation**. Touch keyboard behavior, browser Worker/CSP loading, WebGL appearance, latency, thermal impact and device memory still need device testing. Physical Android also needs an authorized reachable private static URL; this work did not deploy or tunnel the app publicly.

## Source/build boundaries

The default program is assembled ahead of time using GNU binutils. `build.sh` deterministically reproduces the committed `.COM`; the product page executes that actual binary in the browser. The separate compiler extension described in `BROWSER-NASM.md` now runs the full official NASM DOS compiler inside a disposable browser DOSBox WASM worker. The standalone `browser-dos.html` controls remain prebuilt/import; combined-room source editing should call `compileDos`. Users can import any size-valid `.COM` locally or use a separately authorized build service to obtain bytes for the adapter. Imported code stays local and is volatile. Existing native build code in the older workbench is not part of the product runtime.

The diagnostic prints each key's hexadecimal byte using DOS INT 21h and 8086 shift/mask arithmetic. It is real machine code, not a JavaScript imitation of DOS output. Native export can run in compatible DOS environments; physical 8086 hardware is untested. Audio is intentionally disabled in this vertical slice.

## Verification

```sh
node tests/test_browser_dos.cjs
node tests/test_browser_dos_wasm.cjs
node tests/test_browser_dos_adapter_wasm.cjs
node tests/test_room_scene.cjs
src/programs/dos/build.sh
```

- Adapter unit suite: 46 explicit assertions plus rejection checks, including cancellation before/after worker creation, stale completion, timeout, worker error, invalid frame, panic, focus key release, restart and disposal.
- Actual unchanged DOSBox WASM under Node computes `a → 0x61`, `Shift+B → 0x42`, and `Enter → 0x0D`, and emits multiple distinct 640×400 RGB frames.
- Actual unchanged browser worker under a Node worker_threads test shim exercises the same product adapter and real message/CPU/frame path. Two boots produce correct input output, RGBA frame hashes, pause/resume and two worker terminations. Canvas is a test double.
- Existing Three.js scene geometry/raycast test uses real Three math/geometry but a renderer double.
- Evidence JSON/logs are under `artifacts/browser-dos`.

### Verification boundary

No browser screenshot or physical Android run is claimed. A prior Chromium launch in this same executor failed before page load with `socket() failed: Operation not permitted` in `process_singleton_posix.cc`. The parent records that an earlier permitted escalation also failed. This slice did not repeat or bypass that restriction. Node worker/WASM execution is useful functional evidence, but it is not substituted for browser or GPU QA.

No Kiro requests, credits, purchases, public deployments, remote pushes or submissions were made in this slice. All new integration code and tests here are assistant-authored; original upstream runtime authorship is preserved.
