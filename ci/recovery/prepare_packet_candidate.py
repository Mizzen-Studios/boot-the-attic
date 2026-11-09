#!/usr/bin/env python3
"""Integrate reviewed packet fix only after complete original Git recovery."""
import sys
sys.dont_write_bytecode = True
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

source, patch = map(lambda p: Path(p).resolve(), sys.argv[1:])
base='bf2e70c446b3226df85c562f13662b0295ecc53b'
paths={'tools/prepare_kiro_development.py','tools/tests/test_prepare_kiro_development.py'}
env=dict(os.environ, GIT_AUTHOR_NAME='dot', GIT_AUTHOR_EMAIL='dot@localhost',
         GIT_COMMITTER_NAME='dot', GIT_COMMITTER_EMAIL='dot@localhost',
         GIT_AUTHOR_DATE='2026-11-09T17:47:43+00:00', GIT_COMMITTER_DATE='2026-11-09T17:47:43+00:00',
         PYTHONDONTWRITEBYTECODE='1')
def git(*args):
    return subprocess.check_output(['git','-c','core.hooksPath=/dev/null',*args],cwd=source,env=env,timeout=120).decode().strip()
assert git('rev-parse','HEAD')==base
assert not git('status','--porcelain')
assert hashlib.sha256(patch.read_bytes()).hexdigest()=='2c3d1e0f6b6bdb833016bad2697c8e8e95d123f3094c4de1f38f32d1efcb29da'
git('apply','--check','--index','--whitespace=error-all',str(patch))
git('apply','--index','--whitespace=error-all',str(patch))
assert set(git('diff','--cached','--name-only').splitlines())==paths
subprocess.run([sys.executable,'tools/update_checkpoint_manifest.py','--write'],cwd=source,env=env,check=True,timeout=120)
git('add','--','MANIFEST.json')
assert set(git('diff','--cached','--name-only').splitlines())==paths|{'MANIFEST.json'}
git('commit','-m','Keep development packet bounded without duplicating source metadata')
assert not git('status','--porcelain')
commit=git('rev-parse','HEAD');tree=git('rev-parse','HEAD^{tree}')
subprocess.run([sys.executable,'tools/update_checkpoint_manifest.py','--check'],cwd=source,env=env,check=True,timeout=120)
print(json.dumps({'packetCandidateCommit':commit,'packetCandidateTree':tree,'originalCandidate':base,
                  'changedPaths':sorted(paths|{'MANIFEST.json'}),'published':False},indent=2),flush=True)
with tempfile.TemporaryDirectory(prefix='second-life-packet-bundle-') as temp:
    bundle=Path(temp)/'packet-candidate.bundle'
    git('bundle','create',str(bundle),base+'..HEAD')
    git('bundle','verify',str(bundle))
    data=bundle.read_bytes()
    print('SECOND_LIFE_PACKET_BUNDLE_SHA256='+hashlib.sha256(data).hexdigest())
    print('SECOND_LIFE_PACKET_BUNDLE_BASE64_BEGIN')
    encoded=base64.b64encode(data).decode()
    for start in range(0,len(encoded),4096):print(encoded[start:start+4096])
    print('SECOND_LIFE_PACKET_BUNDLE_BASE64_END',flush=True)
