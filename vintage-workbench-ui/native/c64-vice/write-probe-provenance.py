#!/usr/bin/env python3
"""Record or verify SHA-256 hashes for the opt-in VICE probe build.

  write-probe-provenance.py <output-dir>            write BUILD-PROBE-PROVENANCE.json
  write-probe-provenance.py --verify <output-dir>   recompute and compare, exit 1 on any mismatch

Reads only files inside the repository, plus exactly vice-probe.mjs,
vice-probe.wasm and BUILD-PROBE-PROVENANCE.json in <output-dir>. Never touches
the ordinary vice.mjs, vice.wasm or BUILD-PROVENANCE.json. Hashes are computed,
never supplied. The record states hashes only; it does not claim any testing.
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Final, TypedDict

ROOT: Final = Path(__file__).resolve().parents[2]
ORDINARY_OUT: Final = ROOT / "src/vendor/vice"
SOURCE_DIR: Final = "src/vendor/vice/source"

# Repo-native inputs, as repo-relative paths.
REPO_INPUTS: Final = (
    "native/c64-vice/probe.patch",
    "native/c64-vice/probe/bridge.c",
    "native/c64-vice/probe/link.sh",
    "native/c64-vice/probe/exports.json",
    "native/c64-vice/build-probe.sh",
    "native/c64-vice/write-probe-provenance.py",
    f"{SOURCE_DIR}/FILES.sha256",
    f"{SOURCE_DIR}/PROVENANCE.json",
    f"{SOURCE_DIR}/emscripten-4.0.10-runtime-source.tar.json",
)
# Checksum lists. Each list is hashed, and every file it names is verified and hashed.
SUMS_FILES: Final = ("SHA256SUMS", "RUNTIME-SHA256SUMS")
OUTPUTS: Final = ("vice-probe.mjs", "vice-probe.wasm")
RECORD_NAME: Final = "BUILD-PROBE-PROVENANCE.json"
SUMS_LINE: Final = re.compile(r"^([0-9a-f]{64}) [ *]([^/\\\s][^/\\]*)$")


class Failure(Exception):
    pass


class BuildEnvironment(TypedDict):
    SOURCE_DATE_EPOCH: str
    TZ: str
    LC_ALL: str
    GIT_VERSION: str
    VICE_NATIVE_PROBE: str
    VICE_PROBE_MAX_CALLS: str | None


class ProbeRecord(TypedDict):
    buildEnvironment: BuildEnvironment
    compiler: str
    inputs: dict[str, str]
    outputs: dict[str, str]
    firmwareBundled: bool
    note: str


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    try:
        with path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1 << 20), b""):
                digest.update(chunk)
    except OSError as error:
        raise Failure(f"cannot read {path}: {error}") from error
    return digest.hexdigest()


def listed_sources() -> dict[str, str]:
    """Verify every file named in the checksum lists and return repo-path -> sha256."""
    found: dict[str, str] = {}
    for sums_name in SUMS_FILES:
        sums_path = ROOT / SOURCE_DIR / sums_name
        found[f"{SOURCE_DIR}/{sums_name}"] = sha256(sums_path)
        lines = [ln for ln in sums_path.read_text(encoding="utf-8").splitlines() if ln.strip()]
        if not lines:
            raise Failure(f"{sums_name} lists no files")
        for line in lines:
            match = SUMS_LINE.match(line)
            if match is None:
                raise Failure(f"{sums_name}: unsupported line: {line!r}")
            expected, name = match.groups()
            if name in ("..", "."):
                raise Failure(f"{sums_name}: unsafe name: {name!r}")
            key = f"{SOURCE_DIR}/{name}"
            actual = sha256(ROOT / key)
            if actual != expected:
                raise Failure(f"{key}: sha256 {actual} does not match {sums_name} ({expected})")
            if found.setdefault(key, actual) != actual:
                raise Failure(f"{key}: conflicting hashes")
    return found


def collect_inputs() -> dict[str, str]:
    inputs = {path: sha256(ROOT / path) for path in REPO_INPUTS}
    inputs.update(listed_sources())
    return dict(sorted(inputs.items()))


def collect_outputs(out: Path) -> dict[str, str]:
    return {name: sha256(out / name) for name in OUTPUTS}


def output_dir(argument: str) -> Path:
    out = Path(argument).resolve()
    if not out.is_dir():
        raise Failure(f"not a directory: {out}")
    if out == ORDINARY_OUT.resolve():
        raise Failure(f"refusing the ordinary output directory: {out}")
    return out


def compiler_version() -> str:
    result = subprocess.run(["emcc", "--version"], check=True, capture_output=True, text=True)
    return result.stdout.splitlines()[0]


def write_record(out: Path) -> None:
    import os

    record: ProbeRecord = {
        "buildEnvironment": {
            "SOURCE_DATE_EPOCH": "0",
            "TZ": "UTC",
            "LC_ALL": "C",
            "GIT_VERSION": '" unknown"',
            "VICE_NATIVE_PROBE": "1",
            "VICE_PROBE_MAX_CALLS": os.environ.get("VICE_PROBE_MAX_CALLS") or None,
        },
        "compiler": compiler_version(),
        "inputs": collect_inputs(),
        "outputs": collect_outputs(out),
        "firmwareBundled": False,
        "note": "Hashes only. No functional testing of these outputs is claimed.",
    }
    # Mode "x" fails instead of overwriting an existing record.
    try:
        with (out / RECORD_NAME).open("x", encoding="utf-8", newline="\n") as handle:
            handle.write(json.dumps(record, indent=2) + "\n")
    except OSError as error:
        raise Failure(f"cannot create {out / RECORD_NAME}: {error}") from error
    for name, digest in record["outputs"].items():
        print(f"{digest}  {name}")


def verify_record(out: Path) -> None:
    try:
        recorded = json.loads((out / RECORD_NAME).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise Failure(f"cannot load {RECORD_NAME}: {error}") from error
    problems: list[str] = []
    for section, current in (("inputs", collect_inputs()), ("outputs", collect_outputs(out))):
        old = recorded.get(section)
        if not isinstance(old, dict):
            problems.append(f"{section}: missing from record")
            continue
        for key in sorted(old.keys() | current.keys()):
            if old.get(key) != current.get(key):
                problems.append(f"{section}: {key}: recorded {old.get(key)} current {current.get(key)}")
    if problems:
        raise Failure("mismatch\n" + "\n".join(problems))
    print("recorded hashes match current inputs and outputs")


def main(argv: list[str]) -> int:
    verify = argv[:1] == ["--verify"]
    args = argv[1:] if verify else argv
    if len(args) != 1:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        out = output_dir(args[0])
        (verify_record if verify else write_record)(out)
    except (Failure, subprocess.CalledProcessError, FileNotFoundError) as error:
        print(f"write-probe-provenance: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
