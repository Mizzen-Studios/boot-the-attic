"""Synthetic tests for the dated, optional Ghost Garden modification record."""
import copy
import hashlib
import json
import os
import unittest

import test_audit_kiro_provenance as fixtures

aud = fixtures.aud
DISCLOSURE = "tools/provenance/ghost-garden-modifications-20261113.json"
SOURCE = "vintage-workbench-ui/src/examples/ghost-garden.asm"
ORIGINAL = "vintage-workbench-ui/artifacts/kiro-gameboy-authorship/response.asm"


def disclosure():
    return {
        "format": "second-life-source-modification-v1",
        "path": SOURCE,
        "originalResponsePath": ORIGINAL,
        "originalKiroSha256": fixtures._SHA_GHOST_ORIG,
        "currentSha256": fixtures._SHA_GHOST_MOD,
        "authorOfModifications": "assistant",
        "originalKiroResponsePreserved": True,
        "recordedAt": "2026-11-13",
        "reviewedCommit": "a" * 40,
        "changes": ["SYNTHETIC assistant edit, not model execution evidence"],
    }


class GhostDisclosureTests(fixtures.SyntheticTestCase):
    _build_repo = fixtures.TestRunAuditIntegration._build_repo

    def repo(self, include=True):
        root = self._build_repo(self._temp_root(), current_ghost=fixtures._GHOST_MOD)
        if include:
            path = root / DISCLOSURE
            path.parent.mkdir(parents=True)
            path.write_text(json.dumps(disclosure()))
        return root

    def ghost(self, report):
        return next(item for item in report["contributions"] if item["path"] == SOURCE)

    def test_optional_absence_preserves_historical_warning(self):
        report = aud.run_audit(self.repo(False))
        self.assertEqual(self.ghost(report)["status"], aud.STATUS_MODIFIED_UNVERIFIED)
        self.assertEqual(report["errors"], [])
        self.assertEqual(aud._determine_exit_code(report), 1)

    def test_exact_disclosure_passes_without_rewriting_any_input(self):
        root = self.repo()
        before = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}
        report = aud.run_audit(root)
        after = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}
        self.assertEqual(before, after)
        self.assertEqual(self.ghost(report)["status"], aud.STATUS_MODIFIED_DISCLOSED)
        self.assertEqual(aud._determine_exit_code(report), 0)
        self.assertIn("not independent model authorship", " ".join(self.ghost(report)["notes"]))

    def test_disclosure_does_not_bless_later_source_edits(self):
        root = self.repo()
        (root / SOURCE).write_bytes(fixtures._GHOST_MOD + b"; later edit\n")
        report = aud.run_audit(root)
        self.assertEqual(self.ghost(report)["status"], aud.STATUS_MODIFIED_UNVERIFIED)
        self.assertEqual(aud._determine_exit_code(report), 1)

    def test_disclosure_original_must_match_verified_receipt(self):
        record = disclosure()
        record["originalKiroSha256"] = "0" * 64
        result = aud.audit_ghost_garden(fixtures._make_gb_receipt(), fixtures._GHOST_ORIG, fixtures._GHOST_MOD, record)
        self.assertEqual(result["status"], aud.STATUS_INVALID)

    def test_original_bytes_remain_required_even_with_matching_disclosure(self):
        for original, expected in ((None, aud.STATUS_MISSING), (b"changed original", aud.STATUS_INVALID)):
            with self.subTest(original=original):
                result = aud.audit_ghost_garden(fixtures._make_gb_receipt(), original, fixtures._GHOST_MOD, disclosure())
                self.assertEqual(result["status"], expected)

    def test_missing_current_source_still_fails(self):
        root = self.repo()
        (root / SOURCE).unlink()
        report = aud.run_audit(root)
        self.assertEqual(self.ghost(report)["status"], aud.STATUS_MISSING)
        self.assertNotEqual(aud._determine_exit_code(report), 0)

    def test_unchanged_original_is_exact_only_when_disclosure_agrees(self):
        record = disclosure()
        record["currentSha256"] = fixtures._SHA_GHOST_ORIG
        result = aud.audit_ghost_garden(fixtures._make_gb_receipt(), fixtures._GHOST_ORIG, fixtures._GHOST_ORIG, record)
        self.assertEqual(result["status"], aud.STATUS_EXACT)
        record["currentSha256"] = fixtures._SHA_GHOST_MOD
        result = aud.audit_ghost_garden(fixtures._make_gb_receipt(), fixtures._GHOST_ORIG, fixtures._GHOST_ORIG, record)
        self.assertEqual(result["status"], aud.STATUS_MODIFIED_UNVERIFIED)

    def test_schema_rejects_missing_extra_and_incorrect_fields(self):
        good = disclosure()
        for key in good:
            bad = copy.deepcopy(good)
            del bad[key]
            with self.subTest(missing=key), self.assertRaises(ValueError):
                aud.validate_ghost_disclosure(bad, "synthetic")
        mutations = {
            "format": ["unknown", None, True],
            "authorOfModifications": ["Kiro", "owner", None],
            "originalKiroResponsePreserved": [False, 1, "true"],
            "recordedAt": ["2026-02-30", "2026-1-1", "2026-11-13T00:00:00Z", "", None],
            "reviewedCommit": ["A" * 40, "a" * 39, "a" * 41, 123, None],
            "originalKiroSha256": ["A" * 64, "g" * 64, "0" * 63, None],
            "currentSha256": ["A" * 64, "g" * 64, "0" * 65, None],
            "changes": [[], [""], [" "], [None], ["x" * 2001], ["x"] * 65, "change"],
        }
        for key, values in mutations.items():
            for value in values:
                with self.subTest(key=key, value=str(value)[:40]), self.assertRaises(ValueError):
                    aud.validate_ghost_disclosure({**good, key: value}, "synthetic")
        with self.assertRaises(ValueError):
            aud.validate_ghost_disclosure({**good, "untrusted": "value"}, "synthetic")

    def test_paths_cannot_select_any_other_source_or_evidence(self):
        for key in ("path", "originalResponsePath"):
            for value in ("../outside", "/etc/passwd", SOURCE + ".other", None):
                with self.subTest(key=key, value=value), self.assertRaises(aud.EvidenceError) as ctx:
                    aud.validate_ghost_disclosure({**disclosure(), key: value}, "synthetic")
                self.assertEqual(ctx.exception.kind, "safety")

    def test_corrupt_optional_record_is_not_treated_as_absent(self):
        for payload in (b"not json", b"{}", b'[]', b'\xff', b'{"x":1,"x":2}', b"x" * (aud._MAX_BYTES + 1)):
            with self.subTest(size=len(payload)):
                root = self.repo()
                (root / DISCLOSURE).write_bytes(payload)
                report = aud.run_audit(root)
                self.assertEqual(self.ghost(report)["status"], aud.STATUS_INVALID)
                self.assertEqual(aud._determine_exit_code(report), 2)

    def test_disclosure_symlink_and_ancestor_symlink_fail_safely(self):
        for ancestor in (False, True):
            with self.subTest(ancestor=ancestor):
                root = self.repo()
                path = root / DISCLOSURE
                if ancestor:
                    original_dir = path.parent
                    moved = original_dir.with_name("held-provenance")
                    original_dir.rename(moved)
                    original_dir.symlink_to(moved, target_is_directory=True)
                else:
                    target = path.with_suffix(".preserved")
                    path.rename(target)
                    path.symlink_to(target)
                report = aud.run_audit(root)
                self.assertEqual(aud._determine_exit_code(report), 3)

    def test_disclosure_fifo_is_never_read(self):
        root = self.repo()
        path = root / DISCLOSURE
        path.unlink()
        os.mkfifo(path)
        report = aud.run_audit(root)
        self.assertEqual(aud._determine_exit_code(report), 3)

    def test_untrusted_change_prose_is_not_echoed(self):
        root = self.repo()
        record = disclosure()
        record["changes"] = ["SYNTHETIC private prose that must not be copied into reports"]
        (root / DISCLOSURE).write_text(json.dumps(record))
        report = aud.run_audit(root)
        self.assertEqual(aud._determine_exit_code(report), 0)
        self.assertNotIn(record["changes"][0], json.dumps(report))

    def test_unrelated_contribution_does_not_gain_authorship(self):
        report = aud.run_audit(self.repo())
        nes = next(item for item in report["contributions"] if "lantern-patrol" in item["path"])
        self.assertEqual(nes["status"], aud.STATUS_NO_AUTHORSHIP)


if __name__ == "__main__":
    unittest.main()
