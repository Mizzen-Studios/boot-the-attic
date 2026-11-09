#!/usr/bin/env python3
"""Restore original candidate objects without publishing or changing product bytes."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys

BASE = '2854dacbd8ec140959b6b86ea770368ac17f2c9c'
BASE_TREE = 'b21bcf71ca159b2bb3a5b65906f166e34f21285e'
IMPORTED = 'b49f5f22b63578f0fd7e991d7334e969e5bf7c26'
CANDIDATE = 'bf2e70c446b3226df85c562f13662b0295ecc53b'
TREE = '6b9be2c0b6a23437483684ca8412bdaf2824db1c'
EXPECTED = {
 'candidate-50eb658.bundle': 'c1a51c604a4b4f3df78644a9f40245d886b562549fb4eb80a2dbc1791315e50f',
 'candidate-7e70e48.bundle': '92a45b3fee32ff4df89d0b27f61dcd8aa84cecbc60ec24ad58606c8cf3390312',
 'candidate-bf2e70c.bundle': 'de478e53cc4ba8119f9214d65a0e067b75ae51f750645e49fb900043765e7d8c',
}

def main():
    source, bundle_dir = map(lambda p: Path(p).resolve(), sys.argv[1:])
    def git(*args):
        return subprocess.check_output(['git', '-c', 'core.hooksPath=/dev/null', *args], cwd=source, timeout=120).decode().strip()
    assert git('rev-parse', 'HEAD') == BASE
    assert git('rev-parse', 'HEAD^{tree}') == BASE_TREE
    assert not git('status', '--porcelain')
    assert json.loads((bundle_dir/'bundle-sha256.json').read_text()) == EXPECTED
    # checkout's persist-credentials:false has already removed its temporary auth.
    # Drop the remote in the restored checkout as an extra accidental-push guard.
    git('remote', 'remove', 'origin')
    assert git('hash-object', '-w', '-t', 'commit', str(bundle_dir/'baseline-commit.txt')) == IMPORTED
    for name, digest in EXPECTED.items():
        data = base64.b64decode((bundle_dir/(name+'.b64')).read_text().strip(), validate=True)
        assert hashlib.sha256(data).hexdigest() == digest
        path = bundle_dir/name
        with path.open('xb') as handle:
            handle.write(data)
        git('bundle', 'verify', str(path))
        git('bundle', 'unbundle', str(path))
    assert git('rev-parse', CANDIDATE+'^{tree}') == TREE
    git('checkout', '--detach', CANDIDATE)
    git('fsck', '--full', '--strict', '--no-reflogs')
    assert not git('status', '--porcelain')
    files = [p for p in git('ls-files', '-z').split('\0') if p]
    assert len(files) == 4784, len(files)
    assert all((source/p).is_file() for p in files)
    print(json.dumps({'restoredCommit': CANDIDATE, 'restoredTree': TREE, 'trackedPaths': len(files),
                      'allFilesPresent': True, 'gitObjectsVerified': True,
                      'published': False, 'candidateSourceChanged': False}, indent=2), flush=True)

if __name__ == '__main__':
    main()
