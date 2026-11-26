# Atari 800 original motherboard: left edge foil fragments

Seven thin parallel runs remain visible next to the card guide in the public-domain [Evan-Amos motherboard donor](https://commons.wikimedia.org/wiki/File:Atari-800-Motherboard-Flat-Top.jpg). The new geometry covers only exposed bright centerlines in the 1000 × 1342 donor frame, from y=568–667. This strip is above the lower-board optical mask; the two do not retrace one another. Positions and representative widths are approximate. Each fragment ends before obscured bends; no terminals, net IDs, continuity or hidden foil are asserted. Geometry batches in one inert mesh over the seated laminate and does not intercept clicks.

For the pinned 3420 × 4590 original, the checker samples local medial brightness contrast and confirms seven medians of 98.84–131.69 on a 0–255 scale. It rejects alternate files by digest.

```sh
python tools/check_atari800_mainboard_left_routes.py motherboard-native.jpg src/atari800-mainboard-left-routes.mjs
node --test tests/test_atari800_mainboard_optical.cjs tests/test_atari800_installed_cards.cjs
```
