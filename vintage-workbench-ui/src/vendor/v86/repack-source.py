#!/usr/bin/env python3
"""Preserve every upstream entry except six unexecuted prebuilt BIOS files.

Use: python3 repack-source.py ORIGINAL.tar.gz OUTPUT.tar.gz REPORT.json
The original remains in the private baseline, not alongside the served snapshot.
"""
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile

COMMIT = '315b2b0b758703ef0e6cc7b4088d6068f83f3c20'
ORIGINAL_SHA256 = '9b4ad1e6ec8a8392a6a23fdba7355159aa8d9e868860914a8ad5bd20371b032e'
PREFIX = f'v86-{COMMIT}/'
OMIT = {PREFIX + 'bios/' + name for name in (
    'bochs-bios.bin', 'bochs-vgabios.bin', 'seabios-debug.bin',
    'seabios.bin', 'vgabios-debug.bin', 'vgabios.bin')}

def sha(data):
    return hashlib.sha256(data).hexdigest()

def repack(original, output, report):
    raw = Path(original).read_bytes()
    if sha(raw) != ORIGINAL_SHA256:
        raise ValueError('Refusing unrecognized original source archive')
    if Path(original).resolve() == Path(output).resolve():
        raise ValueError('Use a separate output; preserve the original input')
    retained, removed = {}, {}
    uncompressed = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz') as source, \
            tarfile.open(fileobj=uncompressed, mode='w', format=tarfile.PAX_FORMAT) as target:
        for member in source:
            if not member.name.startswith(PREFIX.rstrip('/')):
                raise ValueError(f'Unexpected upstream path: {member.name}')
            data = source.extractfile(member).read() if member.isfile() else None
            record = {'type': member.type.decode('ascii'), 'bytes': member.size,
                      'mode': member.mode, 'linkname': member.linkname}
            if data is not None:
                record['sha256'] = sha(data)
            if member.name in OMIT:
                removed[member.name] = record
            else:
                retained[member.name] = record
                target.addfile(member, io.BytesIO(data) if data is not None else None)
    if set(removed) != OMIT:
        raise ValueError('Did not find exactly the six approved omissions')
    compressed = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=compressed, mtime=0) as archive:
        archive.write(uncompressed.getvalue())
    Path(output).write_bytes(compressed.getvalue())
    result = {
        'upstreamCommit': COMMIT,
        'upstreamUrl': f'https://codeload.github.com/copy/v86/tar.gz/{COMMIT}',
        'originalArchiveSha256': ORIGINAL_SHA256,
        'outputArchiveSha256': sha(compressed.getvalue()),
        'transformation': 'Omit only six prebuilt bios/*.bin files; retain all other entry contents, modes and links unchanged.',
        'removed': removed, 'retained': retained,
    }
    Path(report).write_text(json.dumps(result, indent=2, sort_keys=True) + '\n')
    return result

if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    result = repack(*sys.argv[1:])
    print(f'Retained {len(result["retained"])} entries; omitted {len(result["removed"])} prebuilt firmware files.')
