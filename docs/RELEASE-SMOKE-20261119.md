# Second Life release smoke checklist

[Login-protected browser preview](https://second-life-private-preview-624o4rpr6-ols-ols4.vercel.app/room.html) · Runtime `f9c44b6d586e33be6eb7468745c12f03c77b39bd` · [Primary judge route](../JUDGE-START-HERE.md)

## Verified on November 19

- The preview is Ready, its served build identity matches the pinned commit, and a signed-out browser was sent to Vercel sign-in. The previous preview remains available. This preview contains the full browser app; it does not deploy the optional private plan service or its older wrapper.
- The release input was assembled from all 784 tracked application files under `vintage-workbench-ui/src`, verified against the pinned Git blob identities. All 514 application paths enumerated by the hosting API match the submitted content hashes. The truncated hosting listing is not a deployed-byte audit of all 784.
- On a local HTTP server using those exact application bytes, Chrome built and reached Running on Game Boy, DOS, C64, Atari 800, NES, Atari 2600, and ZX Spectrum in the 2D fallback. It could not create a WebGL context. This is not a hosted interactive run or a full hardware compatibility test.
- The selected document storage and pointer suites passed: 31 runner entries, including a CLI-driven pointer suite with 58 assertions. Browser/device checks are separate.

## Before submission: desktop and phone

Record the exact URL, browser, device, and result. Start with a fresh disposable project; don't use personal firmware or media.

1. Sign in via Vercel and confirm the room and build identity load. Check that the old preview hasn't changed. Verify judge access separately before submission.
2. On a WebGL-capable desktop and a phone, enter the 3D room, switch a console from the shelf, and check the screen and controller at portrait and landscape sizes. With WebGL unavailable, the 2D fallback should remain usable.
3. Build each of the seven provided examples. Confirm the runtime actually reaches Running, responds to one control input and releases it when focus changes. One example isn't a compatibility claim.
4. Follow the NES judge route. Make one edit, predict the result, rebuild, and check the resulting emulator output or trace. Keep predictions and measured results distinct.
5. Make an unsaved edit and try switching machines. Cancel, confirm the text survived, then save, reload and reopen it. Repeat in a second tab using a disposable project to check the conflict prompt.
6. With a lawful writable Atari ATR or C64 D64 copy in a configured compatible runtime, try the explicit disk export and cancellation paths. Confirm original import bytes are untouched and no implicit save overwrites them. If the media isn't available, mark this untested.
7. Use the Kiro panel's reviewed manual handoff without sharing private project data. This is distinct from how Kiro was used to build the app; don't expect hosted sign-in or a private plan server here.
8. Open Licences, check at least one source and notice download, and log any remaining error rather than calling the release complete.

## Kiro contribution

Six named Kiro specialists supplied release assembly, pointer coverage, storage recovery, source-build coverage, CI gate coverage, and a manual smoke checklist. An initial six-wide launch exited before sending a model prompt, so we used smaller batches. We kept two pointer cases and three storage cases, adapted the smoke checklist, and used the release review to enforce the complete app manifest. We didn't merge overlapping source/CI tests or the speculative post-disposal assertion. No Work/Codex task or automated submission was used.
