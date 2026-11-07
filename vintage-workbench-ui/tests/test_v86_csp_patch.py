"""Static/deterministic scheduler adaptation checks, not browser CSP enforcement."""
from pathlib import Path
import hashlib
import shutil
import subprocess
import sys
import tempfile
import unittest

VENDOR=Path(__file__).resolve().parents[1]/'src/vendor/v86'
class V86CspPatchTest(unittest.TestCase):
    def test_deterministic_patch(self):
        self.assertEqual(hashlib.sha256((VENDOR/'libv86.upstream.mjs').read_bytes()).hexdigest(),'f9f3b4cae7dafb882e10e51aae9137ec52d5aed5ffbc9026f9081c73bbaae4c8')
        with tempfile.TemporaryDirectory() as tmp:
            for name in ['libv86.upstream.mjs','apply-csp-patch.py']:
                shutil.copyfile(VENDOR/name,Path(tmp)/name)
            result=subprocess.run([sys.executable,str(Path(tmp)/'apply-csp-patch.py')],capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertEqual((Path(tmp)/'libv86.mjs').read_bytes(),(VENDOR/'libv86.mjs').read_bytes())
        patched=(VENDOR/'libv86.mjs').read_text()
        self.assertEqual(patched.count('new Worker(new URL("./v86-yield-worker.js",import.meta.url))'),1)
        self.assertIn('new Worker(new URL("./v86-yield-worker.js", import.meta.url))',(VENDOR/'scheduler-csp.patch').read_text())
        self.assertIn('Copyright (c) 2012, The v86 contributors',(VENDOR/'v86-yield-worker.js').read_text())
        print('v86 scheduler: exact upstream hash, deterministic narrow patch, source diff and attribution verified.')

if __name__=='__main__':unittest.main()
