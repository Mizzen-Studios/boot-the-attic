#!/usr/bin/env python3
"""Integrate reviewed learning studio only after exact tested base recovery."""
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
base='3c556db3cd16c7a8c34471454d7699aba57c2ba0'
paths=set(["vintage-workbench-ui/src/room.html","vintage-workbench-ui/src/learning-workbench.mjs","vintage-workbench-ui/src/first-creation-guide.mjs","vintage-workbench-ui/src/kiro-workbench.js","vintage-workbench-ui/src/learning-studio.css","vintage-workbench-ui/tests/test_learning_studio.cjs","vintage-workbench-ui/tests/test_learning_ui.cjs","vintage-workbench-ui/tests/test_first_creation_ui.cjs","vintage-workbench-ui/LEARNING-STUDIO.md"])
env=dict(os.environ, GIT_AUTHOR_NAME='dot', GIT_AUTHOR_EMAIL='dot@localhost',
         GIT_COMMITTER_NAME='dot', GIT_COMMITTER_EMAIL='dot@localhost',
         GIT_AUTHOR_DATE='2026-11-09T22:08:54+00:00', GIT_COMMITTER_DATE='2026-11-09T22:08:54+00:00',
         PYTHONDONTWRITEBYTECODE='1')
def git(*args):
    return subprocess.check_output(['git','-c','core.hooksPath=/dev/null',*args],cwd=source,env=env,timeout=120).decode().strip()
assert git('rev-parse','HEAD')==base
assert not git('status','--porcelain')
assert hashlib.sha256(patch.read_bytes()).hexdigest()=='ae9ae37a75e5b59a732972e37b17d37b53607771ad2b39f644a79314e0c2e967'
git('apply','--check','--index','--whitespace=error-all',str(patch))
git('apply','--index','--whitespace=error-all',str(patch))
assert set(git('diff','--cached','--name-only').splitlines())==paths
subprocess.run([sys.executable,'tools/update_checkpoint_manifest.py','--write'],cwd=source,env=env,check=True,timeout=120)
git('add','--','MANIFEST.json')
assert set(git('diff','--cached','--name-only').splitlines())==paths|{'MANIFEST.json'}
git('commit','-m','Make Learning, Guide and Kiro action-led and accessible')
assert not git('status','--porcelain')
commit=git('rev-parse','HEAD');tree=git('rev-parse','HEAD^{tree}')
subprocess.run([sys.executable,'tools/update_checkpoint_manifest.py','--check'],cwd=source,env=env,check=True,timeout=120)
print(json.dumps({'studioCandidateCommit':commit,'studioCandidateTree':tree,'originalCandidate':base,
                  'changedPaths':sorted(paths|{'MANIFEST.json'}),'published':False},indent=2),flush=True)
with tempfile.TemporaryDirectory(prefix='second-life-studio-bundle-') as temp:
    bundle=Path(temp)/'studio-candidate.bundle'
    git('bundle','create',str(bundle),base+'..HEAD')
    git('bundle','verify',str(bundle))
    data=bundle.read_bytes()
    print('SECOND_LIFE_STUDIO_BUNDLE_SHA256='+hashlib.sha256(data).hexdigest())
    print('SECOND_LIFE_STUDIO_BUNDLE_BASE64_BEGIN')
    encoded=base64.b64encode(data).decode()
    for start in range(0,len(encoded),4096):print(encoded[start:start+4096])
    print('SECOND_LIFE_STUDIO_BUNDLE_BASE64_END',flush=True)

