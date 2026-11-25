import importlib.util
from pathlib import Path
import unittest

SPEC = importlib.util.spec_from_file_location(
    "check_pcb_connectivity", Path(__file__).resolve().parents[1] / "tools/check_pcb_connectivity.py"
)
assert SPEC is not None and SPEC.loader is not None
checker = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(checker)

XML = b"""<export><nets>
<net name="VBAT"><node ref="J1" pin="1"/><node ref="C1" pin="1"/></net>
<net name="GND"><node ref="J1" pin="2"/><node ref="C1" pin="2"/></net>
<net name="unconnected"><node ref="U1" pin="NC"/></net>
</nets></export>"""


class ConnectivityTests(unittest.TestCase):
    def check(self, *groups: list[list[str]]) -> checker.ConnectivityReport:
        return checker.compare(
            checker.schematic_nets(XML), checker.observed_groups({"groups": list(groups)})
        )

    def test_order_independent_and_explicit_isolation(self):
        report = self.check([["U1", "NC"]], [["C1", "2"], ["J1", "2"]], [["J1", "1"], ["C1", "1"]])
        self.assertFalse(any(report.values()))

    def test_open_and_short_detected_even_with_same_pin_count(self):
        report = self.check([["C1", "1"]], [["J1", "2"], ["C1", "2"], ["J1", "1"]], [["U1", "NC"]])
        self.assertEqual(report["opens"], {"VBAT": ["1", "2"]})
        self.assertEqual(report["shorts"], {"2": ["GND", "VBAT"]})
        self.assertEqual(report["missingPins"], [])

    def test_wrong_pad_detected(self):
        report = self.check([["J1", "1"], ["C1", "1"]], [["J1", "2"], ["C1", "2"]], [["U1", "MP"]])
        self.assertEqual(report["missingPins"], [("U1", "NC")])
        self.assertEqual(report["unexpectedPins"], [("U1", "MP")])

    def test_duplicate_pads_rejected(self):
        for groups in ([[["A", "1"], ["A", "1"]]], [[["A", "1"]], [["A", "1"]]]):
            with self.subTest(groups=groups), self.assertRaises(ValueError):
                checker.observed_groups({"groups": groups})
        with self.assertRaises(ValueError):
            checker.schematic_nets(XML.replace(b'ref="J1" pin="2"', b'ref="J1" pin="1"'))

    def test_malformed_evidence_rejected(self):
        for data in ({"groups": []}, {"groups": [[]]}, {"groups": [[["A", 1]]]}, {"groups": [[["A", ""]]]}):
            with self.subTest(data=data), self.assertRaises(ValueError):
                checker.observed_groups(data)
        for xml in (b"<!DOCTYPE export>" + XML, b"<export/>", XML.replace(b'GND', b'VBAT')):
            with self.subTest(xml=xml), self.assertRaises(ValueError):
                checker.schematic_nets(xml)



if __name__ == "__main__":
    unittest.main()
