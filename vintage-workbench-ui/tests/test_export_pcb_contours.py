from importlib.util import find_spec
from pathlib import Path
import sys
import unittest

if find_spec("pcbnew") is None:
    raise unittest.SkipTest("KiCad pcbnew Python binding is required for contour tests")

import pcbnew as pcb

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from export_pcb_contours import export


class ContourExportTests(unittest.TestCase):
    def test_round_drill_and_oblong_slot_are_both_subtracted(self) -> None:
        board = pcb.BOARD()
        board.SetCopperLayerCount(2)
        outline = pcb.PCB_SHAPE(board)
        outline.SetShape(pcb.SHAPE_T_RECT)
        outline.SetLayer(pcb.Edge_Cuts)
        outline.SetStart(pcb.VECTOR2I(0, 0))
        outline.SetEnd(pcb.VECTOR2I(20_000_000, 20_000_000))
        board.Add(outline)

        footprint = pcb.FOOTPRINT(board)
        footprint.SetReference("J1")
        board.Add(footprint)
        for n, x, dy, shape in (
            ("1", 5_000_000, 1_000_000, pcb.PAD_DRILL_SHAPE_CIRCLE),
            ("2", 15_000_000, 3_000_000, pcb.PAD_DRILL_SHAPE_OBLONG),
        ):
            pad = pcb.PAD(footprint)
            pad.SetNumber(n)
            pad.SetPosition(pcb.VECTOR2I(x, 10_000_000))
            pad.SetAttribute(pcb.PAD_ATTRIB_PTH)
            pad.SetLayerSet(pcb.PAD.PTHMask())
            pad.SetSize(pcb.F_Cu, pcb.VECTOR2I(2_000_000, 4_000_000))
            pad.SetDrillShape(shape)
            pad.SetDrillSize(pcb.VECTOR2I(1_000_000, dy))
            footprint.Add(pad)

        result = export(board)
        self.assertEqual(result["counts"]["padDrills"], 2)
        self.assertEqual(result["counts"]["bodyOpenings"], 2)
        section, = result["surfaces"]["body"]
        slot = next(ring for ring in section[1:] if min(x for x, _ in ring) > 10_000_000)
        span_x = max(x for x, _ in slot) - min(x for x, _ in slot)
        span_y = max(y for _, y in slot) - min(y for _, y in slot)
        self.assertAlmostEqual(span_x, 1_000_000, delta=10_000)
        self.assertAlmostEqual(span_y, 3_000_000, delta=10_000)


if __name__ == "__main__":
    unittest.main()
