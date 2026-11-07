#!/usr/bin/env python3
"""Verify retained DJGPP source/notices; --online rechecks official packages."""
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import urllib.request
import zipfile

vendor = Path(__file__).resolve().parents[3] / 'src/vendor/nasm'
evidence = json.loads((vendor / 'DJGPP-HISTORICAL-PACKAGE-EVIDENCE.json').read_text())
checked = []
for package in evidence['packages']:
    if 'retained_path' in package:
        data = (vendor / package['retained_path']).read_bytes()
    elif '--online' in sys.argv:
        with urllib.request.urlopen(package['url'], timeout=60) as response:
            data = response.read()
    else:
        continue
    assert len(data) == package['bytes']
    assert hashlib.sha256(data).hexdigest() == package['sha256']
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert archive.testzip() is None
        assert len(archive.namelist()) == package['zip_members']
        for member, notice in package['notices'].items():
            content = archive.read(member)
            assert content == (vendor / notice['byte_identical_to']).read_bytes()
            assert hashlib.sha256(content).hexdigest() == notice['sha256']
        if 'libc' in package:
            libc = archive.read(package['libc']['member'])
            assert hashlib.sha256(libc).hexdigest() == package['libc']['sha256']
            strings = [s.decode() for s in re.findall(rb'\$Id: DJGPP libc[^$]+\$', libc)]
            assert strings == package['libc']['build_strings']
            assert strings != evidence['nasm_embedded_build_strings']
    checked.append(package['url'])
strings = [s.decode() for s in re.findall(rb'\$Id: DJGPP libc[^$]+\$', (vendor / 'NASM.EXE').read_bytes())]
assert strings == evidence['nasm_embedded_build_strings']
print(json.dumps({'verified_packages': checked, 'nasm_libc_build_strings': strings,
                  'exact_runtime_correspondence_established': False}, indent=2))
