#!/usr/bin/env python3
"""Apply the reviewed delta only to complete, hash-verified b0b9e618 source.

No remote, network, installation, deployment, security or billing changes.
The emitted incremental bundle is a recovery input, not a passing test claim.
"""
import sys
sys.dont_write_bytecode = True
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

source, control = [Path(p).resolve(strict=True) for p in sys.argv[1:]]
patch = control / 'council-improvements.patch'
changes = json.loads((control / 'change-set.json').read_text())
base = 'b0b9e618885b56eeb076fc201b25effd262109c6'
base_tree = '063a4fea148bd14752a1008c204180b1c5924d90'
patch_hash = '426e059b0db0bb6f76263660d4acfa36be83f8f363d272f9cccac94e92992dc2'
env = dict(os.environ, GIT_AUTHOR_NAME='dot', GIT_AUTHOR_EMAIL='dot@localhost',
           GIT_COMMITTER_NAME='dot', GIT_COMMITTER_EMAIL='dot@localhost',
           GIT_AUTHOR_DATE='2026-11-10T11:20:00+00:00',
           GIT_COMMITTER_DATE='2026-11-10T11:20:00+00:00', PYTHONDONTWRITEBYTECODE='1')

def git(*args):
    return subprocess.check_output(['git', '-c', 'core.hooksPath=/dev/null', *args],
                                   cwd=source, env=env, timeout=120).decode().strip()

def check_manifest(flag):
    subprocess.run([sys.executable, 'tools/update_checkpoint_manifest.py', flag],
                   cwd=source, env=env, check=True, timeout=120)

assert changes['baseCommit'] == base and changes['baseTree'] == base_tree
assert changes['patchSha256'] == patch_hash
assert hashlib.sha256(patch.read_bytes()).hexdigest() == patch_hash
assert git('rev-parse', 'HEAD') == base
assert git('rev-parse', 'HEAD^{tree}') == base_tree
assert not git('status', '--porcelain'), 'Source must be clean before integration'
assert git('remote') == '', 'Candidate must have no remote'
git('fsck', '--full', '--strict')
before_paths = set(git('ls-files', '-z').split('\0')) - {''}
assert len(before_paths) == 4787, 'Complete tracked baseline inventory required'
check_manifest('--check')
paths = {x['path'] for x in changes['files']}
assert len(paths) == len(changes['files']) == 23
assert 'MANIFEST.json' not in paths
for record in changes['files']:
    path = source / record['path']
    assert path.resolve().is_relative_to(source) and not path.is_symlink()
    if record['beforeSha256'] is None:
        assert not path.exists() and record['path'] not in before_paths
    else:
        assert record['path'] in before_paths and path.is_file()
        assert hashlib.sha256(path.read_bytes()).hexdigest() == record['beforeSha256']
git('apply', '--check', '--index', '--whitespace=error-all', str(patch))
git('apply', '--index', '--whitespace=error-all', str(patch))
assert set(git('diff', '--cached', '--name-only').splitlines()) == paths
for record in changes['files']:
    data = (source / record['path']).read_bytes()
    assert len(data) == record['bytes']
    assert hashlib.sha256(data).hexdigest() == record['afterSha256']
check_manifest('--write')
git('add', '--', 'MANIFEST.json')
assert set(git('diff', '--cached', '--name-only').splitlines()) == paths | {'MANIFEST.json'}
git('diff', '--cached', '--check')
git('commit', '-m', 'Connect measured cartridge play and confirm learner predictions safely')
assert not git('status', '--porcelain')
check_manifest('--check')
git('fsck', '--full', '--strict')
commit, tree = git('rev-parse', 'HEAD'), git('rev-parse', 'HEAD^{tree}')
tracked = set(git('ls-files', '-z').split('\0')) - {''}
assert tracked == before_paths | paths, 'No baseline files may be lost'
print('COUNCIL_CANDIDATE=' + json.dumps({'commit': commit, 'tree': tree, 'base': base,
      'baseTree': base_tree, 'trackedFiles': len(tracked), 'changedPaths': sorted(paths | {'MANIFEST.json'}),
      'completeCheckout': True, 'dirty': False, 'published': False}), flush=True)
with tempfile.TemporaryDirectory(prefix='second-life-council-bundle-') as temp:
    bundle = Path(temp) / 'council-candidate.bundle'
    git('bundle', 'create', str(bundle), base + '..HEAD')
    git('bundle', 'verify', str(bundle))
    data = bundle.read_bytes()
    print('SECOND_LIFE_COUNCIL_BUNDLE_SHA256=' + hashlib.sha256(data).hexdigest())
    print('SECOND_LIFE_COUNCIL_BUNDLE_BASE64_BEGIN')
    encoded = base64.b64encode(data).decode()
    for start in range(0, len(encoded), 4096):
        print(encoded[start:start + 4096])
    print('SECOND_LIFE_COUNCIL_BUNDLE_BASE64_END', flush=True)
