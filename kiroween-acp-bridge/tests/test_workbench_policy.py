"""Deterministic unit tests for the pure workbench policy layer.

These exercise realistic free/paid/bonus scenarios and prove the tutoring
policy fails closed. They assert policy *inputs* only; they do not and cannot
verify a live balance, authentication, or any sandbox. No network, filesystem
mutation, or Kiro process is involved.
"""
import copy
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from workbench_policy import (  # noqa: E402
    CreditDecision,
    LearningPolicy,
    PolicyError,
    free_credit_gate,
)


def base_usage():
    """A clean free account with a healthy unexpired Kiroween bonus."""
    return {
        "planName": "KIRO FREE",
        "overagesEnabled": False,
        "overageCapable": False,
        "isEnterprise": False,
        "usageBreakdowns": [
            {"resourceType": "CREDIT", "used": 50, "limit": 50,
             "currentOverages": 0, "overageCharges": 0},
        ],
        "bonusCredits": [
            {"name": "kiroween-2026", "used": 12.55, "total": 4000,
             "daysUntilExpiry": 56},
        ],
        "addOnCredits": [],
    }


class FreeCreditGateTests(unittest.TestCase):
    def test_monthly_exhausted_but_bonus_available(self):
        # Base is fully used (50/50) yet a large unexpired bonus remains.
        result = free_credit_gate(base_usage())
        self.assertTrue(result.allowed)
        self.assertEqual(result.reason, "free_credits_available")
        self.assertAlmostEqual(result.remaining_free_credits, 4000 - 12.55)

    def test_exhausted_bonus_denies(self):
        usage = base_usage()
        usage["bonusCredits"][0]["used"] = 4000  # Bonus fully consumed.
        result = free_credit_gate(usage)
        self.assertFalse(result.allowed)
        self.assertEqual(result.reason, "insufficient_free_credits")
        self.assertEqual(result.remaining_free_credits, 0.0)

    def test_expired_bonus_not_counted(self):
        usage = base_usage()
        usage["bonusCredits"][0]["daysUntilExpiry"] = 0  # Expired now.
        result = free_credit_gate(usage)
        self.assertFalse(result.allowed)
        self.assertEqual(result.reason, "insufficient_free_credits")
        self.assertEqual(result.remaining_free_credits, 0.0)

    def test_negative_days_bonus_not_counted(self):
        usage = base_usage()
        usage["bonusCredits"][0]["daysUntilExpiry"] = -3
        result = free_credit_gate(usage)
        self.assertFalse(result.allowed)
        self.assertEqual(result.remaining_free_credits, 0.0)

    def test_base_remaining_enough_without_bonus(self):
        usage = base_usage()
        usage["usageBreakdowns"][0]["used"] = 10  # 40 base remaining.
        usage["bonusCredits"] = []
        result = free_credit_gate(usage)
        self.assertTrue(result.allowed)
        self.assertEqual(result.remaining_free_credits, 40.0)

    def test_missing_plan_name_denies(self):
        usage = base_usage()
        del usage["planName"]
        self.assertFalse(free_credit_gate(usage).allowed)

    def test_missing_breakdowns_denies(self):
        usage = base_usage()
        del usage["usageBreakdowns"]
        self.assertEqual(free_credit_gate(usage).reason, "usage_breakdowns_malformed")

    def test_missing_overage_flags_deny(self):
        for key in ("isEnterprise", "overagesEnabled", "overageCapable"):
            usage = base_usage()
            del usage[key]
            result = free_credit_gate(usage)
            self.assertFalse(result.allowed, key)
            self.assertEqual(result.reason, f"{key}_not_false")

    def test_paid_overages_enabled_denies(self):
        usage = base_usage()
        usage["overagesEnabled"] = True
        self.assertEqual(free_credit_gate(usage).reason, "overagesEnabled_not_false")

    def test_overage_capable_denies(self):
        usage = base_usage()
        usage["overageCapable"] = True
        self.assertEqual(free_credit_gate(usage).reason, "overageCapable_not_false")

    def test_enterprise_denies(self):
        usage = base_usage()
        usage["isEnterprise"] = True
        self.assertEqual(free_credit_gate(usage).reason, "isEnterprise_not_false")

    def test_wrong_plan_name_denies(self):
        usage = base_usage()
        usage["planName"] = "KIRO PRO"
        self.assertEqual(free_credit_gate(usage).reason, "plan_not_free")

    def test_purchased_credits_denies(self):
        usage = base_usage()
        usage["addOnCredits"] = [{"name": "bought", "total": 100}]
        self.assertEqual(free_credit_gate(usage).reason, "purchased_credits_present")

    def test_addon_credits_wrong_type_denies(self):
        usage = base_usage()
        usage["addOnCredits"] = {}
        self.assertEqual(free_credit_gate(usage).reason, "addon_credits_malformed")

    def test_positive_overage_charges_deny(self):
        usage = base_usage()
        usage["usageBreakdowns"][0]["overageCharges"] = 5
        self.assertEqual(free_credit_gate(usage).reason, "overage_charges_present")

    def test_positive_current_overages_deny(self):
        usage = base_usage()
        usage["usageBreakdowns"][0]["currentOverages"] = 1
        self.assertEqual(free_credit_gate(usage).reason, "overage_charges_present")

    def test_nan_credit_denies(self):
        usage = base_usage()
        usage["usageBreakdowns"][0]["used"] = float("nan")
        self.assertEqual(free_credit_gate(usage).reason, "credit_amounts_invalid")

    def test_inf_limit_denies(self):
        usage = base_usage()
        usage["usageBreakdowns"][0]["limit"] = float("inf")
        self.assertEqual(free_credit_gate(usage).reason, "credit_amounts_invalid")

    def test_bool_numeric_denies(self):
        # bool is a subclass of int but must never be accepted as a number.
        usage = base_usage()
        usage["usageBreakdowns"][0]["used"] = True
        self.assertEqual(free_credit_gate(usage).reason, "credit_amounts_invalid")

    def test_bool_flag_as_number_in_bonus_denies(self):
        usage = base_usage()
        usage["bonusCredits"][0]["total"] = True
        self.assertEqual(free_credit_gate(usage).reason, "bonus_credit_amounts_invalid")

    def test_used_exceeds_limit_denies(self):
        usage = base_usage()
        usage["usageBreakdowns"][0]["used"] = 60
        self.assertEqual(free_credit_gate(usage).reason, "credit_accounting_invalid")

    def test_negative_used_denies(self):
        usage = base_usage()
        usage["usageBreakdowns"][0]["used"] = -1
        self.assertEqual(free_credit_gate(usage).reason, "credit_amounts_negative")

    def test_bonus_used_exceeds_total_denies(self):
        usage = base_usage()
        usage["bonusCredits"][0]["used"] = 5000
        self.assertEqual(free_credit_gate(usage).reason, "bonus_credit_accounting_invalid")

    def test_malformed_breakdown_entry_denies(self):
        usage = base_usage()
        usage["usageBreakdowns"].append("not-a-dict")
        self.assertEqual(free_credit_gate(usage).reason, "usage_breakdown_entry_malformed")

    def test_missing_credit_row_denies(self):
        usage = base_usage()
        usage["usageBreakdowns"] = [
            {"resourceType": "OTHER", "used": 1, "limit": 2,
             "currentOverages": 0, "overageCharges": 0},
        ]
        self.assertEqual(free_credit_gate(usage).reason, "credit_breakdown_missing")

    def test_malformed_bonus_entry_denies(self):
        usage = base_usage()
        usage["bonusCredits"] = [42]
        self.assertEqual(free_credit_gate(usage).reason, "bonus_credit_entry_malformed")

    def test_non_object_usage_denies(self):
        self.assertEqual(free_credit_gate(None).reason, "usage_not_object")
        self.assertEqual(free_credit_gate([]).reason, "usage_not_object")

    def test_invalid_minimum_remaining_denies(self):
        self.assertEqual(free_credit_gate(base_usage(), minimum_remaining=-1).reason,
                         "invalid_minimum_remaining")
        self.assertEqual(free_credit_gate(base_usage(), minimum_remaining=float("nan")).reason,
                         "invalid_minimum_remaining")
        self.assertEqual(free_credit_gate(base_usage(), minimum_remaining=True).reason,
                         "invalid_minimum_remaining")

    def test_result_is_structured(self):
        self.assertIsInstance(free_credit_gate(base_usage()), CreditDecision)

    def test_input_not_mutated(self):
        usage = base_usage()
        snapshot = copy.deepcopy(usage)
        free_credit_gate(usage)
        self.assertEqual(usage, snapshot)


