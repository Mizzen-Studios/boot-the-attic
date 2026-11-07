#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Retain pinned Emscripten runtime sources and every per-file licence notice."""
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile

source, destination = map(Path, sys.argv[1:])
assert (source / 'emscripten-version.txt').read_text().strip().strip(chr(34)) == '4.0.10', 'Unexpected Emscripten version'
paths = [source / name for name in ['LICENSE', 'AUTHORS', 'system/lib/dlmalloc.c', 'tools/system_libs.py']]
for directory in ['src', 'system/lib/libc', 'system/lib/compiler-rt', 'system/lib/llvm-libc', 'system/lib/libcxx', 'system/lib/libcxxabi', 'system/lib/libunwind', 'system/lib/pthread', 'system/include']:
    paths += [p for p in (source / directory).rglob('*') if p.is_file()
              and '__pycache__' not in p.parts and p.suffix != '.pyc']
records = {}
with destination.open('wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', mtime=0, filename='') as compressed:
    with tarfile.open(fileobj=compressed, mode='w') as archive:
        for path in sorted(paths):
            relative = path.relative_to(source).as_posix()
            data = path.read_bytes()
            info = tarfile.TarInfo('emscripten-4.0.10/' + relative)
            info.size, info.mode, info.mtime = len(data), 0o644, 0
            archive.addfile(info, io.BytesIO(data))
            records[relative] = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
metadata = {'emscriptenRevision': 'b7dc6e5747465580df5984e723b9d1f10d8e804b',
            'source': 'https://github.com/emscripten-core/emscripten/tree/b7dc6e5747465580df5984e723b9d1f10d8e804b',
            'scope': 'JS runtime, libc, compiler-rt, libc++, libc++abi, libunwind and supporting library source directories, with all per-file notices; not the entire SDK or a claim all included objects are linked',
            'archiveSha256': hashlib.sha256(destination.read_bytes()).hexdigest(),
            'files': records}
destination.with_suffix('.json').write_text(json.dumps(metadata, indent=2) + '\n')
print(len(records), 'runtime source entries packaged with exact file hashes')
