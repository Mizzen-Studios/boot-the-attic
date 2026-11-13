#!/usr/bin/env python3
"""Bounded Kiro provenance auditor.

Audits a fixed, explicit set of historical Kiro contributions against saved
receipts and current source files.  No network, subprocess, write operations,
credential access, or model requests are performed.

Exit codes:
  0  all audited contributions are either exact_original or modified_disclosed
  1  one or more contributions are modified_unverified, missing, or
     invalid_evidence
  2  a receipt file or evidence file could not be parsed / validated
  3  an unsafe or out-of-scope path was encountered

Usage:
  python tools/audit_kiro_provenance.py

The repository root is derived from this script's own location (../  relative
to tools/).  No user-supplied paths are accepted.
"""

from __future__ import annotations

import argparse
from datetime import date
import errno
import hashlib
import json
import os
import pathlib
import re
import stat
import sys
from typing import Any

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

# Maximum file size accepted for any input (1 MiB).
_MAX_BYTES = 1_048_576

# The set of repository-relative paths that are explicitly in scope.
# Anything outside this set must be rejected.
_ALLOWED_REPO_RELATIVE: frozenset[str] = frozenset({
    "kiroween-acp-bridge/evidence/development-receipt.json",
    "kiroween-acp-bridge/evidence/assistant-hardening.json",
    "kiroween-acp-bridge/evidence/kiro-authored-response.json",
    "kiroween-acp-bridge/workbench_policy.py",
    "kiroween-acp-bridge/tests/test_workbench_policy.py",
    "vintage-workbench-ui/artifacts/kiro-gameboy-authorship/receipt.json",
    "vintage-workbench-ui/artifacts/kiro-gameboy-authorship/response.asm",
    "vintage-workbench-ui/artifacts/kiro-nes-authorship/outcome.json",
    "vintage-workbench-ui/src/examples/ghost-garden.asm",
    "tools/provenance/ghost-garden-modifications-20261113.json",
})

# Status constants
STATUS_EXACT = "exact_original"
STATUS_MODIFIED_DISCLOSED = "modified_disclosed"
STATUS_MODIFIED_UNVERIFIED = "modified_unverified"
STATUS_MISSING = "missing"
STATUS_INVALID = "invalid_evidence"
STATUS_NO_AUTHORSHIP = "no_authorship_evidence"

# ---------------------------------------------------------------------------
# Low-level helpers
# ---------------------------------------------------------------------------

def _repo_root() -> pathlib.Path:
    """Derive the repository root from this script's location."""
    return pathlib.Path(__file__).resolve().parent.parent


class EvidenceError(ValueError):
    """A fixed, non-sensitive error with a machine-readable category."""

    def __init__(self, message: str, kind: str = "invalid"):
        super().__init__(message)
        self.kind = kind


def _safe_resolve(repo_root: pathlib.Path, rel: str) -> pathlib.Path:
    """Check the fixed allowlist without resolving away symlink components."""
    if rel not in _ALLOWED_REPO_RELATIVE:
        raise EvidenceError("Path not in audit scope", "safety")
    root = pathlib.Path(repo_root).absolute()
    path = root / rel
    cursor = root
    for part in pathlib.Path(rel).parts:
        cursor = cursor / part
        try:
            info = cursor.lstat()
        except FileNotFoundError:
            break
        if stat.S_ISLNK(info.st_mode):
            raise EvidenceError("Symlink not permitted", "safety")
    return path


