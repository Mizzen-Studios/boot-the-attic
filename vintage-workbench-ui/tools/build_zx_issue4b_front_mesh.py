"""Create front-facing GLB study surfaces from original Issue 4B copper outlines.

Usage: python build_zx_issue4b_front_mesh.py source_a.json [source_b.json ...] out.glb
Requires Shapely 2.1+. Photo x/y maps to GLB X/Z; front is +Y.
All four segments are isolated optical observations, not complete electrical routes.
"""
from pathlib import Path
import sys

from build_pcb_optical_front import FrontStudy, emit_front_study, records as read_records

PHOTO_SHA = "0d2f64a6f5e7066df67222fd1d15f55f88434cd72a69a6d14bd290e72419eb3a"
# Nominal pitch from the separately verified Issue 4B memory study.
PX_PER_MM = 11.3048
DATUM_PX = (26,1511)
METRES_PER_PX = .001 / PX_PER_MM
CONFIG = FrontStudy(PHOTO_SHA, (2492,1570), PX_PER_MM, DATUM_PX,
                    "Pera Putnik", "Reuse not assessed", "Boot the Attic ZX optical surface study", 12)

def records(inputs):
    return read_records(inputs, CONFIG)

def emit(inputs):
    return emit_front_study(inputs, CONFIG)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    inputs = [Path(f).read_bytes() for f in sys.argv[1:-1]]
    blob = emit(inputs)
    with Path(sys.argv[-1]).open("xb") as out:
        out.write(blob)
