# Atari 800 10 KiB OS personality card, C012989 Rev E

This fitted 3D exhibit is the **AK414300** donor, revision **C012989 Rev E**, from the public-domain [Evan-Amos component face](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-10K-ROM.jpg). The native 4470 × 3210 JPEG SHA-256 is `f7cb7651bf0af2e1c805cf81fc89375bef7d40bb2c9647ac14e05c03e1e5b7d7`. The model shows the installed A401/C014599B, A403/C012499B and A402/C012399B ROMs as distinct inspector targets. The other placed packages are three support ICs (Z401, Z402, Z403) plus 17 observed axial parts or partly visible axial bodies, including right-side alternated cylindrical packages. Electrical values and functions for those axial parts are not inferred. Two photo-located circular mounting apertures and the keyed notch are open in the 3D laminate. Twenty-two photographed front contact centres reproduce at three thresholds; finger endpoints and widths are rough proxies.

The 48,505-pixel one-bit optical artwork follows bright board-coloured lines in the donor and is clipped to the 3D laminate. Bright-edge noise may remain, and some tracks end under fitted parts or beyond the image. It conveys appearance, not a measured netlist or a number of distinct tracks. No reverse face or extra parts are invented. Rendering reuses the processor-card package and mask renderer, with copper noninteractive and ROMs separately selectable.

```sh
python tools/pack_atari800_os_optical.py /path/to/rom.jpg src/atari800-os-optical-data.mjs
node --test tests/test_atari800_os_optical.cjs tests/test_atari800_cpu_optical.cjs tests/test_atari800_ram_optical.cjs
```

The card stays distinct from the separate pictured processor card, RAM card and motherboard: there is no evidence the images represent a single matched host. The mounted card is not a claim about exact installation height, geometry hidden by the card guide, or the solder-side layers.

The seated card also renders six slim 3D track fragments beside A401.
Their centres are located in the pinned 1120 × 804 working image; the
packer checks positive local photographic contrast against both flanks.
These are observed component-face snippets, not full nets, drawn above
the broader appearance mask in one object that does not intercept clicks.
They stop at visible landmarks or the cropped region. Width and apparent
brightness are proxies; nothing is inferred beneath A401 or on the reverse.