def _read_file(path: pathlib.Path) -> bytes:
    """Open every component without following links, then read at most limit+1.

    Descriptor-relative traversal prevents a path replacement between checking
    and opening from redirecting the read. O_NONBLOCK avoids FIFO blocking.
    """
    parts = pathlib.Path(path).absolute().parts
    if ".." in parts:
        raise EvidenceError("Unsafe path component", "safety")
    directory_fd = os.open(parts[0], os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for component in parts[1:-1]:
            next_fd = os.open(component, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                              dir_fd=directory_fd)
            os.close(directory_fd)
            directory_fd = next_fd
        fd = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                     dir_fd=directory_fd)
        try:
            info = os.fstat(fd)
            if not stat.S_ISREG(info.st_mode):
                raise EvidenceError("Not a regular file", "safety")
            if info.st_size > _MAX_BYTES:
                raise EvidenceError("File exceeds size limit")
            with os.fdopen(fd, "rb") as stream:
                fd = None  # Ownership transferred to the context manager.
                data = stream.read(_MAX_BYTES + 1)
        finally:
            if fd is not None:
                os.close(fd)
        if len(data) > _MAX_BYTES:
            raise EvidenceError("File exceeds size limit")
        data.decode("utf-8", errors="strict")
        return data
    except OSError as exc:
        if exc.errno in (errno.ELOOP, errno.ENOTDIR):
            raise EvidenceError("Symlink or non-directory component not permitted", "safety") from None
        raise
    except UnicodeError:
        raise EvidenceError("Malformed UTF-8") from None
    finally:
        os.close(directory_fd)


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _load_json_strict(data: bytes, label: str) -> Any:
    """Decode bounded UTF-8 JSON; duplicate keys are local to each object."""
    if not isinstance(data, bytes) or len(data) > _MAX_BYTES:
        raise EvidenceError("JSON exceeds size limit")

    def check_pairs(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise EvidenceError("Duplicate JSON key")
            result[key] = value
        return result

    def reject_constant(_):
        raise EvidenceError("Non-finite JSON number")

    try:
        text = data.decode("utf-8", errors="strict")
    except UnicodeError:
        raise EvidenceError("Malformed UTF-8") from None
    try:
        return json.loads(text, object_pairs_hook=check_pairs,
                          parse_constant=reject_constant)
    except (json.JSONDecodeError, RecursionError):
        raise EvidenceError("Invalid JSON") from None


def _object(data):
    if type(data) is not dict:
        raise EvidenceError("Evidence must be an object")


def _hash(value, label="SHA-256"):
    if not isinstance(value, str) or re.fullmatch(r"[0-9a-f]{64}", value) is None:
        raise EvidenceError(label + " must be a string hash of 64 lowercase hexadecimal characters")


def _source_bytes(value):
    if value is None:
        return
    if not isinstance(value, bytes) or len(value) > _MAX_BYTES:
        raise EvidenceError("Source bytes invalid or oversized")
    try:
        value.decode("utf-8", errors="strict")
    except UnicodeError:
        raise EvidenceError("Malformed UTF-8 source") from None


# ---------------------------------------------------------------------------
# Evidence-file validators
# ---------------------------------------------------------------------------

def validate_development_receipt(data: dict[str, Any], label: str) -> None:
    _object(data)
    if type(data.get("modelRequests")) is not int or data["modelRequests"] != 1:
        raise EvidenceError("modelRequests must be the integer 1")
    if data.get("stopReason") != "end_turn":
        raise EvidenceError("stopReason must be end_turn")
    authored = data.get("authoredFiles")
    if type(authored) is not dict:
        raise EvidenceError("authoredFiles must be an object")
    if set(authored) != {"workbench_policy.py", "tests/test_workbench_policy.py"}:
        raise EvidenceError("authoredFiles mismatch")
    for value in authored.values():
        _hash(value, "authoredFiles")


def validate_assistant_hardening(data: dict[str, Any], label: str) -> None:
    _object(data)
    _hash(data.get("originalKiroSha256"), "originalKiroSha256")
    _hash(data.get("currentSha256"), "currentSha256")
    if data.get("authorOfHardening") != "assistant":
        raise EvidenceError("authorOfHardening must be assistant")
    if data.get("originalKiroResponsePreserved") is not True:
        raise EvidenceError("originalKiroResponsePreserved must be true")
    changes = data.get("changes")
    if (type(changes) is not list or not 1 <= len(changes) <= 64 or
            any(not isinstance(change, str) or not 1 <= len(change) <= 2000
                or not change.strip() for change in changes)):
        raise EvidenceError("changes must be a bounded nonempty list of nonempty strings")


def validate_gameboy_receipt(data: dict[str, Any], label: str) -> None:
    _object(data)
    if type(data.get("modelRequests")) is not int or data["modelRequests"] != 1:
        raise EvidenceError("modelRequests must be the integer 1")
    if data.get("stopReason") != "end_turn":
        raise EvidenceError("stopReason must be end_turn")
    response_sha = data.get("responseSha256")
    _hash(response_sha, "responseSha256")
    authored = data.get("authoredFiles")
    if type(authored) is not dict:
        raise EvidenceError("authoredFiles must be an object")
    if set(authored) != {"src/examples/ghost-garden.asm"}:
        raise EvidenceError("authoredFiles must contain exactly the Ghost Garden path")
    if authored["src/examples/ghost-garden.asm"] != response_sha:
        raise EvidenceError("authoredFiles hash does not match responseSha256")


def validate_ghost_disclosure(data: dict[str, Any], label: str) -> None:
    """Validate one fixed retrospective disclosure, not a new model receipt."""
    _object(data)
    expected = {"format", "path", "originalResponsePath", "originalKiroSha256",
                "currentSha256", "authorOfModifications", "originalKiroResponsePreserved",
                "recordedAt", "reviewedCommit", "changes"}
    if set(data) != expected:
        raise EvidenceError("Ghost Garden disclosure fields mismatch")
    if data["format"] != "second-life-source-modification-v1":
        raise EvidenceError("Unsupported modification disclosure format")
    if (data["path"] != "vintage-workbench-ui/src/examples/ghost-garden.asm"
            or data["originalResponsePath"] != "vintage-workbench-ui/artifacts/kiro-gameboy-authorship/response.asm"):
        raise EvidenceError("Modification disclosure paths are outside the known scope", "safety")
    if data["authorOfModifications"] != "assistant" or data["originalKiroResponsePreserved"] is not True:
        raise EvidenceError("Assistant modifications and preserved original must be explicit")
    for key in ("originalKiroSha256", "currentSha256"):
        _hash(data[key], key)
    if not isinstance(data["reviewedCommit"], str) or re.fullmatch(r"[0-9a-f]{40}", data["reviewedCommit"]) is None:
        raise EvidenceError("Reviewed commit must be a lowercase Git commit identifier")
    if not isinstance(data["recordedAt"], str) or re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", data["recordedAt"]) is None:
        raise EvidenceError("Disclosure date must use YYYY-MM-DD")
    try:
        date.fromisoformat(data["recordedAt"])
    except ValueError:
        raise EvidenceError("Disclosure date is invalid") from None
    changes = data["changes"]
    if (type(changes) is not list or not 1 <= len(changes) <= 64 or
            any(not isinstance(change, str) or not 1 <= len(change) <= 2000
                or not change.strip() for change in changes)):
        raise EvidenceError("changes must be a bounded nonempty list of nonempty strings")


def validate_nes_outcome(data: dict[str, Any], label: str) -> None:
    _object(data)
    if data.get("status") != "blocked":
        raise EvidenceError("status must be 'blocked'")
    if data.get("responseObserved") is not False:
        raise EvidenceError("responseObserved must be false")
    # If supplied, these explicit contradictions must not be silently ignored.
    for key in ("usageSnapshotObserved", "processObservedAfterDenial"):
        if key in data and data[key] is not False:
            raise EvidenceError("NES evidence contains a contradicted blocked outcome")
    fallback = data.get("fallback")
    if type(fallback) is not dict or set(fallback) != {"author", "path", "sha256"}:
        raise EvidenceError("fallback must be a complete object")
    if fallback["author"] != "assistant":
        raise EvidenceError("fallback.author must be 'assistant'")
    if fallback["path"] != "src/examples/lantern-patrol.asm":
        raise EvidenceError("fallback path is outside the known scope", "safety")
    _hash(fallback["sha256"], "fallback.sha256")


def extract_originals(data):
    """Validate exactly two unique known path/content pairs before extracting."""
    _object(data)
    entries = data.get("files")
    if type(entries) is not list or len(entries) != 2:
        raise EvidenceError("Original response must contain exactly two files")
    expected = {"workbench_policy.py", "tests/test_workbench_policy.py"}
    result = {}
    for entry in entries:
        if type(entry) is not dict or set(entry) != {"path", "content"}:
            raise EvidenceError("Original response file schema invalid")
        path, content = entry["path"], entry["content"]
        if not isinstance(path, str) or path not in expected or path in result:
            raise EvidenceError("Original response file paths invalid")
        if not isinstance(content, str):
            raise EvidenceError("Original response content must be text")
        try:
            raw = content.encode("utf-8", errors="strict")
        except UnicodeError:
            raise EvidenceError("Malformed UTF-8 response content") from None
        _source_bytes(raw)
        result[path] = raw
    if set(result) != expected:
        raise EvidenceError("Original response file paths invalid")
    return result


# ---------------------------------------------------------------------------
# Core audit logic (pure functions for testability)
# ---------------------------------------------------------------------------

def audit_policy_module(
    development_receipt: dict[str, Any],
    hardening: dict[str, Any],
    original_bytes: bytes | None,
    current_bytes: bytes | None,
) -> dict[str, Any]:
    """Audit workbench_policy.py.

    Returns a result dict with keys: path, status, notes (list[str]).
    """
    validate_development_receipt(development_receipt, "development-receipt.json")
    validate_assistant_hardening(hardening, "assistant-hardening.json")
    _source_bytes(original_bytes)
    _source_bytes(current_bytes)
    path = "kiroween-acp-bridge/workbench_policy.py"
    notes: list[str] = []

    expected_original_sha = development_receipt["authoredFiles"]["workbench_policy.py"]
    disclosed_original_sha = hardening["originalKiroSha256"]
    disclosed_current_sha = hardening["currentSha256"]

    # Validate consistency: receipt and disclosure must agree on original hash.
    if expected_original_sha != disclosed_original_sha:
        notes.append(
            "development-receipt.json and assistant-hardening.json "
            "disagree on original SHA-256"
        )
        return {"path": path, "status": STATUS_INVALID, "notes": notes}

    if original_bytes is None:
        notes.append("Original response bytes not available")
        return {"path": path, "status": STATUS_MISSING, "notes": notes}

    actual_original_sha = _sha256(original_bytes)
    if actual_original_sha != expected_original_sha:
        notes.append(
            f"Original response hash mismatch: "
            f"expected {expected_original_sha}, got {actual_original_sha}"
        )
        return {"path": path, "status": STATUS_INVALID, "notes": notes}

    notes.append(f"Original SHA-256 verified: {actual_original_sha}")

    if current_bytes is None:
        notes.append("Current source file missing")
        return {"path": path, "status": STATUS_MISSING, "notes": notes}

    actual_current_sha = _sha256(current_bytes)

    if actual_current_sha == actual_original_sha:
        # Unchanged from original — disclosure's currentSha256 should also match.
        notes.append("Current file matches original Kiro output")
        return {"path": path, "status": STATUS_EXACT, "notes": notes}

    # File has been modified; check disclosure.
    if actual_current_sha == disclosed_current_sha:
        notes.append(
            f"Disclosed modification verified (current SHA-256: {actual_current_sha})"
        )
        return {"path": path, "status": STATUS_MODIFIED_DISCLOSED, "notes": notes}

    notes.append(
        f"Current SHA-256 {actual_current_sha} does not match "
        f"disclosed {disclosed_current_sha}"
    )
    return {"path": path, "status": STATUS_MODIFIED_UNVERIFIED, "notes": notes}


def audit_policy_tests(
    development_receipt: dict[str, Any],
    original_bytes: bytes | None,
    current_bytes: bytes | None,
) -> dict[str, Any]:
    """Audit tests/test_workbench_policy.py.

    No modification disclosure exists for this file; any difference is
    modified_unverified.
    """
    validate_development_receipt(development_receipt, "development-receipt.json")
    _source_bytes(original_bytes)
    _source_bytes(current_bytes)
    path = "kiroween-acp-bridge/tests/test_workbench_policy.py"
    notes: list[str] = []

    expected_original_sha = development_receipt["authoredFiles"][
        "tests/test_workbench_policy.py"
    ]

    if original_bytes is None:
        notes.append("Original response bytes not available")
        return {"path": path, "status": STATUS_MISSING, "notes": notes}

    actual_original_sha = _sha256(original_bytes)
    if actual_original_sha != expected_original_sha:
        notes.append(
            f"Original response hash mismatch: "
            f"expected {expected_original_sha}, got {actual_original_sha}"
        )
        return {"path": path, "status": STATUS_INVALID, "notes": notes}

    notes.append(f"Original SHA-256 verified: {actual_original_sha}")

    if current_bytes is None:
        notes.append("Current source file missing")
        return {"path": path, "status": STATUS_MISSING, "notes": notes}

    actual_current_sha = _sha256(current_bytes)

    if actual_current_sha == actual_original_sha:
        notes.append("Current file matches original Kiro output")
        return {"path": path, "status": STATUS_EXACT, "notes": notes}

    notes.append(
        f"Current SHA-256 {actual_current_sha} differs from original "
        f"{actual_original_sha}; no disclosure on record"
    )
    return {"path": path, "status": STATUS_MODIFIED_UNVERIFIED, "notes": notes}


def audit_ghost_garden(
    gameboy_receipt: dict[str, Any],
    response_bytes: bytes | None,
    current_bytes: bytes | None,
    disclosure: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Audit src/examples/ghost-garden.asm.

    A separately dated disclosure can explain a changed current file. It must
    agree with both original and current bytes; historical receipts stay intact.
    """
    validate_gameboy_receipt(gameboy_receipt, "gameboy-receipt.json")
    if disclosure is not None:
        validate_ghost_disclosure(disclosure, "ghost-garden-modifications")
    _source_bytes(response_bytes)
    _source_bytes(current_bytes)
    path = "vintage-workbench-ui/src/examples/ghost-garden.asm"
    notes: list[str] = []

    expected_sha = gameboy_receipt["responseSha256"]

    if response_bytes is None:
        notes.append("Original response.asm bytes not available")
        return {"path": path, "status": STATUS_MISSING, "notes": notes}

    actual_response_sha = _sha256(response_bytes)
    if actual_response_sha != expected_sha:
        notes.append(
            f"response.asm hash mismatch: "
            f"expected {expected_sha}, got {actual_response_sha}"
        )
        return {"path": path, "status": STATUS_INVALID, "notes": notes}

    notes.append(f"Original response.asm SHA-256 verified: {actual_response_sha}")

    if current_bytes is None:
        notes.append("Current source file missing")
        return {"path": path, "status": STATUS_MISSING, "notes": notes}

    actual_current_sha = _sha256(current_bytes)

    if disclosure is not None:
        if disclosure["originalKiroSha256"] != actual_response_sha:
            notes.append("Original receipt and modification disclosure disagree")
            return {"path": path, "status": STATUS_INVALID, "notes": notes}
        if disclosure["currentSha256"] != actual_current_sha:
            notes.append("Current source differs from the retrospective modification disclosure")
            return {"path": path, "status": STATUS_MODIFIED_UNVERIFIED, "notes": notes}
        if actual_current_sha != actual_response_sha:
            notes.append("Retrospective assistant modification disclosure matches original and current hashes")
            notes.append("This verifies disclosure consistency, not independent model authorship or runtime acceptance")
            return {"path": path, "status": STATUS_MODIFIED_DISCLOSED, "notes": notes}

    if actual_current_sha == actual_response_sha:
        notes.append("Current file matches original Kiro output")
        return {"path": path, "status": STATUS_EXACT, "notes": notes}

    notes.append(
        f"Current SHA-256 {actual_current_sha} differs from original; "
        "no per-file disclosure supplied in this scope"
    )
    return {"path": path, "status": STATUS_MODIFIED_UNVERIFIED, "notes": notes}


def audit_nes(
    nes_outcome: dict[str, Any],
) -> dict[str, Any]:
    """Report the NES blocked-attempt entry.

    This is always no_authorship_evidence; the fallback is assistant-authored.
    """
    validate_nes_outcome(nes_outcome, "nes-outcome.json")
    path = "vintage-workbench-ui/src/examples/lantern-patrol.asm"
    notes: list[str] = [
        "NES request was blocked; no model response or usage receipt obtained.",
        "No Kiro authorship claim is made.",
    ]
    fallback = nes_outcome.get("fallback", {})
    if isinstance(fallback, dict):
        fallback_path = fallback.get("path", "(unknown)")
        fallback_sha = fallback.get("sha256", "(none)")
        notes.append(
            f"Fallback file {fallback_path!r} is assistant-authored "
            f"(SHA-256: {fallback_sha})"
        )
    return {"path": path, "status": STATUS_NO_AUTHORSHIP, "notes": notes}


# ---------------------------------------------------------------------------
# Orchestrator
# ---------------------------------------------------------------------------

def _load_json_file(
    repo_root: pathlib.Path,
    rel: str,
    label: str,
) -> tuple[dict[str, Any], bytes]:
    """Read, size-check, and parse a JSON evidence file.

    Returns (parsed_object, raw_bytes).  Raises on any error.
    """
    p = _safe_resolve(repo_root, rel)
    raw = _read_file(p)
    obj = _load_json_strict(raw, label)
    if not isinstance(obj, dict):
        raise ValueError(f"{label}: top-level value must be a JSON object")
    return obj, raw


def run_audit(repo_root: pathlib.Path) -> dict[str, Any]:
    """Read only fixed records; never expose arbitrary evidence or OS errors."""
    errors = []
    details = []
    failures = {}

    def record_failure(rel, exc):
        kind = ("missing" if isinstance(exc, FileNotFoundError)
                else exc.kind if isinstance(exc, EvidenceError) else "invalid")
        failures[rel] = kind
        details.append({"path": rel, "kind": kind})
        descriptions = {"missing": "missing file", "safety": "unsafe path or nonregular file",
                        "invalid": "invalid, unreadable, or oversized evidence"}
        errors.append(rel + ": " + descriptions[kind])

    def read(rel, validator=None, *, optional=False):
        try:
            raw = _read_file(_safe_resolve(repo_root, rel))
            if validator is None:
                return raw
            obj = _load_json_strict(raw, rel)
            _object(obj)
            validator(obj, rel)
            return obj
        except FileNotFoundError as exc:
            if not optional:
                record_failure(rel, exc)
            return None
        except (OSError, ValueError, UnicodeError, RecursionError) as exc:
            record_failure(rel, exc)
            return None

    dev_path = "kiroween-acp-bridge/evidence/development-receipt.json"
    disclosure_path = "kiroween-acp-bridge/evidence/assistant-hardening.json"
    original_path = "kiroween-acp-bridge/evidence/kiro-authored-response.json"
    policy_path = "kiroween-acp-bridge/workbench_policy.py"
    tests_path = "kiroween-acp-bridge/tests/test_workbench_policy.py"
    gb_path = "vintage-workbench-ui/artifacts/kiro-gameboy-authorship/receipt.json"
    gb_original_path = "vintage-workbench-ui/artifacts/kiro-gameboy-authorship/response.asm"
    ghost_disclosure_path = "tools/provenance/ghost-garden-modifications-20261113.json"
    ghost_path = "vintage-workbench-ui/src/examples/ghost-garden.asm"
    nes_path = "vintage-workbench-ui/artifacts/kiro-nes-authorship/outcome.json"
    dev = read(dev_path, validate_development_receipt)
    disclosure = read(disclosure_path, validate_assistant_hardening)
    originals = read(original_path, lambda obj, _: extract_originals(obj))
    originals = extract_originals(originals) if originals is not None else {}
    gb = read(gb_path, validate_gameboy_receipt)
    ghost_disclosure = read(ghost_disclosure_path, validate_ghost_disclosure, optional=True)
    nes = read(nes_path, validate_nes_outcome)
    policy = read(policy_path)
    tests = read(tests_path)
    gb_original = read(gb_original_path)
    ghost = read(ghost_path)

    def contribution(path, dependencies, compute):
        kinds = {failures[p] for p in dependencies if p in failures}
        if kinds:
            status = STATUS_MISSING if kinds == {"missing"} else STATUS_INVALID
            return {"path": path, "status": status,
                    "notes": ["Required record unavailable or invalid; see fixed error categories"]}
        return compute()

    results = [
        contribution(policy_path, [dev_path, disclosure_path, original_path, policy_path],
                     lambda: audit_policy_module(dev, disclosure, originals["workbench_policy.py"], policy)),
        # A policy-source disclosure is not evidence for the independently authored tests.
        contribution(tests_path, [dev_path, original_path, tests_path],
                     lambda: audit_policy_tests(dev, originals["tests/test_workbench_policy.py"], tests)),
        contribution(ghost_path, [gb_path, gb_original_path, ghost_path, ghost_disclosure_path],
                     lambda: audit_ghost_garden(gb, gb_original, ghost, ghost_disclosure)),
        contribution("vintage-workbench-ui/src/examples/lantern-patrol.asm", [nes_path],
                     lambda: audit_nes(nes)),
    ]
    passing = {STATUS_EXACT, STATUS_MODIFIED_DISCLOSED, STATUS_NO_AUTHORSHIP}
    return {
        "scope": "bounded - policy module, policy tests, Ghost Garden, NES attempt",
        "coverage_note": "These records do not cover earlier UI/project-state output or all files in the application.",
        "evidence_limit": "Hashes compare retained records; they do not independently attest the remote generator or competition eligibility.",
        "overall": "pass" if not errors and all(r["status"] in passing for r in results) else "fail",
        "errors": errors,
        "error_details": details,
        "contributions": results,
    }


def _determine_exit_code(report: dict[str, Any]) -> int:
    if any(e.get("kind") == "safety" for e in report.get("error_details", [])):
        return 3
    if report["errors"]:
        return 2
    statuses = {r["status"] for r in report["contributions"]}
    if statuses & {STATUS_MODIFIED_UNVERIFIED, STATUS_MISSING, STATUS_INVALID}:
        return 1
    return 0


def _print_report(report: dict[str, Any]) -> None:
    print("Kiro provenance audit")
    print("=" * 60)
    print(f"Scope    : {report['scope']}")
    print(f"Coverage : {report['coverage_note']}")
    print(f"Overall  : {report['overall'].upper()}")
    if report["errors"]:
        print()
        print("ERRORS:")
        for e in report["errors"]:
            print(f"  ! {e}")
    print()
    print("Contributions:")
    for c in report["contributions"]:
        print(f"  [{c['status']}] {c['path']}")
        for n in c["notes"]:
            print(f"      - {n}")
    print()
    # Stable JSON output.
    print(json.dumps(report, indent=2, sort_keys=True))


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Audit fixed retained Kiro provenance records offline.")
    parser.add_argument("--json", action="store_true", help="Print only deterministic JSON")
    args = parser.parse_args(argv)
    try:
        report = run_audit(_repo_root())
    except (OSError, ValueError, UnicodeError, RecursionError):
        print("Audit could not complete; no raw evidence was printed.", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(report, indent=2, sort_keys=True))
    else:
        _print_report(report)
    return _determine_exit_code(report)


if __name__ == "__main__":
    sys.exit(main())
