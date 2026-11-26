# Atari 800 mounted motherboard optical exhibit

The donor is the public-domain [original populated Atari 800 motherboard photographed by Evan-Amos](https://commons.wikimedia.org/wiki/File:Atari-800-Motherboard-Flat-Top.jpg). The 3420 × 4590 JPEG used by the packer has SHA-256 `a68cf44e2ee1d88da2080b2a6c209d3f9b4f084d944a0a1b73106a3d3adabce4`. Coordinates are coarse points in a 1000 × 1342 resampling of that photograph. Rendered heights, lead forms, bands and port pin geometry are proxies; no part values, signal mappings, exact manufacturing dimensions or hidden copper were inferred.

This fitted set contains 195 artwork-described packages and connectors, mainly the long exposed component rows and I/O section, plus the four original front controller ports. It replaces generic overlapping I/O/connectors and six placeholder passives. Existing POKEY, PIA, card sockets, upper carousel hardware and cartridge learning views remain. The opaque installed card guide still hides the area it actually covers.

The binary bright-ridge mask follows 30,076 lower component-face appearance pixels. The product only ships one-bit data, not the original image. Many tightly spaced donor paths remain visible across the I/O, processor and lower connector areas. Bright marks and incomplete spans may remain; do not use the mask for electrical continuity or claim the unseen area and reverse are reconstructed. Its geometry clips to the installed outline and does not intercept clicks. Batching merges the 3D fitted geometry by finish.

Reproduction:
```sh
python tools/pack_atari800_mainboard_optical.py /path/to/motherboard-native.jpg src/atari800-mainboard-optical-data.mjs
node --test tests/test_atari800_mainboard_optical.cjs
```
