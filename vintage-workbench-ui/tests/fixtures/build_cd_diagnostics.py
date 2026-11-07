#!/usr/bin/env python3
"""Reassemble the original MIT guest diagnostics using pinned NASM 2.16.03."""
import argparse, hashlib, json, subprocess, tempfile
from pathlib import Path
p=argparse.ArgumentParser(); p.add_argument('--nasm',required=True); args=p.parse_args()
nasm=str(Path(args.nasm).resolve()); root=Path(__file__).resolve().parent
assert subprocess.check_output([nasm,'-v'],text=True).startswith('NASM version 2.16.03 ')
results=[]
with tempfile.TemporaryDirectory() as tmp:
    for name in ['cdguard','cdeject']:
        target=Path(tmp)/(name+'.com')
        subprocess.run([nasm,'-f','bin','-o',str(target),str(root/(name+'.asm'))],check=True)
        actual=target.read_bytes(); assert actual==(root/(name+'.com')).read_bytes(),name
        results.append({'name':name,'bytes':len(actual),'sha256':hashlib.sha256(actual).hexdigest()})
print(json.dumps({'passed':True,'nasm':'2.16.03','results':results},indent=2))
