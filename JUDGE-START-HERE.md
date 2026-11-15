# SECOND LIFE: make old machines do something new

**Private review checkpoint. Not publicly released or submitted.** Written against base commit `b66414218d908e15655f62aebdfb8a0698538469` (tree `fedfa003280bc3ef227be73f3b0e9155674c9e1a`).

SECOND LIFE is a browser-local workroom for learners and retro creators. You change an original drawing or map, or licensed source, compile a native program, see real emulator output, keep editable work and verify bounded behavior. It has seven supported development lanes. Seven lanes are not seven complete emulators; see the [machine registry](vintage-workbench-ui/MACHINE-REGISTRY.md).

## Primary journey: your sprite, your route, a verified NES cartridge

1. **Open the room.** From the repository root run `python3 vintage-workbench-ui/serve.py --port 8779`, then open http://127.0.0.1:8779/room.html. Keep the complete source, vendor and licence tree. Alternatively, open the existing access-approved protected preview. Choose **Full workspace** if the screen is cramped. Save or export unsaved work before switching or resetting, and keep the confirmations.
2. **Choose NES, then draw.** Select Nintendo NES before creating or proving the route. Open **Start here > Draw a game** and set **What should your drawing become?** to **Playable signal quest**. A fresh page starts with the Signal spark seed. When revisiting, save your drawing and world first, then use **Start from a shape > Signal spark > Load seed (undoable)** and **Restore seed world**. Set **Paint index** to 3 and paint row 1, column 1 of the 8×8 drawing. Keep the seed map. The active console is NES; **Make source for** is a separate source-generation selector and is not needed for this proof path.
3. **Test map.** Focus the playtest board, not the editable map grid. Use arrow keys or the **Move up/down/left/right** buttons. Enter: Left 1 (blocked), Right 4, Down 7, Left 2, Down 1, Right 10, Up 1, Down 1, Right 1. Editor simulation is not native evidence.
4. **Verify route on NES.** This uses ca65/ld65 and an isolated production JSNES replay. Expect 28 matched attempts, 0 signals remaining and exit reached. Inspect the 29 native comparisons and the actual replay frame and identities. Verification leaves editor source and the live game unchanged.
5. **Keep and reopen.** **Save challenge** downloads title, map, drawing and route only, with no proof. Confirm the file exists. Use **Open challenge file (JSON, up to 16 KiB)**, inspect the map, player, path and complete text alternative, and choose **Cancel**; nothing is replaced. Reopen it and choose **Replace map, drawing and route**. Map and sprite undo are separate, and the previous route is replaced. All old proof is discarded, even for an identical import, so run **Verify route on NES** again. A challenge file is not an editable source project or a native cartridge. Before leaving Foundry, use **Download NES cartridge**, **Download exact source** and **Download verification receipt** from the fresh proof. The receipt is unsigned, not imported proof. Closing Foundry or editing its inputs clears verification.
6. **Play this verified NES cartridge.** This explicit, guarded launch puts the exact verified bytes in the live game, starting from RESET, not at the route finale. It preserves replacement protections and editor source. Use **View running screen** or **Room** if needed, then **Focus keyboard**. NES arrows move one tile per press; Z restarts. **Build & run** instead builds the current editor source, so do not use it to launch this proof.

**Evidence for this recipe.** Test `vintage-workbench-ui/tests/test_judge_journey_native.mjs` passed in Node with the production ca65/ld65 and JSNES. The recipe above produced 28 attempts, 27 moves, 1 blocked, 29 native checkpoints, all 3 signals collected, exit reached. Serializing and parsing the challenge, then running a new real compile and replay, gave identical input, source, cartridge and frame hashes. The log is [native-journey.log](docs/kiro-judge-docs-20261115/native-journey.log). This is Node evidence, not a browser run of this exact recipe. Only this route was checked, not all routes or physical hardware.

## Alternatives

**Start here > Remix SNEK** only selects the pinned licensed NES source in Library. **Open guided remix copy** or **Open editable copy** is a separate, explicit, guarded step. Then build the original, change one palette constant, rebuild, explain the result and save the project. The original licence stays. For the exact eight-step native export and reimport lesson, use **Start here > Explore Game Boy source**, with optional **Follow this byte**.

## Evidence boundaries

The [independent publication review](docs/START-HERE-PUBLICATION-REVIEW-20261115.md) records 428 tests plus six state/native cases on the b6641421 candidate. The separate 157 Room cases overlap other coverage. The native Game Boy round trip also verifies a 16-pixel change and identical exported/reimported frames.

Current local desktop checks cover Start here choices, dirty-source protection, Escape and focus; that reconstructed local 3D room was unavailable. Hosted UX acceptance is pending. Historical all-seven-target browser and 3D checks belong to their named commits, not automatically this build. Full clean-checkout validation, target-user effectiveness, physical mobile, assistive technology and physical hardware remain unestablished.

## Kiro

The static protected preview does not sign in to or run Kiro. Genuine development Kiro sessions are external tooling records, not live tutoring proof. Genuine Kiro proposals contributed to the capsule, visual preview and first-use entry. Reviewed integration, repairs and independent tests are identified separately in their records. Root `.kiro` files alone do not prove Kiro ran tools. Native compilation needs no Kiro account.

## Records

[Challenge capsule](docs/KIRO-CHALLENGE-CAPSULE-20261115.md), [challenge preview](docs/CHALLENGE-PREVIEW-20261115.md), [Start here report](docs/START-HERE-20261115.md), [publication review](docs/START-HERE-PUBLICATION-REVIEW-20261115.md), [world playback](WORLD-PLAYBACK-INTEGRATION-20261113.md), [Kiro provenance](KIRO-PROVENANCE.md), [release readiness](RELEASE-READINESS.md), [milestone history](README.md#milestone-history) and the [judge-guide authorship record](docs/KIRO-JUDGE-GUIDE-20261115.md). Older reports keep their own scope.
