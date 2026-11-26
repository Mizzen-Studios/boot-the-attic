# Game Boy installed DMG-CPU-04 front population

34 fitted body positions and an approximate **visible** front track mask are registered against the October 1990 Gekkio Unit #1 original, CPU board DMG-CPU-04 stamp 010-0007 W. Earlier generic CPU-04 surface dressing is disabled; the detached CPU-06 comparison remains separate. Body envelopes and colours are approximate; names that cannot be read confidently use location descriptions. Existing U1–U4 interactive labels remain. The optical surface does not receive clicks and has no inferred electrical net or route under components. No rear reconstruction or completeness claim is made: Gekkio's fitted original rear is largely obscured by a stamped shield; CPU-06 routing is not a replacement for this missing evidence.

## Provenance and deterministic rebuild

Source: [DMG Unit #1 by Gekkio](https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html), [front photograph](https://gbhwdb.gekkio.fi/static/dmg/gekkio-1_03_mainboard_front.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The new optical mask and coordinate adaptation use CC BY-SA 4.0; independent code is distributed under the repository's code licence. Changes: sampled exposed solder-mask contrast, rejected silkscreen and major fitted footprints, thresholded and component-filtered, converted to a two-state overlay and registered to mainboard landmarks. Original pixels not shipped.

Run python tools/pack_dmg_cpu04_front.py front.jpg src/teardown-pcb/dmg-cpu04-observed-front.png (NumPy, SciPy, Pillow). The source hash is pinned and wrong-face files are rejected.

A solder-relief pass adds twelve separate visible front-facing metal lands above U1, including the six prominent arranged in two rows. Centres are read from the same pinned original (SHA-256 `ff7d1f42320fe1ae39c74688954408808c785f9ce3f940b32f2c638fd23436ec`); the adapted geometry is CC BY-SA 4.0. Their height is illustrative. The lands do not respond to input and no net identity, plated-hole depth or hidden trace is assumed.
