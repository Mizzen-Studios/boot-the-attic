#!/usr/bin/env python3
"""Check that a local release index exactly matches explicit paths at a reviewed commit.

This read-only check compares Git entries, not working-tree files. It never
stages, creates a commit, contacts a remote or decides publication rights.
"""
from __future__ import annotations

import argparse
from pathlib import Path
import re
import subprocess
import sys

from update_checkpoint_manifest import git

REGULAR_MODES = {b'100644', b'100755'}


def entries(raw: bytes, *, index: bool) -> dict[bytes, tuple[bytes, bytes]]:
    parsed = {}
    for record in raw.split(b'\0'):
        if not record:
            continue
        info, name = record.split(b'\t', 1)
        if index:
            mode, oid, stage = info.split()
            if stage != b'0':
                raise ValueError(f'Unmerged index entry: {name!r}')
        else:
            mode, kind, oid = info.split()
            if kind != b'blob':
                raise ValueError(f'Not a blob in reviewed source: {name!r}')
        if name in parsed:
            raise ValueError(f'Duplicate Git entry: {name!r}')
        parsed[name] = (mode, oid)
    return parsed


def review_paths(raw: bytes) -> set[bytes]:
    if not raw or not raw.endswith(b'\0'):
        raise ValueError('Supply an explicit nonempty NUL-delimited path list.')
    parts = raw[:-1].split(b'\0')
    for path in parts:
        if any(part in (b'', b'.', b'..', b'.git') for part in path.split(b'/')):
            raise ValueError(f'Invalid reviewed path: {path!r}')
    if len(parts) != len(set(parts)):
        raise ValueError('Duplicate reviewed path.')
    return set(parts)


def verify(source: Path, commit: str, path_list: Path, target: Path) -> int:
    if not re.fullmatch(r'(?:[a-f0-9]{40}|[a-f0-9]{64})', commit):
        raise ValueError('Provide the full reviewed commit ID, not a branch or abbreviation.')
    if git(source, '--no-replace-objects', 'rev-parse', '--verify', f'{commit}^{{commit}}').strip() != commit.encode():
        raise ValueError('The provided ID does not identify the exact reviewed commit.')
    if git(source, 'rev-parse', '--show-object-format') != git(target, 'rev-parse', '--show-object-format'):
        raise ValueError('Source and release repositories use different Git object formats.')
    paths = review_paths(path_list.read_bytes())
    tree = entries(git(source, '--no-replace-objects', 'ls-tree', '-r', '-z', '--full-tree', commit), index=False)
    missing_source = paths - tree.keys()
    if missing_source:
        raise ValueError(f'Reviewed path absent from source: {min(missing_source)!r}')
    for path in paths:
        if tree[path][0] not in REGULAR_MODES:
            raise ValueError(f'Non-regular reviewed path: {path!r}')
    current = entries(git(target, 'ls-files', '--stage', '-z', '--full-name'), index=True)
    errors = []
    for label, values in (
        ('Missing staged', paths - current.keys()),
        ('Unexpected staged', current.keys() - paths),
        ('Wrong staged mode or blob', {p for p in paths & current.keys() if tree[p] != current[p]}),
    ):
        if values:
            errors.append(f'{label}: {len(values)} (first: {min(values)!r})')
    if errors:
        raise ValueError('; '.join(errors))
    return len(paths)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, type=Path)
    parser.add_argument('--commit', required=True)
    parser.add_argument('--paths', required=True, type=Path)
    parser.add_argument('--target', required=True, type=Path)
    args = parser.parse_args()
    try:
        count = verify(args.source, args.commit, args.paths, args.target)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(f'Release index not verified: {error}', file=sys.stderr)
        return 1
    print(f'Verified {count} exact staged paths, modes and Git blobs. Not publication clearance.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
