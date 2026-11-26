# Atari 800 RAM card: exposed component-face artwork

The seated 16 KiB C014700 Rev F RAM board (AJ163851) now shows broader
front copper appearance reconstructed from the [public-domain original
photo by Evan-Amos](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg).
The exact 4500 × 3150 JPEG is bound by SHA-256
`4c3ba097f7d4f970b42517323a6c63b2e035c14cef1c92522f9d65f9e7d84083`.
The previous six independently traced right fan-out fragments remain.

The 1120 × 784 resampling identifies thin bright ridges on exposed green
substrate. It masks both mounting apertures, the fitted package bodies,
edge fingers, the paper label and major lettering. A narrow residual
bright edge may still appear; this is not a net map, a track count, or a
reconstruction of reverse/obscured copper. The published data is a
42,548-pixel one-bit mask, never the source photo. It clips to the
laminate shape and shares one inert texture across the three upright
RAM modules. The other two positions are representative duplicates
rather than evidence of identical original parts in one system.

Reproduce with:

```sh
python tools/pack_atari800_ram_copper.py /path/to/ram.jpg src/atari800-ram-optical-copper-data.mjs
node --test tests/test_atari800_ram_optical.cjs tests/test_atari800_installed_cards.cjs
```
