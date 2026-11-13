# Play the route-verified NES cartridge

After **Test map → Verify route on NES** reports a match, the World Foundry offers **Play this verified NES cartridge**. This launches the exact captured cartridge through the workbench's existing NES runtime. It does not apply, rebuild, save, or overwrite the source editor or drawing.

If a different machine is selected, first choose **Choose NES to play**. The normal unsaved-source and media protection flows still apply. Switching does not play anything. Press Play separately when NES is selected.

The panel identifies NES, the captured cartridge/source/input hashes, attempt count, and whether that particular route reached the exit. The runtime diagnostics retain those identities. A matched incomplete route can be played, but it is explicitly labelled exit not reached.

## Safety and scope

- The bridge revalidates the result, captured generated source, route checkpoints and exact byte hashes before touching the current runtime. Mismatched proofs cannot authorize verified playback.
- Replacing a selected NES file or live run requires a separate in-app confirmation. Cancellation preserves the existing file and run. Unsaved editor source is preserved even when playing on the same machine.
- Hash checks and startup carry a current-result/abort guard. A new route, edited map/drawing, closed panel, changed source, new navigation, or superseding runtime invalidates an in-flight handoff.
- Failure or cancellation does not silently select a new cartridge. The previous selected native file/export identity is restored only if no newer import has replaced it. A stopped prior runtime is not claimed to have been restored.
- Live play begins at reset. It does not replay the recorded route or continue from the proof's final frame. Its future play can differ from the bounded recorded route.
- Normal **Focus keyboard**, arrow inputs and Escape release remain on the existing controls. The play controls wrap at compact widths and remain ordinary keyboard-accessible buttons.
- The receipt remains unsigned, local and route-limited. No physical NES, all-route, arbitrary-program, cloud execution or new emulator claim is made.

## Implementation and evidence

A genuine text-only Kiro session produced the preparation helper, expanded proof view and native/UI test drafts. Independent engineering review corrected identified defects and integrated guarded room playback. Exact originals and the review patch are retained in `artifacts/kiro-world-native-playback-authorship/`; see `../KIRO-WORLD-NATIVE-PLAYBACK-RUN.md`.

Real native tests compile with bundled ca65/ld65, verify the captured route in JSNES, prepare the exact cartridge, and confirm a fresh production core starts from reset before following the route. Room lifecycle tests use the actual controller with explicitly fake DOM/runtime transport and therefore are not browser acceptance. Browser/hosted release acceptance is tracked separately.
