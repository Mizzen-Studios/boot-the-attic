# Atari 800 RAM-card component and copper placement pass

The **C014700 REV F** 16 KiB RAM card (sticker **AJ163851**) uses the same [Evan-Amos populated photograph](https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg) as the app. It is an independent detached card, not claimed to be fitted to the photographed app motherboard. All below are visible-side studies; optical placement does not establish genuine component height, pad geometry, artwork or electrical continuity.

- 12 identifiable IC bodies at their photographed positions: Z505–Z512 DRAM and the four labelled logic packages Z501–Z504. Package heights, lead spacing, and socket silhouettes are visualization proxies.
- 23 identifiable whole passive bodies, one separately marked partial body (C506, where the inventory sticker conceals the remainder), and 45 solder-fillet markers. Body finish and approximate height are proxy render choices. No hidden second joint for C504.
- Two observed mounting openings and 22 observed edge fingers; no fabricated duplicate face or generic 28-finger row.
- Six continuous visible trace fragments alongside Z505, transcribed from the pinned photograph and independently checked for local contrast in the photographed solder mask. The six medians are 35.50–45.67 of 255 on local band samples. Segment ends stop inside the observed area, not at invented pins, nets, or destinations. Remaining ambiguous and concealed routes are omitted.

The original author released the photograph into the public domain. No photo needed in this candidate; only projected shape data. The old RAM tooltip remains the single logical interactive region. Batched evidence detail does not intercept pointer selection and the seated motherboard view is unchanged.

Regenerate normalized evidence from the full source JPEG and pinned prior evidence:

```sh
python tools/measure_atari800_ram_runtime.py full-original-ram.jpg \
  docs/pcb-evidence/atari800-ram-rev-f-passives.json \
  docs/pcb-evidence/atari800-memory-card-faces.json > docs/pcb-evidence/atari800-ram-runtime.json
node --test tests/test_atari800_ram_optical.cjs
```
