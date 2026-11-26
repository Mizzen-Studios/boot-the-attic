"""Generate a front GLB for the pinned IBM 5150 ISA ridge window.

python build_ibm5150_isa_gap_mesh.py ibm5150-isa-span.json study.glb
Shapely 2.1+. Scale is approximate: nominal 279.4 mm across roughly 3106
source px. This is not a claim about camera rectification or physical fit.
"""
from pathlib import Path
import sys

from build_pcb_optical_front import FrontStudy, emit_front_study
from trace_ibm5150_isa_gap import PIN

CONFIG = FrontStudy(PIN, (3206,2294), 3106/279.4, (655,1245),
                    "German", "CC BY-SA 3.0 (optical surfaces derived from the original photo; no texture embedded)",
                    "Boot the Attic IBM optical surface study", 13)

if __name__ == "__main__":
    src, out = map(Path,sys.argv[1:])
    with out.open("xb") as dest:
        dest.write(emit_front_study([src.read_bytes()], CONFIG))
