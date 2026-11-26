# Atari 800 16 KiB RAM card: fitted passive placement study

The [Evan-Amos populated donor photograph](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg) depicts artwork **C014700 REV F**, sticker **AJ163851**, and is released into the public domain by the author. Existing IC and edge-finger evidence for this same specimen already uses the 1120 px resize and 20.5° rotation. The new evidence keeps that frame and records 23 visible passive package axes and projected widths plus 45 observed lead/solder-joint landmarks. The painted core of each of the 17 ochre capacitors reappeared across three thresholds (maximum centroid movement 0.889 aligned pixels). The two C504 fillets are not both visible; the sticker blocks the left joint. C506 is omitted because the sticker obscures its body and joint. No electrical type or value is inferred for the unusual glass packages at C521–C523.

The 3D study includes 23 individually named fitted-body proxies and all 45 separate solder landmarks. Dimensions are relative to the photo, not fabrication or mechanical fit data. Heights, shape profiles and substrate thickness are visual proxies. Approximate observed board perimeter and two bores are shown for orientation; small nicks, contact plating, ICs, unsighted lead bends, reverse and hidden copper are not reconstructed here. No release or runtime work was performed.

Regenerate from the original 4500 × 3150 JPEG; the tool rejects other inputs by SHA-256:

```sh
python tools/measure_atari800_ram_rev_f_passives.py original-ram.jpg --overlay review.png > atari800-ram-rev-f-passives.json
blender -b -P tools/render_atari800_ram_rev_f_passives.py -- atari800-ram-rev-f-passives.json study.glb study.png
python tools/verify_atari800_ram_rev_f_passives.py atari800-ram-rev-f-passives.json study.glb
```

The regeneration was byte-identical for JSON, an OS personality card photograph was rejected, the marked donor was checked visually, and all GLB body/joint translations and package projected widths were checked back against the evidence.
