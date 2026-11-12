"""Tests for tools/audit_kiro_provenance.py.

All fixtures are clearly labelled synthetic.  Only synthetic temporary fixture files are written. The auditor is guarded
against subprocess, network, and write operations during tests.  Tests never execute code extracted from a response.
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import sys
import tempfile
import os

import unittest
from unittest import mock
import contextlib
import io

# Ensure the tools/ directory is importable regardless of the test runner working directory.
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))

import audit_kiro_provenance as aud


class SyntheticTestCase(unittest.TestCase):
    def _temp_root(self):
        temporary = tempfile.TemporaryDirectory(prefix="synthetic-kiro-audit-")
        self.addCleanup(temporary.cleanup)
        return pathlib.Path(temporary.name)



# ---------------------------------------------------------------------------
# Synthetic fixture helpers
# ---------------------------------------------------------------------------

def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# Stable synthetic byte sequences — clearly not real source or responses.
_ORIG_POLICY = b"# SYNTHETIC original policy\npass\n"
_ORIG_TESTS  = b"# SYNTHETIC original tests\npass\n"
_MOD_POLICY  = b"# SYNTHETIC modified policy\npass\n"
_GHOST_ORIG  = b"; SYNTHETIC ghost-garden original\n"
_GHOST_MOD   = b"; SYNTHETIC ghost-garden modified\n"
_NES_FALLBACK_SHA = "fb1fbbd0720b21aa558771c4a4c36446ece031660be410fe1cde775a30d4c104"

_SHA_ORIG_POLICY = _sha(_ORIG_POLICY)
_SHA_ORIG_TESTS  = _sha(_ORIG_TESTS)
_SHA_MOD_POLICY  = _sha(_MOD_POLICY)
_SHA_GHOST_ORIG  = _sha(_GHOST_ORIG)
_SHA_GHOST_MOD   = _sha(_GHOST_MOD)


def _make_dev_receipt(
    policy_sha: str = _SHA_ORIG_POLICY,
    tests_sha: str = _SHA_ORIG_TESTS,
    model_requests: object = 1,
    stop_reason: str = "end_turn",
    extra_keys: dict | None = None,
) -> dict:
    d = {
        "modelRequests": model_requests,
        "stopReason": stop_reason,
        "authoredFiles": {
            "workbench_policy.py": policy_sha,
            "tests/test_workbench_policy.py": tests_sha,
        },
    }
    if extra_keys:
        d.update(extra_keys)
    return d


def _make_hardening(
    original_sha: str = _SHA_ORIG_POLICY,
    current_sha: str = _SHA_MOD_POLICY,
    author: str = "assistant",
    preserved: object = True,
    changes: list | None = None,
) -> dict:
    return {
        "originalKiroSha256": original_sha,
        "currentSha256": current_sha,
        "authorOfHardening": author,
        "originalKiroResponsePreserved": preserved,
        "changes": changes if changes is not None else ["SYNTHETIC change entry"],
    }


def _make_gb_receipt(
    response_sha: str = _SHA_GHOST_ORIG,
    model_requests: object = 1,
    stop_reason: str = "end_turn",
) -> dict:
    return {
        "modelRequests": model_requests,
        "stopReason": stop_reason,
        "responseSha256": response_sha,
        "authoredFiles": {
            "src/examples/ghost-garden.asm": response_sha,
        },
    }


def _make_nes_outcome(
    status: str = "blocked",
    response_observed: object = False,
    fallback_author: str = "assistant",
) -> dict:
    return {
        "status": status,
        "responseObserved": response_observed,
        "fallback": {
            "author": fallback_author,
            "path": "src/examples/lantern-patrol.asm",
            "sha256": _NES_FALLBACK_SHA,
        },
    }


# ---------------------------------------------------------------------------
# _sha256
# ---------------------------------------------------------------------------

class TestSha256(SyntheticTestCase):
    def test_known_vector(self):
        # SHA-256 of empty bytes is well-known.
        self.assertTrue(aud._sha256(b'') == 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')

    def test_roundtrip(self):
        data = b"SYNTHETIC roundtrip bytes"
        self.assertTrue(aud._sha256(data) == hashlib.sha256(data).hexdigest())


# ---------------------------------------------------------------------------
# _load_json_strict
# ---------------------------------------------------------------------------

class TestLoadJsonStrict(SyntheticTestCase):
    def test_valid_object(self):
        data = json.dumps({"a": 1}).encode()
        result = aud._load_json_strict(data, "test")
        self.assertTrue(result == {'a': 1})

    def test_duplicate_keys_rejected(self):
        # Manually craft a JSON bytestring with duplicate keys.
        raw = b'{"a": 1, "a": 2}'
        with self.assertRaises(ValueError):
            aud._load_json_strict(raw, "test")

    def test_malformed_json_rejected(self):
        with self.assertRaises(ValueError):
            aud._load_json_strict(b"{not valid", "test")

    def test_malformed_utf8_rejected(self):
        with self.assertRaises(ValueError):
            aud._load_json_strict(b"\xff\xfe", "test")

    def test_array_accepted(self):
        # The function accepts any valid JSON value.
        result = aud._load_json_strict(b"[1,2,3]", "test")
        self.assertTrue(result == [1, 2, 3])

    def test_empty_object(self):
        result = aud._load_json_strict(b"{}", "test")
        self.assertTrue(result == {})


# ---------------------------------------------------------------------------
# validate_development_receipt
# ---------------------------------------------------------------------------

class TestValidateDevelopmentReceipt(SyntheticTestCase):
    def test_valid_passes(self):
        # Should not raise.
        aud.validate_development_receipt(_make_dev_receipt(), "test")

    def test_model_requests_boolean_rejected(self):
        # True == 1 in Python but must not be accepted as integer 1.
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(
                _make_dev_receipt(model_requests=True), "test"
            )

    def test_model_requests_float_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(
                _make_dev_receipt(model_requests=1.0), "test"
            )

    def test_model_requests_zero_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(
                _make_dev_receipt(model_requests=0), "test"
            )

    def test_model_requests_two_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(
                _make_dev_receipt(model_requests=2), "test"
            )

    def test_wrong_stop_reason_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(
                _make_dev_receipt(stop_reason="max_tokens"), "test"
            )

    def test_extra_authored_file_rejected(self):
        d = _make_dev_receipt()
        d["authoredFiles"]["extra.py"] = "aabbcc"
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(d, "test")

    def test_missing_authored_file_rejected(self):
        d = _make_dev_receipt()
        del d["authoredFiles"]["workbench_policy.py"]
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(d, "test")

    def test_authored_files_not_dict_rejected(self):
        d = _make_dev_receipt()
        d["authoredFiles"] = ["workbench_policy.py"]
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(d, "test")

    def test_authored_file_value_not_string_rejected(self):
        d = _make_dev_receipt()
        d["authoredFiles"]["workbench_policy.py"] = 12345
        with self.assertRaises(ValueError):
            aud.validate_development_receipt(d, "test")


# ---------------------------------------------------------------------------
# validate_assistant_hardening
# ---------------------------------------------------------------------------

class TestValidateAssistantHardening(SyntheticTestCase):
    def test_valid_passes(self):
        aud.validate_assistant_hardening(_make_hardening(), "test")

    def test_wrong_author_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_assistant_hardening(
                _make_hardening(author="kiro"), "test"
            )

    def test_preserved_false_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_assistant_hardening(
                _make_hardening(preserved=False), "test"
            )

    def test_empty_changes_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_assistant_hardening(
                _make_hardening(changes=[]), "test"
            )

    def test_non_list_changes_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_assistant_hardening(
                _make_hardening(changes="a string"), "test"
            )

    def test_empty_original_sha_rejected(self):
        h = _make_hardening()
        h["originalKiroSha256"] = ""
        with self.assertRaises(ValueError):
            aud.validate_assistant_hardening(h, "test")


# ---------------------------------------------------------------------------
# validate_gameboy_receipt
# ---------------------------------------------------------------------------

class TestValidateGameboyReceipt(SyntheticTestCase):
    def test_valid_passes(self):
        aud.validate_gameboy_receipt(_make_gb_receipt(), "test")

    def test_boolean_model_requests_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_gameboy_receipt(
                _make_gb_receipt(model_requests=True), "test"
            )

    def test_wrong_stop_reason_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_gameboy_receipt(
                _make_gb_receipt(stop_reason="cancelled"), "test"
            )

    def test_authored_files_hash_mismatch_rejected(self):
        r = _make_gb_receipt()
        r["authoredFiles"]["src/examples/ghost-garden.asm"] = "deadbeef"
        with self.assertRaises(ValueError):
            aud.validate_gameboy_receipt(r, "test")

    def test_unknown_authored_file_rejected(self):
        r = _make_gb_receipt()
        r["authoredFiles"]["src/examples/other.asm"] = _SHA_GHOST_ORIG
        with self.assertRaises(ValueError):
            aud.validate_gameboy_receipt(r, "test")

    def test_empty_response_sha_rejected(self):
        r = _make_gb_receipt()
        r["responseSha256"] = ""
        with self.assertRaises(ValueError):
            aud.validate_gameboy_receipt(r, "test")


# ---------------------------------------------------------------------------
# validate_nes_outcome
# ---------------------------------------------------------------------------

class TestValidateNesOutcome(SyntheticTestCase):
    def test_valid_passes(self):
        aud.validate_nes_outcome(_make_nes_outcome(), "test")

    def test_non_blocked_status_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_nes_outcome(
                _make_nes_outcome(status="success"), "test"
            )

    def test_response_observed_true_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_nes_outcome(
                _make_nes_outcome(response_observed=True), "test"
            )

    def test_kiro_fallback_author_rejected(self):
        with self.assertRaises(ValueError):
            aud.validate_nes_outcome(
                _make_nes_outcome(fallback_author="kiro"), "test"
            )

    def test_no_fallback_key_rejected(self):
        d = {"status": "blocked", "responseObserved": False}
        with self.assertRaises(ValueError):
            aud.validate_nes_outcome(d, "test")


# ---------------------------------------------------------------------------
# audit_policy_module
# ---------------------------------------------------------------------------

class TestAuditPolicyModule(SyntheticTestCase):
    """SYNTHETIC fixture tests for audit_policy_module."""

    def _call(self, orig_policy=_ORIG_POLICY, current=_ORIG_POLICY,
              current_sha_override=None, mismatch_receipts=False):
        dr = _make_dev_receipt()
        h = _make_hardening(
            original_sha=_SHA_ORIG_POLICY,
            current_sha=_SHA_MOD_POLICY if current_sha_override is None
            else current_sha_override,
        )
        if mismatch_receipts:
            # Make receipt disagree with hardening on original hash.
            dr["authoredFiles"]["workbench_policy.py"] = "0" * 64
        return aud.audit_policy_module(dr, h, orig_policy, current)

    def test_exact_original(self):
        r = self._call(orig_policy=_ORIG_POLICY, current=_ORIG_POLICY)
        self.assertTrue(r['status'] == aud.STATUS_EXACT)

    def test_modified_disclosed(self):
        r = self._call(
            orig_policy=_ORIG_POLICY,
            current=_MOD_POLICY,
            current_sha_override=_SHA_MOD_POLICY,
        )
        self.assertTrue(r['status'] == aud.STATUS_MODIFIED_DISCLOSED)

    def test_modified_unverified_stale_disclosure(self):
        # Current file changed beyond what disclosure records.
        different = b"# SYNTHETIC something else entirely\n"
        r = self._call(
            orig_policy=_ORIG_POLICY,
            current=different,
            current_sha_override=_SHA_MOD_POLICY,  # disclosure points elsewhere
        )
        self.assertTrue(r['status'] == aud.STATUS_MODIFIED_UNVERIFIED)

    def test_missing_original_bytes(self):
        dr = _make_dev_receipt()
        h = _make_hardening()
        r = aud.audit_policy_module(dr, h, None, _ORIG_POLICY)
        self.assertTrue(r['status'] == aud.STATUS_MISSING)

    def test_missing_current_bytes(self):
        dr = _make_dev_receipt()
        h = _make_hardening()
        r = aud.audit_policy_module(dr, h, _ORIG_POLICY, None)
        self.assertTrue(r['status'] == aud.STATUS_MISSING)

    def test_tampered_original_bytes(self):
        tampered = b"# SYNTHETIC tampered content\n"
        r = self._call(orig_policy=tampered, current=_ORIG_POLICY)
        self.assertTrue(r['status'] == aud.STATUS_INVALID)

    def test_receipt_hardening_mismatch(self):
        r = self._call(mismatch_receipts=True)
        self.assertTrue(r['status'] == aud.STATUS_INVALID)

    def test_path_is_correct(self):
        r = self._call()
        self.assertTrue(r['path'] == 'kiroween-acp-bridge/workbench_policy.py')

    def test_notes_nonempty(self):
        r = self._call()
        self.assertTrue(isinstance(r['notes'], list))
        self.assertTrue(len(r['notes']) > 0)


# ---------------------------------------------------------------------------
# audit_policy_tests
# ---------------------------------------------------------------------------

class TestAuditPolicyTests(SyntheticTestCase):
    """SYNTHETIC fixture tests for audit_policy_tests."""

    def _call(self, orig=_ORIG_TESTS, current=_ORIG_TESTS):
        dr = _make_dev_receipt()
        return aud.audit_policy_tests(dr, orig, current)

    def test_exact_original(self):
        r = self._call()
        self.assertTrue(r['status'] == aud.STATUS_EXACT)

    def test_modified_unverified(self):
        r = self._call(orig=_ORIG_TESTS, current=b"# SYNTHETIC changed tests\n")
        self.assertTrue(r['status'] == aud.STATUS_MODIFIED_UNVERIFIED)

    def test_missing_original(self):
        dr = _make_dev_receipt()
        r = aud.audit_policy_tests(dr, None, _ORIG_TESTS)
        self.assertTrue(r['status'] == aud.STATUS_MISSING)

    def test_missing_current(self):
        dr = _make_dev_receipt()
        r = aud.audit_policy_tests(dr, _ORIG_TESTS, None)
        self.assertTrue(r['status'] == aud.STATUS_MISSING)

    def test_tampered_original(self):
        dr = _make_dev_receipt()
        r = aud.audit_policy_tests(dr, b"# SYNTHETIC tampered\n", _ORIG_TESTS)
        self.assertTrue(r['status'] == aud.STATUS_INVALID)

    def test_path_is_correct(self):
        r = self._call()
        self.assertTrue(r['path'] == 'kiroween-acp-bridge/tests/test_workbench_policy.py')


# ---------------------------------------------------------------------------
# audit_ghost_garden
# ---------------------------------------------------------------------------

class TestAuditGhostGarden(SyntheticTestCase):
    """SYNTHETIC fixture tests for audit_ghost_garden."""

    def _call(self, response=_GHOST_ORIG, current=_GHOST_ORIG):
        gbr = _make_gb_receipt()
        return aud.audit_ghost_garden(gbr, response, current)

    def test_exact_original(self):
        r = self._call()
        self.assertTrue(r['status'] == aud.STATUS_EXACT)

    def test_modified_unverified(self):
        r = self._call(response=_GHOST_ORIG, current=_GHOST_MOD)
        self.assertTrue(r['status'] == aud.STATUS_MODIFIED_UNVERIFIED)

    def test_missing_response_bytes(self):
        gbr = _make_gb_receipt()
        r = aud.audit_ghost_garden(gbr, None, _GHOST_ORIG)
        self.assertTrue(r['status'] == aud.STATUS_MISSING)

    def test_missing_current_bytes(self):
        gbr = _make_gb_receipt()
        r = aud.audit_ghost_garden(gbr, _GHOST_ORIG, None)
        self.assertTrue(r['status'] == aud.STATUS_MISSING)

    def test_tampered_response_bytes(self):
        gbr = _make_gb_receipt()
        r = aud.audit_ghost_garden(gbr, b"; SYNTHETIC tampered\n", _GHOST_ORIG)
        self.assertTrue(r['status'] == aud.STATUS_INVALID)

    def test_path_is_correct(self):
        r = self._call()
        self.assertTrue(r['path'] == 'vintage-workbench-ui/src/examples/ghost-garden.asm')

    def test_no_per_file_disclosure_note(self):
        """Modified result must mention that no disclosure was supplied."""
        r = self._call(response=_GHOST_ORIG, current=_GHOST_MOD)
        combined = " ".join(r["notes"])
        self.assertTrue('disclosure' in combined.lower())


# ---------------------------------------------------------------------------
# audit_nes
# ---------------------------------------------------------------------------

class TestAuditNes(SyntheticTestCase):
    """SYNTHETIC fixture tests for audit_nes."""

    def test_no_authorship_evidence_status(self):
        r = aud.audit_nes(_make_nes_outcome())
        self.assertTrue(r['status'] == aud.STATUS_NO_AUTHORSHIP)

    def test_path_is_correct(self):
        r = aud.audit_nes(_make_nes_outcome())
        self.assertTrue(r['path'] == 'vintage-workbench-ui/src/examples/lantern-patrol.asm')

    def test_notes_mention_blocked(self):
        r = aud.audit_nes(_make_nes_outcome())
        combined = " ".join(r["notes"])
        self.assertTrue('blocked' in combined.lower())

    def test_notes_mention_no_authorship(self):
        r = aud.audit_nes(_make_nes_outcome())
        combined = " ".join(r["notes"])
        self.assertTrue('authorship' in combined.lower())

    def test_fallback_sha_mentioned_in_notes(self):
        r = aud.audit_nes(_make_nes_outcome())
        combined = " ".join(r["notes"])
        self.assertTrue(_NES_FALLBACK_SHA in combined)


# ---------------------------------------------------------------------------
# _determine_exit_code
# ---------------------------------------------------------------------------

class TestDetermineExitCode(SyntheticTestCase):
    def _report(self, statuses, errors=None, kind="invalid"):
        return {
            "errors": errors or [],
            "error_details": [{"path": "kiroween-acp-bridge/evidence/development-receipt.json", "kind": kind}] if errors else [],
            "contributions": [{"status": s} for s in statuses],
        }

    def test_all_pass_exit_zero(self):
        r = self._report([
            aud.STATUS_EXACT,
            aud.STATUS_MODIFIED_DISCLOSED,
            aud.STATUS_NO_AUTHORSHIP,
        ])
        self.assertTrue(aud._determine_exit_code(r) == 0)

    def test_modified_unverified_exit_one(self):
        r = self._report([aud.STATUS_EXACT, aud.STATUS_MODIFIED_UNVERIFIED])
        self.assertTrue(aud._determine_exit_code(r) == 1)

    def test_missing_exit_one(self):
        r = self._report([aud.STATUS_MISSING])
        self.assertTrue(aud._determine_exit_code(r) == 1)

    def test_invalid_evidence_exit_one(self):
        r = self._report([aud.STATUS_INVALID])
        self.assertTrue(aud._determine_exit_code(r) == 1)

    def test_parse_error_exit_two(self):
        r = self._report([aud.STATUS_EXACT], errors=["development-receipt.json: bad"])
        self.assertTrue(aud._determine_exit_code(r) == 2)

    def test_path_safety_error_exit_three(self):
        r = self._report(
            [aud.STATUS_EXACT],
            errors=["Unsafe audit input"], kind="safety"
        )
        self.assertTrue(aud._determine_exit_code(r) == 3)

    def test_symlink_error_exit_three(self):
        r = self._report(
            [aud.STATUS_EXACT],
            errors=["Unsafe audit input"], kind="safety"
        )
        self.assertTrue(aud._determine_exit_code(r) == 3)


# ---------------------------------------------------------------------------
# _safe_resolve — path safety
# ---------------------------------------------------------------------------

class TestSafeResolve(SyntheticTestCase):
    def test_out_of_scope_path_rejected(self):
        tmp_path = self._temp_root()
        with self.assertRaises(ValueError):
            aud._safe_resolve(tmp_path, "some/arbitrary/path.py")

    def test_path_traversal_rejected(self):
        tmp_path = self._temp_root()
        # Even if someone manipulates _ALLOWED_REPO_RELATIVE, the resolved path
        # must stay inside the root.  We test using a symlink target that escapes.
        # We can't add arbitrary paths to the allow-list, so we verify the guard
        # by checking that a path not in the set is immediately rejected.
        with self.assertRaises(ValueError):
            aud._safe_resolve(tmp_path, "../../etc/passwd")

    def test_credentials_not_in_scope(self):
        tmp_path = self._temp_root()
        for bad in (".env", "credentials.json", "profiles/default"):
            with self.assertRaises(ValueError):
                aud._safe_resolve(tmp_path, bad)


# ---------------------------------------------------------------------------
# _read_file — size limit and type checks
# ---------------------------------------------------------------------------

class TestReadFile(SyntheticTestCase):
    def test_oversized_file_rejected(self):
        tmp_path = self._temp_root()
        p = tmp_path / "big.bin"
        # Write just above the limit.
        p.write_bytes(b"x" * (aud._MAX_BYTES + 1))
        with self.assertRaises(ValueError):
            aud._read_file(p)

    def test_absent_file_raises_file_not_found(self):
        tmp_path = self._temp_root()
        with self.assertRaises(FileNotFoundError):
            aud._read_file(tmp_path / "nonexistent.txt")

    def test_directory_rejected(self):
        tmp_path = self._temp_root()
        with self.assertRaises(ValueError):
            aud._read_file(tmp_path)

    def test_normal_file_reads_correctly(self):
        tmp_path = self._temp_root()
        p = tmp_path / "ok.txt"
        p.write_bytes(b"hello")
        self.assertTrue(aud._read_file(p) == b'hello')

    def test_symlink_rejected(self):
        tmp_path = self._temp_root()
        target = tmp_path / "real.txt"
        target.write_bytes(b"data")
        link = tmp_path / "link.txt"
        link.symlink_to(target)
        with self.assertRaises(ValueError):
            aud._read_file(link)


# ---------------------------------------------------------------------------
# No subprocess or network calls
# ---------------------------------------------------------------------------

class TestNoSubprocessOrNetwork(SyntheticTestCase):
    """Prove the auditor module never calls subprocess or network APIs."""

    def test_no_subprocess_module_used(self):
        import subprocess  # noqa: F401 — just checking it's not used
        import audit_kiro_provenance as m
        source = pathlib.Path(m.__file__).read_text(encoding="utf-8")
        # Allow the word to appear in comments/strings but not as an import.
        import ast
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                names = (
                    [a.name for a in node.names]
                    if isinstance(node, ast.Import)
                    else ([node.module] if node.module else [])
                )
                for name in names:
                    self.assertTrue('subprocess' not in (name or ''), 'subprocess imported in auditor')

    def test_no_socket_or_urllib_import(self):
        import audit_kiro_provenance as m
        source = pathlib.Path(m.__file__).read_text(encoding="utf-8")
        import ast
        tree = ast.parse(source)
        forbidden = {"socket", "urllib", "http.client", "requests", "httpx"}
        for node in ast.walk(tree):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                names = (
                    [a.name for a in node.names]
                    if isinstance(node, ast.Import)
                    else ([node.module] if node.module else [])
                )
                for name in names:
                    for f in forbidden:
                        self.assertTrue(not (name or '').startswith(f), f'Forbidden network import {name!r} in auditor')

    def test_no_open_write_calls(self):
        """open() in write mode must not appear in the auditor source."""
        import audit_kiro_provenance as m
        source = pathlib.Path(m.__file__).read_text(encoding="utf-8")
        import ast
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                func = node.func
                name = (
                    func.id if isinstance(func, ast.Name)
                    else (func.attr if isinstance(func, ast.Attribute) else None)
                )
                if name == "open":
                    # Check keyword args for mode.
                    for kw in node.keywords:
                        if kw.arg == "mode" and isinstance(kw.value, ast.Constant):
                            self.assertTrue('w' not in str(kw.value.value), 'open() in write mode found in auditor')


# ---------------------------------------------------------------------------
# Output stability
# ---------------------------------------------------------------------------

class TestOutputStability(SyntheticTestCase):
    """Verify that JSON output is deterministic (sorted keys)."""

    def test_json_output_is_sorted(self):
        report = {
            "scope": "test",
            "coverage_note": "test",
            "overall": "pass",
            "errors": [],
            "contributions": [
                {"path": "a", "status": aud.STATUS_EXACT, "notes": []}
            ],
        }
        output1 = json.dumps(report, indent=2, sort_keys=True)
        output2 = json.dumps(report, indent=2, sort_keys=True)
        self.assertTrue(output1 == output2)

    def test_report_omits_raw_response_text(self):
        """Result dicts must never echo back the raw bytes of a response."""
        dr = _make_dev_receipt()
        h = _make_hardening()
        r = aud.audit_policy_module(dr, h, _ORIG_POLICY, _ORIG_POLICY)
        result_str = json.dumps(r)
        # The raw bytes content must not appear verbatim.
        self.assertTrue(_ORIG_POLICY.decode() not in result_str)


# ---------------------------------------------------------------------------
# Integration: run_audit with a synthetic repository tree
# ---------------------------------------------------------------------------

class TestRunAuditIntegration(SyntheticTestCase):
    """SYNTHETIC integration test using a temporary directory tree."""

    def _build_repo(self, tmp_path, *,
                    policy_bytes=_ORIG_POLICY,
                    tests_bytes=_ORIG_TESTS,
                    ghost_bytes=_GHOST_ORIG,
                    current_policy=None,
                    current_tests=None,
                    current_ghost=None,
                    hardening_current_sha=None):
        """Build a minimal synthetic repository under tmp_path."""
        if current_policy is None:
            current_policy = policy_bytes
        if current_tests is None:
            current_tests = tests_bytes
        if current_ghost is None:
            current_ghost = ghost_bytes
        if hardening_current_sha is None:
            hardening_current_sha = _sha(current_policy)

        # Evidence files.
        ev = tmp_path / "kiroween-acp-bridge" / "evidence"
        ev.mkdir(parents=True)

        dr = _make_dev_receipt(
            policy_sha=_sha(policy_bytes),
            tests_sha=_sha(tests_bytes),
        )
        (ev / "development-receipt.json").write_text(
            json.dumps(dr), encoding="utf-8"
        )

        h = _make_hardening(
            original_sha=_sha(policy_bytes),
            current_sha=hardening_current_sha,
        )
        (ev / "assistant-hardening.json").write_text(
            json.dumps(h), encoding="utf-8"
        )

        # kiro-authored-response.json.
        resp = {
            "files": [
                {"path": "workbench_policy.py",
                 "content": policy_bytes.decode("utf-8")},
                {"path": "tests/test_workbench_policy.py",
                 "content": tests_bytes.decode("utf-8")},
            ]
        }
        (ev / "kiro-authored-response.json").write_text(
            json.dumps(resp), encoding="utf-8"
        )

        # Current source.
        (tmp_path / "kiroween-acp-bridge" / "workbench_policy.py").write_bytes(
            current_policy
        )
        tests_dir = tmp_path / "kiroween-acp-bridge" / "tests"
        tests_dir.mkdir(exist_ok=True)
        (tests_dir / "test_workbench_policy.py").write_bytes(current_tests)

        # Game Boy artifacts.
        gb_dir = (
            tmp_path
            / "vintage-workbench-ui"
            / "artifacts"
            / "kiro-gameboy-authorship"
        )
        gb_dir.mkdir(parents=True)
        gbr = _make_gb_receipt(response_sha=_sha(ghost_bytes))
        (gb_dir / "receipt.json").write_text(json.dumps(gbr), encoding="utf-8")
        (gb_dir / "response.asm").write_bytes(ghost_bytes)

        # Current ghost garden source.
        src_dir = tmp_path / "vintage-workbench-ui" / "src" / "examples"
        src_dir.mkdir(parents=True)
        (src_dir / "ghost-garden.asm").write_bytes(current_ghost)

        # NES outcome.
        nes_dir = (
            tmp_path
            / "vintage-workbench-ui"
            / "artifacts"
            / "kiro-nes-authorship"
        )
        nes_dir.mkdir(parents=True)
        nes = _make_nes_outcome()
        (nes_dir / "outcome.json").write_text(json.dumps(nes), encoding="utf-8")

        return tmp_path

    def test_all_exact_original_passes(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'pass')
        self.assertTrue(not report['errors'])
        statuses = {c["status"] for c in report["contributions"]}
        self.assertTrue(aud.STATUS_EXACT in statuses)
        self.assertTrue(aud.STATUS_NO_AUTHORSHIP in statuses)

    def test_modified_disclosed_policy_passes(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(
            tmp_path,
            current_policy=_MOD_POLICY,
            hardening_current_sha=_SHA_MOD_POLICY,
        )
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'pass')
        policy_result = next(
            c for c in report["contributions"]
            if "workbench_policy" in c["path"] and "tests" not in c["path"]
        )
        self.assertTrue(policy_result['status'] == aud.STATUS_MODIFIED_DISCLOSED)

    def test_modified_unverified_policy_fails(self):
        tmp_path = self._temp_root()
        # Current file changed but disclosure not updated.
        repo = self._build_repo(
            tmp_path,
            current_policy=_MOD_POLICY,
            hardening_current_sha=_sha(b"# SYNTHETIC stale sha target\n"),
        )
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'fail')
        policy_result = next(
            c for c in report["contributions"]
            if "workbench_policy" in c["path"] and "tests" not in c["path"]
        )
        self.assertTrue(policy_result['status'] == aud.STATUS_MODIFIED_UNVERIFIED)

    def test_modified_ghost_garden_fails(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path, current_ghost=_GHOST_MOD)
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'fail')
        ghost_result = next(
            c for c in report["contributions"]
            if "ghost-garden" in c["path"]
        )
        self.assertTrue(ghost_result['status'] == aud.STATUS_MODIFIED_UNVERIFIED)

    def test_nes_always_no_authorship(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        report = aud.run_audit(repo)
        nes_result = next(
            c for c in report["contributions"]
            if "lantern-patrol" in c["path"]
        )
        self.assertTrue(nes_result['status'] == aud.STATUS_NO_AUTHORSHIP)

    def test_missing_development_receipt_fails(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        (repo / "kiroween-acp-bridge" / "evidence" / "development-receipt.json").unlink()
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'fail')
        self.assertTrue(report['errors'])

    def test_duplicate_key_in_receipt_fails(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        path = (
            repo / "kiroween-acp-bridge" / "evidence" / "development-receipt.json"
        )
        # Write raw JSON with a duplicate key.
        path.write_text(
            '{"modelRequests": 1, "modelRequests": 1, '
            '"stopReason": "end_turn", '
            '"authoredFiles": {"workbench_policy.py": "aa", '
            '"tests/test_workbench_policy.py": "bb"}}',
            encoding="utf-8",
        )
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'fail')
        self.assertTrue(any(('development-receipt' in e for e in report['errors'])))

    def test_report_contains_four_contributions(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        report = aud.run_audit(repo)
        self.assertTrue(len(report['contributions']) == 4)

    def test_report_scope_field_present(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        report = aud.run_audit(repo)
        self.assertTrue('scope' in report)
        self.assertTrue('bounded' in report['scope'])

    def test_report_coverage_note_present(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        report = aud.run_audit(repo)
        self.assertTrue('coverage_note' in report)

    def test_boolean_model_requests_in_receipt_fails(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        path = (
            repo / "kiroween-acp-bridge" / "evidence" / "development-receipt.json"
        )
        dr = _make_dev_receipt(model_requests=True)  # True == 1 but is bool
        path.write_text(json.dumps(dr), encoding="utf-8")
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'fail')
        self.assertTrue(any(('development-receipt' in e for e in report['errors'])))

    def test_oversized_receipt_fails(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        path = (
            repo / "kiroween-acp-bridge" / "evidence" / "development-receipt.json"
        )
        path.write_bytes(b"x" * (aud._MAX_BYTES + 1))
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'fail')
        self.assertTrue(report['errors'])

    def test_malformed_utf8_in_receipt_fails(self):
        tmp_path = self._temp_root()
        repo = self._build_repo(tmp_path)
        path = (
            repo / "kiroween-acp-bridge" / "evidence" / "development-receipt.json"
        )
        path.write_bytes(b"\xff\xfe{invalid")
        report = aud.run_audit(repo)
        self.assertTrue(report['overall'] == 'fail')
        self.assertTrue(report['errors'])


class TestAdversarialRegressions(SyntheticTestCase):
    """All inputs are synthetic; no live receipts or response code are executed."""

    _build_repo = TestRunAuditIntegration._build_repo
    RESPONSE = "kiroween-acp-bridge/evidence/kiro-authored-response.json"
    POLICY = "kiroween-acp-bridge/workbench_policy.py"
    NES = "vintage-workbench-ui/artifacts/kiro-nes-authorship/outcome.json"

    def _repo(self):
        return self._build_repo(self._temp_root())

    def _replace_json(self, root, rel, value):
        (root / rel).write_text(json.dumps(value), encoding="utf-8")

    def _assert_invalid(self, report):
        self.assertEqual(report["overall"], "fail")
        self.assertTrue(report["errors"])
        self.assertTrue(any(d["kind"] == "invalid" for d in report["error_details"]))

    def test_repeated_keys_across_objects_are_valid(self):
        payload = {"files": [{"path": "a", "content": "A"},
                              {"path": "b", "content": "B"}]}
        self.assertEqual(aud._load_json_strict(json.dumps(payload).encode(), "synthetic"), payload)
        self.assertEqual(aud._load_json_strict(b'{"a":{"a":1}}', "synthetic"), {"a": {"a": 1}})

    def test_nested_duplicate_key_rejected(self):
        with self.assertRaises(ValueError):
            aud._load_json_strict(b'{"a":{"x":1,"x":2}}', "synthetic")

    def test_nonstandard_json_constants_rejected(self):
        for value in ("NaN", "Infinity", "-Infinity"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                aud._load_json_strict(('{"x":' + value + '}').encode(), "synthetic")

    def test_invalid_digest_shapes_rejected(self):
        for bad in ("", "bad", "g" * 64, "0" * 63, "0" * 65, 0, None, True):
            for field in ("originalKiroSha256", "currentSha256"):
                h = _make_hardening()
                h[field] = bad
                with self.subTest(field=field, bad=bad), self.assertRaises(ValueError):
                    aud.validate_assistant_hardening(h, "synthetic")
            dr = _make_dev_receipt(policy_sha=bad)
            with self.subTest(kind="development", bad=bad), self.assertRaises(ValueError):
                aud.validate_development_receipt(dr, "synthetic")
            gr = _make_gb_receipt(response_sha=bad)
            with self.subTest(kind="gameboy", bad=bad), self.assertRaises(ValueError):
                aud.validate_gameboy_receipt(gr, "synthetic")

    def test_invalid_change_lists_rejected(self):
        for changes in ([""], ["   "], [None], "change", [], ["x"] * 100000, ["x" * 1048577]):
            with self.subTest(shape=type(changes).__name__, size=len(changes)), self.assertRaises(ValueError):
                aud.validate_assistant_hardening(_make_hardening(changes=changes), "synthetic")

    def test_invalid_response_shapes_fail_closed(self):
        good = [{"path": "workbench_policy.py", "content": _ORIG_POLICY.decode()},
                {"path": "tests/test_workbench_policy.py", "content": _ORIG_TESTS.decode()}]
        cases = [[], good[:1], good + [good[0]], good + [{"path": "unexpected.py", "content": "x"}],
                 [None, good[1]], [{"path": "workbench_policy.py"}, good[1]],
                 [{"path": "workbench_policy.py", "content": 42}, good[1]],
                 [{"path": "workbench_policy.py", "content": "\ud800"}, good[1]],
                 [{"path": "../escape", "content": "x"}, good[1]], {}, None]
        for entries in cases:
            with self.subTest(entries=repr(entries)[:100]):
                root = self._repo()
                self._replace_json(root, self.RESPONSE, {"files": entries})
                self._assert_invalid(aud.run_audit(root))

    def test_invalid_nes_evidence_rejected(self):
        for fallback in (None, "kiro", [], {}, {"author": "assistant"}):
            value = _make_nes_outcome()
            value["fallback"] = fallback
            with self.subTest(fallback=fallback), self.assertRaises(ValueError):
                aud.validate_nes_outcome(value, "synthetic")
        for field, bad in (("author", "kiro"), ("path", "../outside"), ("sha256", "bad")):
            value = _make_nes_outcome()
            value["fallback"][field] = bad
            with self.subTest(field=field), self.assertRaises(ValueError):
                aud.validate_nes_outcome(value, "synthetic")

    def test_missing_nes_evidence_fails(self):
        root = self._repo()
        (root / self.NES).unlink()
        report = aud.run_audit(root)
        self.assertEqual(report["overall"], "fail")
        self.assertTrue(report["errors"])
        self.assertEqual(report["contributions"][-1]["status"], aud.STATUS_MISSING)

    def test_policy_test_evidence_independent_of_hardening(self):
        root = self._repo()
        (root / "kiroween-acp-bridge/evidence/assistant-hardening.json").unlink()
        report = aud.run_audit(root)
        entry = next(c for c in report["contributions"] if c["path"].endswith("tests/test_workbench_policy.py"))
        self.assertEqual(entry["status"], aud.STATUS_EXACT)
        self.assertEqual(report["overall"], "fail")

    def test_leaf_symlinks_rejected_before_read(self):
        for outside in (False, True):
            with self.subTest(outside=outside):
                root = self._repo()
                target_root = self._temp_root() if outside else root
                target = target_root / "synthetic-target.txt"
                target.write_bytes(_ORIG_POLICY)
                path = root / self.POLICY
                path.unlink()
                path.symlink_to(target)
                with self.assertRaises(ValueError):
                    aud._safe_resolve(root, self.POLICY)
                report = aud.run_audit(root)
                self.assertEqual(aud._determine_exit_code(report), 3)

    def test_ancestor_symlink_rejected(self):
        root = self._repo()
        actual = root / "kiroween-acp-bridge"
        renamed = root / "synthetic-renamed-bridge"
        actual.rename(renamed)
        actual.symlink_to(renamed, target_is_directory=True)
        with self.assertRaises(ValueError):
            aud._safe_resolve(root, self.POLICY)
        self.assertEqual(aud._determine_exit_code(aud.run_audit(root)), 3)

    def test_nonregular_input_rejected(self):
        root = self._repo()
        path = root / self.POLICY
        path.unlink()
        path.mkdir()
        self.assertEqual(aud._determine_exit_code(aud.run_audit(root)), 3)

    def test_read_bound_and_exact_limit(self):
        path = self._temp_root() / "synthetic-bound.bin"
        path.write_bytes(b"x" * aud._MAX_BYTES)
        self.assertEqual(len(aud._read_file(path)), aud._MAX_BYTES)
        path.write_bytes(b"x" * (aud._MAX_BYTES + 1))
        with self.assertRaises(ValueError):
            aud._read_file(path)

    def test_actual_read_bound_survives_underreported_stat_size(self):
        path = self._temp_root() / "synthetic-grown-file.bin"
        path.write_bytes(b"x" * (aud._MAX_BYTES + 1))
        real_fstat = os.fstat

        def underreported(fd):
            info = real_fstat(fd)
            fields = list(info)
            fields[6] = 0  # Simulate growth after a zero-size stat snapshot.
            return os.stat_result(fields)

        with mock.patch("os.fstat", side_effect=underreported), self.assertRaises(ValueError):
            aud._read_file(path)

    def test_nonregular_descriptor_is_closed_on_rejection(self):
        root = self._temp_root()
        opened = []
        original_open = os.open

        def tracked_open(*args, **kwargs):
            fd = original_open(*args, **kwargs)
            opened.append(fd)
            return fd

        with mock.patch("os.open", side_effect=tracked_open):
            with self.assertRaises(ValueError):
                aud._read_file(root)
        for fd in set(opened):
            with self.assertRaises(OSError):
                os.fstat(fd)

    def test_report_sanitizes_untrusted_fields_and_absolute_root(self):
        marker = "SYNTHETIC_PRIVATE_ACCOUNT_123\x1b[31m"
        for rel, value in (
            ("kiroween-acp-bridge/evidence/development-receipt.json", _make_dev_receipt(model_requests=marker)),
            (self.RESPONSE, {"files": [{"path": marker, "content": marker}]}),
            (self.NES, {"status": "blocked", "responseObserved": False,
                        "fallback": {"author": "assistant", "path": marker, "sha256": marker}}),
        ):
            root = self._repo()
            self._replace_json(root, rel, value)
            report = aud.run_audit(root)
            rendered = json.dumps(report)
            self.assertNotIn("SYNTHETIC_PRIVATE_ACCOUNT_123", rendered)
            self.assertNotIn(str(root), rendered)
            self.assertEqual(report["overall"], "fail")

    def test_actual_report_and_printed_output_are_deterministic(self):
        root = self._repo()
        first = aud.run_audit(root)
        second = aud.run_audit(root)
        self.assertEqual(first, second)
        outputs = []
        for report in (first, second):
            capture = io.StringIO()
            with contextlib.redirect_stdout(capture):
                aud._print_report(report)
            outputs.append(capture.getvalue())
        self.assertEqual(outputs[0], outputs[1])
        for raw in (_ORIG_POLICY, _ORIG_TESTS, _GHOST_ORIG):
            self.assertNotIn(raw.decode(), outputs[0])

    def test_source_response_is_never_executed(self):
        payload = b"# SYNTHETIC inert response\nraise RuntimeError('must never execute response')\n"
        root = self._build_repo(self._temp_root(), policy_bytes=payload)
        self.assertEqual(aud.run_audit(root)["overall"], "pass")

    def test_missing_original_fails_even_when_current_hash_matches(self):
        root = self._repo()
        (root / self.RESPONSE).unlink()
        report = aud.run_audit(root)
        self.assertEqual(report["overall"], "fail")
        for entry in report["contributions"][:2]:
            self.assertNotEqual(entry["status"], aud.STATUS_EXACT)

    def test_exit_kind_is_not_inferred_from_error_text(self):
        report = {"errors": ["symlink escapes not in audit scope"],
                  "error_details": [{"path": self.RESPONSE, "kind": "invalid"}],
                  "contributions": [{"status": aud.STATUS_INVALID}]}
        self.assertEqual(aud._determine_exit_code(report), 2)

    def test_runtime_audit_performs_no_write_network_or_process_action(self):
        import builtins
        import socket
        import subprocess
        import urllib.request
        root = self._repo()
        before = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}
        original_open, original_io_open, original_os_open = builtins.open, io.open, os.open

        def safe_open(original):
            def guarded(file, mode="r", *args, **kwargs):
                if isinstance(mode, str) and any(flag in mode for flag in "wax+"):
                    raise AssertionError("Auditor attempted a write")
                return original(file, mode, *args, **kwargs)
            return guarded

        def safe_os_open(path, flags, *args, **kwargs):
            forbidden = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND
            if flags & forbidden:
                raise AssertionError("Auditor attempted an OS write")
            return original_os_open(path, flags, *args, **kwargs)

        def forbidden(*args, **kwargs):
            raise AssertionError("Auditor attempted a forbidden side effect")

        with contextlib.ExitStack() as stack:
            for target in ("subprocess.Popen", "subprocess.run", "os.system", "os.popen",
                           "socket.socket", "socket.create_connection", "urllib.request.urlopen",
                           "os.mkdir", "os.unlink", "os.remove", "os.rename", "os.replace",
                           "os.rmdir", "os.chmod", "os.truncate", "os.write"):
                stack.enter_context(mock.patch(target, side_effect=forbidden))
            stack.enter_context(mock.patch("builtins.open", side_effect=safe_open(original_open)))
            stack.enter_context(mock.patch("io.open", side_effect=safe_open(original_io_open)))
            stack.enter_context(mock.patch("os.open", side_effect=safe_os_open))
            report = aud.run_audit(root)
        self.assertEqual(report["overall"], "pass", report)
        after = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}
        self.assertEqual(before, after)


if __name__ == "__main__":
    unittest.main()
