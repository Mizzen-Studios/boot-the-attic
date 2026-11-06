#!/usr/bin/env python3
"""Verify packaged release/source correspondence and Open ROMs font pixels.

Reads only local files. Pillow is needed for upstream PNG decoding. This checks
source and binary provenance, not legal validity or complete ROM compatibility.
"""
import hashlib
import io
import json
import pathlib
import tarfile
from PIL import Image

root = pathlib.Path(__file__).resolve().parents[2]
base = root / 'src/vendor/open-roms'
manifest = json.loads((base / 'provenance.json').read_text())
prefix = 'open-roms-' + manifest['commit'] + '/'
with tarfile.open(base / manifest['sourceArchive'], 'r:gz') as source:
    for name in manifest['binarySizes']:
        upstream = source.extractfile(prefix + 'bin/' + name).read()
        local = (base / name).read_bytes()
        assert upstream == local, name + ' differs from release archive'
        assert len(local) == manifest['binarySizes'][name], name + ' has wrong size'
    for name in ['LICENSE', 'COPYING', 'COPYING.LESSER']:
        assert source.extractfile(prefix + name).read() == (base / name).read_bytes(), name
    font = Image.open(io.BytesIO(source.extractfile(prefix + 'assets/8x8font.png').read())).convert('RGB')
    assert font.size == (8, 4096)
    # Same charrom conversion as tools/pngprepare.c: white pixel -> bit 7-x.
    converted = bytes(sum((1 << (7 - x)) if any(v > 127 for v in font.getpixel((x, y))) else 0
                          for x in range(8)) for y in range(4096))
    assert converted == (base / 'chargen_openroms.rom').read_bytes()
print(json.dumps({'releaseCommit': manifest['commit'], 'releaseBinariesIdentical': True,
                  'licenseNoticesIdentical': True, 'fontSourcePixelConversionIdentical': True,
                  'chargenSha256': hashlib.sha256(converted).hexdigest()}, indent=2))
