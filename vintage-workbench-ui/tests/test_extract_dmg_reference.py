"""Tests for the offline trace reference extractor (no network dependencies)."""
import hashlib
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

MODULE = Path(__file__).resolve().parents[1] / "tools" / "extract_dmg_reference.py"
SPEC = importlib.util.spec_from_file_location("extract_dmg_reference", MODULE)
assert SPEC and SPEC.loader
pcb = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(pcb)


def fixture(count: int = 102, extra: str = "") -> bytes:
    parts = "".join(f'<path id="p{i}" i:label="N{i}" d="M 1 2 L 3 4 Z"/>' for i in range(count))
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:i="http://www.inkscape.org/namespaces/inkscape" '
        'viewBox="0 0 3900 1950"><g i:label="Background"><image href="unavailable.jpg"/></g>'
        '<g i:label="Supply" id="supply" style="fill:#ff0000;opacity:0.5"/>'
        '<g i:label="Traces" id="traces" transform="translate(1.25,-2.5)">'
        + parts + extra + '</g></svg>'
    ).encode()


class TraceExtractorTests(unittest.TestCase):
    def extract(self, raw: bytes, view: pcb.View = "both") -> bytes:
        expected = hashlib.sha256(raw).hexdigest()
        with patch.object(pcb, "SOURCE_SHA256", expected):
            return pcb.extract(raw, view)

    def test_preserves_geometry_and_drops_image(self):
        first = self.extract(fixture())
        self.assertEqual(first, self.extract(fixture()))
        r = ET.fromstring(first)
        self.assertEqual(r.get("viewBox"), "0 0 3900 1950")
        self.assertNotIn(b"unavailable.jpg", first)
        self.assertIn(b"CC BY 4.0", first)
        groups = r.findall(pcb.SVG + "g")
        self.assertEqual(groups[0].get("fill"), "#ff0000")
        self.assertEqual(groups[0].get("opacity"), "0.5")
        self.assertEqual(groups[1].get("transform"), "translate(1.25,-2.5)")
        paths = list(r.iter(pcb.SVG + "path"))
        self.assertEqual(len(paths), 102)
        self.assertEqual(paths[0].get("d"), "M 1 2 L 3 4 Z")
        self.assertEqual([n.get("data-label") for n in paths], [f"N{i}" for i in range(102)])

    def test_face_views_clip_without_splitting_compound_paths(self):
        compound = '<path id="compound" i:label="GND" d="M 20 5 L 30 8 Z M 2500 5 L 2510 8 Z"/>'
        raw = fixture(count=101, extra=compound)
        expected_d = "M 20 5 L 30 8 Z M 2500 5 L 2510 8 Z"
        for side, box in (("component", "0 0 1950 1950"), ("solder", "1950 0 1950 1950")):
            with self.subTest(side=side):
                result = ET.fromstring(self.extract(raw, side))
                self.assertEqual(result.get("viewBox"), box)
                self.assertEqual(result.get("data-board-face"), side)
                self.assertEqual(result.get("overflow"), "hidden")
                node = result.find(f".//{pcb.SVG}path[@id='compound']")
                self.assertEqual(node.get("d"), expected_d)

    def test_wrong_upstream_blob_is_refused(self):
        with self.assertRaisesRegex(ValueError, "pinned"):
            pcb.extract(fixture())

    def test_missing_contour_fails(self):
        with self.assertRaisesRegex(ValueError, "inventory"):
            self.extract(fixture(count=101))

    def test_duplicate_id_fails(self):
        with self.assertRaisesRegex(ValueError, "unique ID"):
            self.extract(fixture(extra='<path id="p0" i:label="second" d="M 1 2"/>'))

    def test_embedded_image_in_trace_group_fails(self):
        with self.assertRaisesRegex(ValueError, "Unexpected geometry element"):
            self.extract(fixture(extra='<image href="https://example.org/asset.svg"/>'))

    def test_external_style_reference_fails(self):
        with self.assertRaisesRegex(ValueError, "Unsupported style"):
            self.extract(fixture(extra='<path id="p102" i:label="X" d="M 1 2" style="fill:url(https://example.org/x)"/>'))


if __name__ == "__main__":
    unittest.main()
