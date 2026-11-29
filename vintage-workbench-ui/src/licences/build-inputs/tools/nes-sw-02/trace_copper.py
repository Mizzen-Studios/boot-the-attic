"""Local, scan-specific optical proof. Do not interpret as physical continuity."""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_erosion, binary_fill_holes, label, map_coordinates

import make_body as origin

FRONT = "96047b1e855b399bb8661aebad5615b823cf2bfc00163dbd2d6b80848cbd2be3"
REAR = "2091dccce89489aa15952fa88e9ca01ef4f925a812afd14cca05b82a9293b7c3"
for name, expected in (("front.png", FRONT), ("back.png", REAR)):
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest() == expected

rear = np.asarray(Image.open("back.png"), dtype=np.int16)
red, green, _ = np.moveaxis(rear[:, :, :3], 2, 0)
names = ("P6.5", "P6.2", "P6.1", "P6.4", "P6.3", "shield-left", "shield-right",
         "LED-anode", "LED-cathode", "reset-P6.4", "reset-P6.3",
         "power-left", "power-right", "power-top", "power-bottom")
expected_groups = [
    ("P6.1", "power-left", "power-bottom"), ("P6.2", "power-right", "power-top"),
    ("P6.3", "LED-anode", "reset-P6.3"), ("P6.4", "reset-P6.4"),
    ("P6.5", "LED-cathode"), ("shield-left",), ("shield-right",),
]
expected = {frozenset(group) for group in expected_groups}
centres = dict(zip(names, (p[2] for p in origin.points)))
yy, xx = np.indices(red.shape)
front_xy = np.c_[np.ones(xx.size), xx.ravel(), yy.ravel()] @ origin.reg
# Restrict analysis to a common inset of the face silhouette; edge copper remains unmeasured.
silhouette = map_coordinates(origin.fill.astype(np.uint8), front_xy[:, ::-1].T,
                             order=0).reshape(red.shape) > 0
interior = binary_erosion(silhouette, iterations=4)

def classify(threshold):
    eligible = interior & (green >= threshold) & ((green-red >= 15) | ((green >= 65) & (red < 155)))
    labels, count = label(eligible)
    groups = {}
    for name, (x, y) in centres.items():
        votes = np.bincount(labels[y-13:y+14, x-13:x+14].ravel(), minlength=count+1)
        votes[0] = 0
        assert votes.max() >= 15
        groups.setdefault(votes.argmax(), []).append(name)
    return labels, groups

for cutoff in (60, 62, 64):
    _, groups = classify(cutoff)
    assert {frozenset(g) for g in groups.values()} == expected, (cutoff, groups)
_, low = classify(58)
assert any({"P6.2", "P6.5"}.issubset(g) for g in low.values()), low

labels, groups = classify(62)
# Get the body openings on the rear coordinate grid; P6.2 was read from the rear.
front_holes = np.isin(origin.holes, [i for i in origin.hole_ids if i])
holes = map_coordinates(front_holes.astype(np.uint8), front_xy[:, ::-1].T,
                        order=0).reshape(red.shape) > 0
holes |= ((xx-92.5)/6.5)**2 + ((yy-228)/7)**2 <= 1
polygons = []
trace_keys = []
combined = np.zeros(red.shape, dtype=bool)
def contours(mask):
    rings = origin.contour_generator(z=mask.astype(float)).lines(.5)
    assert len(rings) == 1 and np.array_equal(rings[0][0], rings[0][-1])
    xy = rings[0][:-1]
    front = np.c_[np.ones(len(xy)), xy] @ origin.reg
    return np.rint((np.c_[np.ones(len(xy)), front] @ origin.tr)*1e6).astype(int).tolist()

for group, pads in groups.items():
    # Close small photographic artifacts per conductor, never across group identities.
    piece = labels == group
    other = (labels != group) & np.isin(labels, list(groups))
    filled = binary_fill_holes(binary_closing(piece, iterations=1)) & ~other & interior
    assert not np.any(filled & combined)
    assert label(filled)[1] == 1
    combined |= filled
    opening_labels, count = label(filled & holes)
    # Keep only enclosed drill openings, not unrelated surface discoloration.
    rings = [contours(filled)]
    for i in range(1, count+1):
        opening = opening_labels == i
        assert opening.sum() >= 40
        from scipy.ndimage import binary_dilation
        assert np.all(filled[binary_dilation(opening)]), (pads, i)
        rings.append(contours(opening))
    assert len(rings) == len(pads) + 1, (pads, len(rings))
    polygons.append(rings)
    named = [pad for pad in pads if pad.startswith(("P6.", "shield-"))]
    assert len(named) == 1
    trace_keys.append("net-" + named[0].lower().replace(".", "-"))
    print(pads, int(filled.sum()), "px")
assert sum(len(p)-1 for p in polygons) == len(centres)
# One component per conductor after photographic cleanup, without bridges between them.
assert label(combined)[1] == 7
data = json.loads(Path("body.json").read_text())
data["surfaces"]["backCopper"] = polygons
data["backCopperTraceKeys"] = trace_keys
data["sourceSha256"] = hashlib.sha256(Path("front.png").read_bytes() + Path("back.png").read_bytes()).hexdigest()
data["sourceNotes"] = "Optical proof: inset rear regions, estimated boundaries, donor-calibrated XY, provisional thickness; no plating or components."
Path("body-and-copper.json").write_text(json.dumps(data, separators=(',',':'))+'\n')
