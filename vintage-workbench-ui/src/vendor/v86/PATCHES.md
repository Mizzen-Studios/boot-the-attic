# Same-origin scheduling adaptation

Upstream: v86 commit `315b2b0b758703ef0e6cc7b4088d6068f83f3c20`, npm `0.5.473`.

The original `src/main.js` browser scheduler dynamically creates a `blob:` Worker. The workbench deliberately serves `worker-src 'self'`, so the original browser scheduler conflicts with the default CSP. Node's ordinary v86 scheduler takes a different branch and does not expose this problem.

This prototype changes only the scheduler's worker construction to a same-origin URL. `v86-yield-worker.js` contains the upstream scheduler's same timeout/postMessage logic, with original attribution. The outer module Worker and nested classic scheduling Worker are both same-origin. **The server CSP is unchanged; blob workers are not enabled.**

Preserved provenance:

- `libv86.upstream.mjs`: untouched official npm library, SHA-256 `f9f3b4cae7dafb882e10e51aae9137ec52d5aed5ffbc9026f9081c73bbaae4c8`.
- `libv86.mjs`: locally adapted library, SHA-256 `f7e8f83b0300eaa80aebbbdc6d381291ba4da8ad7766993f03ab30e338540143`.
- `apply-csp-patch.py`: verifies the exact upstream hash, requires exactly one matching scheduler fragment and reproduces the edited library deterministically.
- `scheduler-csp.patch`: equivalent unminified source change plus external-worker source, against the exact archived upstream tree. The full source archive is unchanged.
- `v86.wasm` and `v86-fallback.wasm` are unchanged official binaries. No local full rebuild of v86 is claimed. The library patch is a narrowly documented compiled-artifact edit, not a claim that Closure Compiler was rerun.

The untouched library/source also contain optional blob-worker support for compressed state/decompression features. This prototype does not invoke those features: guest images and firmware are ordinary in-memory byte arrays. Do not generalize this adaptation into a claim that every v86 feature works under the workbench CSP.

Verification: `tests/test_v86_browser_scheduler.cjs` hides Node's process global, installs a test Worker API, and makes `URL.createObjectURL` throw. The actual vendored library then takes its browser scheduler branch, starts the external worker, compiles the real NASM sample and executes input/pause/resume successfully in actual v86 WASM. HTTP route tests independently verify the external worker's MIME type and unchanged `worker-src 'self'`. This covers the scheduler branch and routing; **it is not real-browser CSP enforcement, GPU or Android QA**.
