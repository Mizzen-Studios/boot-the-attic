"""Pure policy layer for the Kiroween two-computer workbench.

This module contains two small, dependency-free policy helpers that an app can
consult BEFORE it decides to act. Both are deliberately fail-closed: when any
required information is missing, malformed, or ambiguous the answer is DENY.
Unknown information means denied, never assumed-free and never assumed-allowed.

IMPORTANT SAFETY NOTE
---------------------
These functions are *policy inputs*, not enforcement. They are:
  * NOT a filesystem or network sandbox,
  * NOT proof of live authentication or a live credit balance,
  * NOT a billing, purchasing, or model-execution mechanism.

A passing result means "the supplied snapshot is consistent with the free, no‑
charge conditions we require"; it is not a promise that a later real call will
succeed or stay free. The embedding application MUST independently enforce
isolation, authentication, and these decisions before taking any action. This
layer never buys credits, never enables overages, never alters billing, and
never falls back to paid inference.

The getUsage data shape consumed by :func:`free_credit_gate` is illustrative;
the values seen there are not a promise of any future balance.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

__all__ = [
    "CreditDecision",
    "free_credit_gate",
    "LearningPolicy",
    "PolicyError",
]


class PolicyError(ValueError):
    """Raised for programmer errors constructing a policy (not usage data)."""


@dataclass(frozen=True)
class CreditDecision:
    """Structured, fail-closed result of :func:`free_credit_gate`.

    ``allowed`` is only True when every free-plan condition held and enough
    free credits remain. ``remaining_free_credits`` is a best-effort non‑
    negative number when it could be computed, otherwise ``None``.
    """

    allowed: bool
    reason: str
    remaining_free_credits: float | None = None


def _is_real_number(value: Any) -> bool:
    """True only for a genuine finite int/float. Rejects bool and non-finite."""
    if isinstance(value, bool):
        return False
    if not isinstance(value, (int, float)):
        return False
    try:
        return math.isfinite(float(value))
    except (OverflowError, ValueError):
        return False


def _deny(reason: str) -> CreditDecision:
    return CreditDecision(allowed=False, reason=reason, remaining_free_credits=None)


def free_credit_gate(usage: Any, minimum_remaining: float = 20) -> CreditDecision:
    """Fail-closed gate deciding whether free inference may proceed.

    Requires an exact KIRO FREE, non-enterprise account with overages and
    overage capability disabled, no add-on (purchased) credits, and no positive
    overage charges or current overages. Computes the remaining base CREDIT
    allowance plus any unexpired bonus credits and requires at least
    ``minimum_remaining`` free credits.

    This never purchases credits, never enables overages, and never permits a
    paid fallback. Any missing/invalid field yields a denial.
    """
    if not _is_real_number(minimum_remaining) or minimum_remaining < 0:
        # Programmer-supplied threshold must be sane; treat as fail-closed.
        return _deny("invalid_minimum_remaining")

    if not isinstance(usage, dict):
        return _deny("usage_not_object")

    # --- Plan identity: must be exactly free, non-enterprise, no overages. ---
    if usage.get("planName") != "KIRO FREE":
        return _deny("plan_not_free")
    for key in ("isEnterprise", "overagesEnabled", "overageCapable"):
        value = usage.get(key)
        if value is not False:  # Must be present and literally False.
            return _deny(f"{key}_not_false")

    # --- Add-on (purchased) credits must be an explicit empty list. ---
    addons = usage.get("addOnCredits")
    if not isinstance(addons, list):
        return _deny("addon_credits_malformed")
    if addons:
        return _deny("purchased_credits_present")

    # --- Base CREDIT allowance from usageBreakdowns. ---
    breakdowns = usage.get("usageBreakdowns")
    if not isinstance(breakdowns, list) or not breakdowns:
        return _deny("usage_breakdowns_malformed")

    credit_row: dict[str, Any] | None = None
    for row in breakdowns:
        if not isinstance(row, dict):
            return _deny("usage_breakdown_entry_malformed")
        resource = row.get("resourceType")
        if resource == "CREDIT":
            if credit_row is not None:
                return _deny("duplicate_credit_breakdown")
            credit_row = row
            if any(key not in row for key in ("currentOverages", "overageCharges")):
                return _deny("credit_overage_accounting_missing")
        # Any overage charges anywhere mean this is not a clean free account.
        for charge_key in ("overageCharges", "currentOverages"):
            if charge_key in row:
                charge = row.get(charge_key)
                if not _is_real_number(charge) or charge < 0:
                    return _deny(f"{charge_key}_invalid")
                if charge > 0:
                    return _deny("overage_charges_present")

    if credit_row is None:
        return _deny("credit_breakdown_missing")

    used = credit_row.get("used")
    limit = credit_row.get("limit")
    if not _is_real_number(used) or not _is_real_number(limit):
        return _deny("credit_amounts_invalid")
    if used < 0 or limit < 0:
        return _deny("credit_amounts_negative")
    if used > limit:
        return _deny("credit_accounting_invalid")

    base_remaining = float(limit) - float(used)

    # --- Unexpired bonus credits (daysUntilExpiry > 0). ---
    bonus = usage.get("bonusCredits")
    if not isinstance(bonus, list):
        return _deny("bonus_credits_malformed")

    bonus_remaining = 0.0
    for entry in bonus:
        if not isinstance(entry, dict):
            return _deny("bonus_credit_entry_malformed")
        b_used = entry.get("used")
        b_total = entry.get("total")
        days = entry.get("daysUntilExpiry")
        if not _is_real_number(b_used) or not _is_real_number(b_total) or not _is_real_number(days):
            return _deny("bonus_credit_amounts_invalid")
        if b_used < 0 or b_total < 0:
            return _deny("bonus_credit_amounts_negative")
        if b_used > b_total:
            return _deny("bonus_credit_accounting_invalid")
        if days > 0:  # Expired or expiring-now bonuses contribute nothing.
            bonus_remaining += float(b_total) - float(b_used)
            if not math.isfinite(bonus_remaining):
                return _deny("credit_total_not_finite")

    remaining = base_remaining + bonus_remaining
    if not math.isfinite(remaining):
        return _deny("credit_total_not_finite")
    if remaining < 0:  # Defensive; should not happen given checks above.
        return _deny("credit_accounting_invalid")

    if remaining < minimum_remaining:
        return CreditDecision(
            allowed=False,
            reason="insufficient_free_credits",
            remaining_free_credits=remaining,
        )

    return CreditDecision(
        allowed=True,
        reason="free_credits_available",
        remaining_free_credits=remaining,
    )


_MODES = frozenset({"build", "learn"})
_HELP_STYLES = frozenset({"hint", "explain", "check"})

# Actions the learner-mode policy understands. Anything else fails closed.
_ACTIONS = frozenset({
    "explain",            # Describe a concept in prose.
    "hint",              # Offer a nudge without writing the solution.
    "check_snapshot",    # Inspect a learner-supplied code snapshot.
    "propose_patch",     # Suggest an edit (never apply it).
    "apply_patch",       # Actually mutate the learner's program.
    "complete_program",  # Write the whole program for them.
    "switch_mode",       # Change build/learn mode.
    "run_host_command",  # Execute an arbitrary command on the host.
})


@dataclass(frozen=True)
class LearningPolicy:
    """Immutable tutoring policy for the optional retro "learn" mode.

    In ``learn`` mode the human types their own program; Kiro may explain,
    hint, and check a supplied snapshot but must never take over: no automatic
    edits, no applying patches, no completing the whole program, and no host
    command execution. In ``build`` mode Kiro may *propose* a patch, but
    actually applying it requires explicit per-change approval. A generic mode
    switch is never, by itself, approval to edit anything.

    Checking emulator/learner code is not the same as arbitrary host command
    execution and never implies it.
    """

    mode: str = "learn"
    help_style: str = "hint"

    def __post_init__(self) -> None:
        if self.mode not in _MODES:
            raise PolicyError(f"invalid mode: {self.mode!r}")
        if self.help_style not in _HELP_STYLES:
            raise PolicyError(f"invalid help_style: {self.help_style!r}")

    def with_mode(self, mode: str) -> "LearningPolicy":
        """Return a new policy in ``mode``. Switching modes grants no edit rights."""
        if mode not in _MODES:
            raise PolicyError(f"invalid mode: {mode!r}")
        return LearningPolicy(mode=mode, help_style=self.help_style)

    def decide(self, action: Any, *, approved: bool = False) -> CreditDecision:
        """Pure decision for a requested tutoring ``action``.

        ``approved`` represents an explicit, per-change human approval for this
        specific action. It is only meaningful for applying a proposed patch in
        build mode. Unknown actions or modes fail closed.
        """
        if self.mode not in _MODES:
            return _deny("invalid_mode")
        if not isinstance(action, str) or action not in _ACTIONS:
            return _deny("invalid_action")
        if not isinstance(approved, bool):
            return _deny("invalid_approval_flag")

        # Never execute arbitrary host commands from either mode. Checking a
        # learner code snapshot is a distinct, allowed action handled below.
        if action == "run_host_command":
            return _deny("host_command_denied")

        # Teaching actions are always permitted; they never mutate the program.
        if action in ("explain", "hint", "check_snapshot"):
            return CreditDecision(allowed=True, reason=f"allowed:{action}")

        # A mode switch is allowed as an action, but it is never edit approval.
        if action == "switch_mode":
            return CreditDecision(allowed=True, reason="allowed:switch_mode")

        if self.mode == "learn":
            # Learner stays in control of their own program.
            if action in ("apply_patch", "complete_program", "propose_patch"):
                return _deny("learn_mode_no_takeover")
            return _deny("invalid_action")

        # build mode.
        if action == "complete_program":
            return _deny("complete_program_denied")
        if action == "propose_patch":
            return CreditDecision(allowed=True, reason="allowed:propose_patch")
        if action == "apply_patch":
            if approved:
                return CreditDecision(allowed=True, reason="allowed:apply_patch_approved")
            return _deny("apply_patch_requires_approval")
        return _deny("invalid_action")
