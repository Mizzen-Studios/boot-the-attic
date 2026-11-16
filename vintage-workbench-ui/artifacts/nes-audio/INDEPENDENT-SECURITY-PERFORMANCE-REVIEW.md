# Independent NES audio security/performance review

2026-11-16. Review by independent council product reviewer. No production files changed by this reviewer.

## Verdict
No blocking defect found in the reviewed candidate. Constructor cleanup correction was inspected and independently retested. This is scoped source/lifecycle/runtime evidence, not full browser or device acceptance.

## Verified scope
- No new remote endpoint, fetch, XHR or WebSocket in the changed NES modules. Worker/module loading is existing local-origin execution, not zero network for the entire app.
- AudioContext creation occurs only through explicit setMuted(false), wired to the Room sound button. ROM loading/frame execution never creates a sound device. APU PCM capture still runs while muted; this is intentional local emulation rather than audio activation.
- PCM is an even-length Float32Array, at most 8192 values (32 KiB), finite and within [-1,1], fixed 48 kHz. Worker transfers video/PCM buffers and existing one-frame-request/watchdog ownership is retained.
- Playback tracks at most 16 nodes. The scheduling threshold is 150 ms, but the upper scheduled end is approximately 235.34 ms ahead of context time, because one accepted buffer can add 4096/48000 seconds. Do not describe this as a strict 150 ms queue.
- Enable/mute/pause/stop and replacement races are generation/intent guarded. Pause drops pending PCM; stop/replacement closes the device. Audio playback failure mutes without failing video. Repeated disposal is safe in tested Web Audio contract.
- Constructor gain creation/connection failure now closes the allocated context. No upstream vendor modification is required by the feature.

## Independently executed
`node --test tests/test_nes_audio_independent.mjs tests/test_nes_audio_native.mjs`: 16 passed, 0 failed. Ten independent adversarial tests plus six native/constructor/equivalence tests. Includes genuine original-ROM ~440 Hz pulse output, warm-up silence, bounded deterministic batching, Worker transfer, constructor failure, and frame-120 video/full-memory baseline identity.

## Remaining limitations / regression risk
Real browser audible playback, mobile gesture/autoplay, long-session drift, audio-device suspension and perceived underrun/click quality remain unverified. The scheduling method can clear backlog rather than stretch audio, so heavily throttled devices may produce discontinuities. Tests prove PCM and lifecycle, not hardware-quality sound or broad commercial-ROM compatibility. Room sound controls were statically reviewed, not visually accepted. Muted runtime incurs PCM allocation/validation overhead; buffers are bounded but no mobile performance benchmark was run. No numerical judging score increase claimed.

## Reviewed identities (SHA-256)

- `src/emulators/nes-core.mjs`: `dd9ca7c389e4e7ef8f49655a8dde32952912b4f5c35d001cf68d78db1ced0bd5`
- `src/emulators/browser-nes-worker.js`: `74dec53d59617b4068bbfdfafd16c7111c3b88bb8630032bd357c61f39e26f31`
- `src/emulators/browser-nes.js`: `62f025ac98b4e54b2f936aaf60d13ff996ffd63b2f8b28b17b591c0739d57124`
- `src/emulators/nes-audio.mjs`: `8b17c6a7374fb462d12750796c3330569bdbb70fa54b453cdaaa3ac7a27c0e04`
- `src/room.js`: `f4c3d5fd220b7c781cad0c81a461eef00f8f3b506341a7c8aeed13406d9f028c`
- `src/room.html`: `e2089ffcaae97c024a1da75b2d187de7f4dd2127480ae346b4ecb4d2dece3789`
- `tests/test_nes_audio_independent.mjs`: `cf556843b1b090eaf1ea031a2873dcbd4c4f361b8716b480569d73df5fdd4c1b`
- `tests/test_nes_audio_native.mjs`: `b9e3909ee6438939b7907801ae790a6bbb1350c738ec2fe8ccfb335e5c6813e4`
