#!/usr/bin/env python3
"""Read-only inventory. Run from fully restored, clean candidate checkout.
Usage: python collect-clean-candidate-inventory.py FULL_COMMIT FULL_TREE > inventory.json
No dependency install, source output, uploads, workflow dispatch or deployment.
"""
import hashlib,json,subprocess,sys
commit,tree=sys.argv[1:]
def git(*a):return subprocess.check_output(['git',*a])
assert git('rev-parse','HEAD').decode().strip()==commit
assert git('rev-parse','HEAD^{tree}').decode().strip()==tree
assert not git('status','--porcelain'), 'checkout must be complete and clean'
rows=[]
for entry in git('ls-tree','-rz','--full-tree','HEAD','vintage-workbench-ui/src').split(b'\0'):
 if not entry:continue
 meta,p=entry.split(b'\t'); mode,kind,oid=meta.decode().split();p=p.decode();assert kind=='blob' and mode in ('100644','100755')
 b=git('cat-file','blob',oid); raw=hashlib.sha1(b).hexdigest(); assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==oid
 rows.append({'repositoryPath':p,'deploymentPath':p.removeprefix('vintage-workbench-ui/src/'),'gitBlob':oid,'mode':mode,'size':len(b),'sha1':raw,'sha256':hashlib.sha256(b).hexdigest()})
print(json.dumps({'commit':commit,'tree':tree,'files':rows},indent=2))
