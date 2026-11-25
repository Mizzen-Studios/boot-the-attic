from importlib.util import find_spec
from pathlib import Path
import sys
import unittest

if find_spec("numpy") is None:
    raise unittest.SkipTest("NumPy is required for PCB mesh drill checks")

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from check_pcb_mesh_drills import Probe, drill_centres, obstructed

HEADER = "; FORMAT={-:-/ absolute / inch / decimal}\nINCH\nG90\nG05\n"


class DrillAuditTests(unittest.TestCase):
    def test_decimal_inch_hole_and_slot(self) -> None:
        probes = drill_centres(HEADER + "X0.5Y-1\nG00X0Y-1\nM15\nG01X1Y-1\nM16\n")
        self.assertEqual(probes, [Probe("hole", (12.7, 25.4)), Probe("slot", (12.7, 25.4))])

    def test_converts_metric_y_to_cad_plane(self) -> None:
        header = HEADER.replace("inch", "metric").replace("INCH", "METRIC")
        self.assertEqual(drill_centres(header + "X25Y-37\n"), [Probe("hole", (25, 37))])

    def test_refuses_unknown_and_incomplete_dialects(self) -> None:
        for data in (
            HEADER.replace("absolute", "relative") + "X1Y-1\n",
            HEADER + "G91\nX1Y-1\n",
            HEADER + "G00X0Y-1\nM15\nG01X1Y-1\n",
            HEADER + "X1Y-1G85X1Y-2\n",
        ):
            with self.subTest(data=data), self.assertRaises(ValueError):
                drill_centres(data)

    def test_probe_handles_both_triangle_windings(self) -> None:
        a = np.array([[0, 0], [5, 0]], dtype=np.float64)
        d1 = np.array([[2, 0], [0, 2]], dtype=np.float64)
        d2 = np.array([[0, 2], [2, 0]], dtype=np.float64)
        mesh = a, d1, d2, np.array([4, -4], dtype=np.float64)
        self.assertTrue(obstructed(mesh, (0.5, 0.5)))
        self.assertTrue(obstructed(mesh, (5.5, 0.5)))
        self.assertFalse(obstructed(mesh, (3.0, 0.5)))


if __name__ == "__main__":
    unittest.main()
