"""Assistant-added adversarial checks after recovery of Kiro's original output."""
import copy
import json
from pathlib import Path
import unittest

from workbench_policy import free_credit_gate


class HardenedCreditGateTests(unittest.TestCase):
    def setUp(self):
        path = Path(__file__).resolve().parents[1] / 'evidence/credits-after.json'
        self.usage = json.loads(path.read_text())

    def test_missing_charge_accounting_fails_closed(self):
        for key in ('currentOverages', 'overageCharges'):
            with self.subTest(key=key):
                usage = copy.deepcopy(self.usage)
                del usage['usageBreakdowns'][0][key]
                self.assertFalse(free_credit_gate(usage).allowed)

    def test_huge_integer_denied_without_exception(self):
        self.usage['bonusCredits'][0]['total'] = 10 ** 1000
        self.assertFalse(free_credit_gate(self.usage).allowed)

    def test_finite_entries_overflowing_sum_denied(self):
        self.usage['bonusCredits'] = [
            {'used': 0, 'total': 1e308, 'daysUntilExpiry': 1} for _ in range(3)]
        self.assertFalse(free_credit_gate(self.usage).allowed)

    def test_base_and_bonus_overflow_denied(self):
        self.usage['usageBreakdowns'][0].update(used=0, limit=1e308)
        self.usage['bonusCredits'] = [{'used': 0, 'total': 1e308, 'daysUntilExpiry': 1}]
        self.assertFalse(free_credit_gate(self.usage).allowed)

    def test_huge_minimum_denied_without_exception(self):
        self.assertFalse(free_credit_gate(self.usage, minimum_remaining=10**1000).allowed)


if __name__ == '__main__':
    unittest.main()
