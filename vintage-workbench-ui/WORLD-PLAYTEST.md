# World Foundry map playtest

In Create, choose **Playable signal quest**, then **Test map**. An explicitly
labelled editor simulation lets you try walls, locked exits, signal collection
and victory before compiling your native game. Use arrows while the map has
focus or the four named movement buttons. Held keys do not repeat movement.

**Restart test** restores the captured map. **End test** returns to editing.
Editing, undo/redo, importing, closing, changing composition mode or applying
source ends an active test so stale simulations cannot be mistaken for the
current map. Invalid drafts remain editable and explain why a test cannot start.
The player and tiles are symbolic; this panel does not preview a machine's native
palette, artwork conversion or timing.

Editor simulation never changes the authored map, drawing, source or saved data.
It makes no network request and does not start an emulator. The separate explicit
[Verify route on NES](WORLD-NATIVE-PROOF.md) action compiles your captured map and
replays up to 256 recorded attempts in a disposable native emulator, showing
actual state comparisons and exact exports. Use **Review source → choose
its machine → replace build entry → Build & run** to verify the actual generated
native game. A successful editor simulation is not proof of native execution.

The engine is an authentic Kiro contribution, with independently reviewed tests
and separately attributed assistant UI integration. See
[the contribution record](../KIRO-WORLD-PLAYTEST-RUN.md) for exact provenance and
verification limits.
