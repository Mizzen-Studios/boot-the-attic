from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from check_pcb_registration import measure


def fixture() -> dict[str, dict[str, dict[str, list[float]]]]:
    def sample(x: float, y: float) -> dict[str, list[float]]:
        return {"moving": [x, y], "fixed": [3 + 2 * y, 4 + 2 * x]}
    return {
        "fit": {"a": sample(0, 0), "b": sample(5, 0), "c": sample(5, 4)},
        "holdout": {"d": sample(1, 3), "e": sample(4, 3)},
    }


class RegistrationTests(unittest.TestCase):
    def test_explicit_y_reflection_with_rotation_and_scale(self) -> None:
        report, passed = measure(fixture(), "y", 1e-8)
        self.assertTrue(passed)
        self.assertAlmostEqual(report["scale"], 2)
        self.assertAlmostEqual(report["rotationDegrees"], 90)
        self.assertFalse(measure(fixture(), "none", 1e-8)[1])

    def test_holdout_does_not_influence_fit(self) -> None:
        original = fixture()
        altered = deepcopy(original)
        altered["holdout"]["d"]["fixed"][0] += 2
        baseline, _ = measure(original, "y", 1e-8)
        report, passed = measure(altered, "y", 0.9)
        self.assertFalse(passed)
        self.assertEqual(baseline["fitError"], report["fitError"])
        self.assertEqual(baseline["translation"], report["translation"])
        self.assertAlmostEqual(report["holdoutError"]["d"], 2)

    def test_rejects_fit_landmarks_that_do_not_span_board(self) -> None:
        data = fixture()
        data["fit"]["c"]["moving"] = [10, 0]
        with self.assertRaisesRegex(ValueError, "span both"):
            measure(data, "y", 1)

    def test_rejects_bad_input(self) -> None:
        for case in ("one holdout", "duplicate", "infinite", "tolerance"):
            data, tolerance = fixture(), 1.0
            if case == "one holdout":
                data["holdout"].pop("e")
            elif case == "duplicate":
                data["holdout"]["d"] = data["fit"]["a"]
            elif case == "infinite":
                data["holdout"]["d"]["moving"][1] = float("inf")
            else:
                tolerance = float("nan")
            with self.subTest(case=case), self.assertRaises(ValueError):
                measure(data, "y", tolerance)


if __name__ == "__main__":
    unittest.main()