class LearningPolicyTests(unittest.TestCase):
    def test_learn_mode_allows_teaching(self):
        policy = LearningPolicy(mode="learn", help_style="hint")
        for action in ("explain", "hint", "check_snapshot"):
            self.assertTrue(policy.decide(action).allowed, action)

    def test_learn_mode_denies_takeover(self):
        policy = LearningPolicy(mode="learn")
        for action in ("apply_patch", "complete_program", "propose_patch"):
            result = policy.decide(action)
            self.assertFalse(result.allowed, action)
            self.assertEqual(result.reason, "learn_mode_no_takeover")

    def test_learn_mode_denies_host_command(self):
        policy = LearningPolicy(mode="learn")
        self.assertEqual(policy.decide("run_host_command").reason, "host_command_denied")

    def test_check_snapshot_is_not_host_command(self):
        # Checking learner code must not be conflated with host execution.
        policy = LearningPolicy(mode="learn")
        self.assertTrue(policy.decide("check_snapshot").allowed)
        self.assertFalse(policy.decide("run_host_command").allowed)

    def test_build_mode_proposes_but_does_not_auto_apply(self):
        policy = LearningPolicy(mode="build")
        self.assertTrue(policy.decide("propose_patch").allowed)
        denied = policy.decide("apply_patch")
        self.assertFalse(denied.allowed)
        self.assertEqual(denied.reason, "apply_patch_requires_approval")

    def test_build_mode_apply_requires_explicit_approval(self):
        policy = LearningPolicy(mode="build")
        approved = policy.decide("apply_patch", approved=True)
        self.assertTrue(approved.allowed)
        self.assertEqual(approved.reason, "allowed:apply_patch_approved")

    def test_build_mode_denies_complete_program(self):
        policy = LearningPolicy(mode="build")
        self.assertEqual(policy.decide("complete_program").reason, "complete_program_denied")

    def test_build_mode_host_command_denied(self):
        policy = LearningPolicy(mode="build")
        self.assertEqual(policy.decide("run_host_command").reason, "host_command_denied")

    def test_switching_mode_does_not_grant_edits(self):
        # Start in learn, switch to build: still no automatic apply.
        policy = LearningPolicy(mode="learn")
        switched = policy.with_mode("build")
        self.assertEqual(switched.mode, "build")
        # A generic switch_mode action is never edit approval.
        self.assertTrue(switched.decide("switch_mode").allowed)
        self.assertFalse(switched.decide("apply_patch").allowed)
        self.assertEqual(switched.decide("apply_patch").reason, "apply_patch_requires_approval")

    def test_switch_mode_action_is_not_approval(self):
        policy = LearningPolicy(mode="build")
        # Passing a switch through decide must not leak into apply approval.
        policy.decide("switch_mode")
        self.assertFalse(policy.decide("apply_patch").allowed)

    def test_policy_is_frozen(self):
        policy = LearningPolicy(mode="learn")
        with self.assertRaises(Exception):
            policy.mode = "build"  # type: ignore[misc]

    def test_invalid_mode_construction_fails(self):
        with self.assertRaises(PolicyError):
            LearningPolicy(mode="turbo")

    def test_invalid_help_style_construction_fails(self):
        with self.assertRaises(PolicyError):
            LearningPolicy(mode="learn", help_style="autowrite")

    def test_with_mode_rejects_invalid(self):
        policy = LearningPolicy(mode="learn")
        with self.assertRaises(PolicyError):
            policy.with_mode("nonsense")

    def test_invalid_action_fails_closed(self):
        policy = LearningPolicy(mode="learn")
        for bad in ("", "delete_everything", None, 123, ["hint"]):
            result = policy.decide(bad)
            self.assertFalse(result.allowed)
            self.assertEqual(result.reason, "invalid_action")

    def test_invalid_approval_flag_fails_closed(self):
        policy = LearningPolicy(mode="build")
        self.assertEqual(policy.decide("apply_patch", approved="yes").reason,
                         "invalid_approval_flag")


if __name__ == "__main__":
    unittest.main()
