#!/usr/bin/env python3
"""Retain the full unchanged compiler-rt subtree and LLVM licence from pinned source.

Usage: python3 repack-compiler-rt.py /path/to/llvm-source.tar.gz /output/directory
No download, extraction, installation or production-file replacement occurs.
"""
import gzip
import hashlib
import json
from pathlib import Path
import sys
import tarfile

commit = '4434dabb69916856b824f68a64b029c67175e532'
prefix = 'llvm-project-' + commit + '/'
source, directory = map(Path, sys.argv[1:])
expected = '8d1c513efc817c7b4bef634156e6666e19462de2044c64e8f2df4fdd375a0600'
if hashlib.file_digest(source.open('rb'), 'sha256').hexdigest() != expected:
    raise SystemExit('Unexpected pinned LLVM source archive hash')
directory.mkdir(parents=True, exist_ok=True)
target = directory / ('compiler-rt-' + commit + '-source.tar.gz')
records = {}
with tarfile.open(source, mode='r|gz') as original, target.open('wb') as raw:
    with gzip.GzipFile(fileobj=raw, mode='wb', filename='', mtime=0) as zipped:
        with tarfile.open(fileobj=zipped, mode='w|', format=tarfile.PAX_FORMAT) as output:
            for member in original:
                if not (member.name.startswith(prefix+'compiler-rt/') or
                        member.name in [prefix+'compiler-rt', prefix+'LICENSE.TXT', prefix+'llvm/LICENSE.TXT']):
                    continue
                content = original.extractfile(member) if member.isfile() else None
                data = content.read() if content else None
                import io
                output.addfile(member, io.BytesIO(data) if data is not None else None)
                records[member.name] = {'type': member.type.decode(), 'bytes': member.size,
                                        'mode': member.mode, 'linkname': member.linkname,
                                        'sha256': hashlib.sha256(data).hexdigest() if data is not None else None}
report = {'upstreamCommit': commit,
          'upstreamArchiveUrl': f'https://codeload.github.com/llvm/llvm-project/tar.gz/{commit}',
          'upstreamArchiveSha256': hashlib.file_digest(source.open('rb'), 'sha256').hexdigest(),
          'scope': 'Full compiler-rt subtree and LLVM licence, no file modifications. Other LLVM projects omitted. Not a full SDK rebuild checkout.',
          'outputArchive': target.name,
          'outputArchiveSha256': hashlib.file_digest(target.open('rb'), 'sha256').hexdigest(),
          'retained': records}
(directory/'compiler-rt-source-packaging.json').write_text(json.dumps(report, indent=2)+'\n')
print(f'Retained {len(records)} unchanged archive entries; {target.stat().st_size} compressed bytes.')
