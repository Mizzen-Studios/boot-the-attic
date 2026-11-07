#!/usr/bin/env python3
"""Check or refresh checkpoint hashes from exact staged regular-file bytes.

Stage intended additions/changes/deletions first. This tool never stages,
commits, contacts a remote or rewrites historical evidence. Existing manifest
metadata is preserved; only its file inventory is replaced with --write.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import stat
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = 'MANIFEST.json'


def git(root: Path, *args: str) -> bytes:
    return subprocess.check_output(['git', '-c', 'core.hooksPath=/dev/null', *args],
                                   cwd=root, stderr=subprocess.PIPE, timeout=30)


def regular_bytes(root: Path, relative: str) -> bytes:
    parts = PurePosixPath(relative).parts
    if not parts or relative.startswith('/') or any(p in ('.', '..') for p in parts):
        raise ValueError(f'Invalid tracked path: {relative!r}')
    path = root
    for part in parts:
        path = path / part
        if path.is_symlink():
            raise ValueError(f'Symlink inputs are not supported: {relative!r}')
    if not stat.S_ISREG(path.stat().st_mode):
        raise ValueError(f'Not a regular tracked file: {relative!r}')
    return path.read_bytes()


def unique_object(pairs):
    result = {}
    for name, value in pairs:
        if name in result:
            raise ValueError(f'Duplicate manifest key: {name}')
        result[name] = value
    return result


def build_manifest(root: Path) -> tuple[dict, bytes, bytes]:
    root = root.resolve(strict=True)
    raw = regular_bytes(root, MANIFEST)
    current = json.loads(raw, object_pairs_hook=unique_object)
    if not isinstance(current, dict) or current.get('excludedFiles') != [MANIFEST] or not isinstance(current.get('files'), dict):
        raise ValueError('Expected a checkpoint manifest with only MANIFEST.json self-excluded.')
    index = git(root, 'ls-files', '--stage', '-z')
    algorithm = git(root, 'rev-parse', '--show-object-format').decode().strip()
    if algorithm not in ('sha1', 'sha256'):
        raise ValueError('Unsupported Git object format.')
    files = {}
    manifest_seen = False
    for entry in index.split(b'\0'):
        if not entry:
            continue
        info, relative = entry.split(b'\t', 1)
        mode, object_id, stage = info.decode('ascii').split()
        name = relative.decode('utf-8')
        if stage != '0' or mode not in ('100644', '100755'):
            raise ValueError(f'Unmerged or non-regular index entry: {name!r}')
        if name == MANIFEST:
            manifest_seen = True
            continue
        data = regular_bytes(root, name)
        blob = hashlib.new(algorithm, b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
        if blob != object_id:
            raise ValueError(f'Working bytes differ from the index; stage or preserve the intended version first: {name!r}')
        files[name] = hashlib.sha256(data).hexdigest()
    if not manifest_seen:
        raise ValueError('MANIFEST.json must already be tracked or staged.')
    if git(root, 'ls-files', '--stage', '-z') != index:
        raise ValueError('Index changed while hashing; retry after staging is finished.')
    return {**current, 'files': dict(sorted(files.items()))}, raw, index


def refresh(root: Path, write: bool = False) -> int:
    expected, original, index = build_manifest(root)
    target = root / MANIFEST
    actual = json.loads(original)
    if not write:
        if actual != expected:
            raise ValueError('Checkpoint file hashes or inventory are stale; stage intended files, then run with --write.')
        return len(expected['files'])
    encoded = (json.dumps(expected, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    # A new file plus atomic replace prevents a partial manifest on interruption.
    # Refuse to replace a manifest/index another process changed during this run.
    fd, temporary = tempfile.mkstemp(prefix='.checkpoint-manifest-', dir=root)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temporary, stat.S_IMODE(target.stat().st_mode))
        if regular_bytes(root, MANIFEST) != original or git(root, 'ls-files', '--stage', '-z') != index:
            raise ValueError('Manifest or index changed while preparing the update; nothing replaced.')
        os.replace(temporary, target)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)
    return len(expected['files'])


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument('--check', action='store_true', help='Check only (the default)')
    actions.add_argument('--write', action='store_true', help='Atomically refresh hashes; does not stage the manifest')
    args = parser.parse_args(argv)
    try:
        count = refresh(ROOT, args.write)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(f'Checkpoint manifest not updated: {error}', file=sys.stderr)
        return 1
    print(f'Checkpoint manifest {"refreshed" if args.write else "verified"}: {count} exact staged files. No commit or remote operation.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
