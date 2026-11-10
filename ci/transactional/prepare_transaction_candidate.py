#!/usr/bin/env python3
"""Integrate transactional browser persistence fixes into the complete verified input candidate."""
import sys
sys.dont_write_bytecode=True
import base64, hashlib, json, os, subprocess, tempfile
from pathlib import Path
source,control=[Path(p).resolve(strict=True) for p in sys.argv[1:]]
changes=json.loads((control/'change-set.json').read_text())
patch=control/'transactional-storage-improvements.patch'
base='d28fdd753d5d568a7a4b83c4bc0ab82d76e3d206'
tree='52215f10343770c860d728c9dd63f15f437ff22c'
env=dict(os.environ,GIT_AUTHOR_NAME='dot',GIT_AUTHOR_EMAIL='dot@localhost',
    GIT_COMMITTER_NAME='dot',GIT_COMMITTER_EMAIL='dot@localhost',
    GIT_AUTHOR_DATE='2026-11-10T23:35:54+00:00',
    GIT_COMMITTER_DATE='2026-11-10T23:35:54+00:00',PYTHONDONTWRITEBYTECODE='1')
def git(*args):
    return subprocess.check_output(['git','-c','core.hooksPath=/dev/null',*args],cwd=source,env=env,timeout=120).decode().strip()
def manifest(flag):
    subprocess.run([sys.executable,'tools/update_checkpoint_manifest.py',flag],cwd=source,env=env,check=True,timeout=120)
assert changes['baseCommit']==base and changes['baseTree']==tree
assert hashlib.sha256(patch.read_bytes()).hexdigest()==changes['patchSha256']
assert git('rev-parse','HEAD')==base and git('rev-parse','HEAD^{tree}')==tree
assert not git('status','--porcelain'),'Complete source must be clean'
assert not git('remote'),'Candidate must have no remote'
git('fsck','--full','--strict')
before_paths=set(git('ls-files','-z').split('\0'))-{''}
assert len(before_paths)==changes['baseTrackedFiles']==4796
manifest('--check')
paths={record['path'] for record in changes['files']}
assert len(paths)==len(changes['files']) and 'MANIFEST.json' not in paths
for record in changes['files']:
    path=source/record['path']
    assert path.resolve().is_relative_to(source) and not path.is_symlink()
    if record['beforeSha256'] is None:
        assert not path.exists() and record['path'] not in before_paths
    else:
        assert record['path'] in before_paths and path.is_file()
        assert hashlib.sha256(path.read_bytes()).hexdigest()==record['beforeSha256']
        assert git('rev-parse',base+':'+record['path'])==record['beforeGitBlob']
git('apply','--check','--index','--whitespace=error-all',str(patch))
git('apply','--index','--whitespace=error-all',str(patch))
assert set(git('diff','--cached','--name-only').splitlines())==paths
for record in changes['files']:
    data=(source/record['path']).read_bytes()
    assert len(data)==record['bytes'] and hashlib.sha256(data).hexdigest()==record['afterSha256']
manifest('--write')
git('add','--','MANIFEST.json')
assert set(git('diff','--cached','--name-only').splitlines())==paths|{'MANIFEST.json'}
git('diff','--cached','--check')
git('commit','-m','Preserve browser saves with transactional document storage')
assert not git('status','--porcelain')
manifest('--check');git('fsck','--full','--strict')
commit,tree=git('rev-parse','HEAD'),git('rev-parse','HEAD^{tree}')
after_paths=set(git('ls-files','-z').split('\0'))-{''}
assert after_paths==before_paths|paths,'No baseline paths may be removed'
print('TRANSACTIONAL_STORAGE_CANDIDATE='+json.dumps({'commit':commit,'tree':tree,'base':base,
    'trackedFiles':len(after_paths),'changedPaths':sorted(paths|{'MANIFEST.json'}),
    'patchSha256':changes['patchSha256'],'completeCheckout':True,'dirty':False,'published':False}),flush=True)
with tempfile.TemporaryDirectory(prefix='second-life-transaction-bundle-') as temp:
    bundle=Path(temp)/'transaction-candidate.bundle'
    git('bundle','create',str(bundle),base+'..HEAD');git('bundle','verify',str(bundle))
    data=bundle.read_bytes()
    print('SECOND_LIFE_TRANSACTION_BUNDLE_SHA256='+hashlib.sha256(data).hexdigest())
    print('SECOND_LIFE_TRANSACTION_BUNDLE_BASE64_BEGIN')
    encoded=base64.b64encode(data).decode()
    for start in range(0,len(encoded),4096):print(encoded[start:start+4096])
    print('SECOND_LIFE_TRANSACTION_BUNDLE_BASE64_END',flush=True)

