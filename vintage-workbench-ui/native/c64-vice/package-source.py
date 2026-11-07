#!/usr/bin/env python3
"""Deterministically sanitize the pinned upstream archive. Never distribute the input."""
import hashlib, io, json, lzma, pathlib, re, sys, tarfile
PIN = '5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8'
INPUT_SHA256 = '45ed7b653473e0a819fdca3679e3797c4606edb8d115afa5fd26265044431225'
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'src/vendor/vice/source'
source = pathlib.Path(sys.argv[1])
assert hashlib.sha256(source.read_bytes()).hexdigest() == INPUT_SHA256, 'Unexpected upstream archive'
files = {}
excluded = []
with tarfile.open(source) as archive:
    for member in archive:
        if not member.isfile():
            assert member.isdir(), 'Unexpected link or special file'
            continue
        name = member.name.split('/', 1)[1]
        assert '..' not in pathlib.PurePosixPath(name).parts
        if name.startswith(('include/embedded/', 'vice/data/')) or name == 'vice/src/c64/musdrv.h':
            excluded.append(name)
            continue
        data = archive.extractfile(member).read()
        if name == 'include/config.h':
            assert data.count(b'#define USE_EMBEDDED 1') == 1
            data = data.replace(b'#define USE_EMBEDDED 1', b'/* USE_EMBEDDED deliberately disabled: local firmware only. */')
            data = (b'/* Second Life modification notice added 2026-11-07.\n'
                    b' * This copy leaves USE_EMBEDDED undefined: local firmware only.\n'
                    b' * This behavior predates this notice; the original edit date is not\n'
                    b' * established by the retained records. No historical date is inferred.\n'
                    b' */\n' + data)
        if name == 'Makefile.common':
            assert data.count(b'ifneq ($(STATIC_LINKING), 1)') == 1
            data = data.replace(b'ifneq ($(STATIC_LINKING), 1)', b'ifneq ($(SL_EXTERNAL_LIBRETRO_COMMON), 1)')
            data = (b'# Second Life modification notice added 2026-11-07.\n'
                    b'# This copy includes libretro-common in static builds unless\n'
                    b'# SL_EXTERNAL_LIBRETRO_COMMON=1. This behavior predates this notice;\n'
                    b'# the original edit date is not established by the retained records.\n'
                    b'# No historical date is inferred.\n' + data)
        if name == 'libretro/libretro-font.i':
            data = b"/* Second Life modification, 2026-11-07, GPL-2.0-or-later.\n * Uncertain upstream font removed; internal text overlays are unavailable.\n * Workbench renders its own UI and the user supplies the machine chargen. */\nconst unsigned char font_array[128*8] = {0};\n"
        if name == 'vice/src/c64/psid.c':
            marker = b'#define MUS_HLT_CMD'
            assert data.count(marker) == 1
            data = data.split(marker)[0] + b"/* Second Life modification, 2026-11-07: remove the embedded Compute!\n * MUS/SIDplayer drivers because their redistribution provenance is unclear. */\nstatic int mus_load_file(const char* filename, int ispsid)\n{\n    (void)filename;\n    (void)ispsid;\n    log_error(vlog, \"MUS/SIDplayer is unavailable in this ROM-free build.\");\n    lib_free(psid);\n    psid = NULL;\n    return -1;\n}\n"
        if name == 'vice/src/c64/cart/easyflash.c':
            data, count = re.subn(rb'static const unsigned char eapiam29f040\[768\] = \{.*?\};', b'/* Second Life modification, 2026-11-07: bundled EAPI binary removed. */', data, flags=re.S)
            assert count == 1
            old = b'memcpy(romh_banks + 0x1800, eapiam29f040, 768);'
            assert data.count(old) == 1
            data = data.replace(old, b'/* Preserve the user-supplied EAPI; no bundled replacement. */')
        files[name] = (data, 0o755 if member.mode & 0o111 else 0o644)
OUT.mkdir(parents=True, exist_ok=True)
name = f'vice-libretro-{PIN}-rom-free.tar.xz'
with (OUT/name).open('wb') as target:
    with lzma.LZMAFile(target, mode='wb', format=lzma.FORMAT_XZ, check=lzma.CHECK_CRC64, preset=9) as compressed:
        with tarfile.open(fileobj=compressed, mode='w', format=tarfile.USTAR_FORMAT) as archive:
            for path, (data, mode) in sorted(files.items()):
                member = tarfile.TarInfo('vice-source/' + path)
                member.size, member.mode, member.mtime = len(data), mode, 0
                archive.addfile(member, io.BytesIO(data))
(OUT/'SHA256SUMS').write_text(hashlib.sha256((OUT/name).read_bytes()).hexdigest()+'  '+name+'\n')
(OUT/'FILES.sha256').write_text(''.join(hashlib.sha256(data).hexdigest()+'  '+path+'\n' for path,(data,_) in sorted(files.items())))
(OUT/'PROVENANCE.json').write_text(json.dumps({'upstream':'https://github.com/libretro/vice-libretro','commit':PIN,'upstreamArchiveSha256':INPUT_SHA256,'distributedArchive':name,'uncompressedArchiveSha256':hashlib.sha256(lzma.decompress((OUT/name).read_bytes())).hexdigest(),'compression':'XZ/LZMA2 preset=9 CRC64','excludedPrefixes':['include/embedded/','vice/data/'],'excludedFiles':['vice/src/c64/musdrv.h'],'excludedFileCount':len(excluded),'sourceFileCount':len(files),'modifications':['include/config.h: leave USE_EMBEDDED undefined','Makefile.common: include libretro-common in static builds unless SL_EXTERNAL_LIBRETRO_COMMON=1','vice/src/c64/psid.c: reject MUS instead of embedding unverified player drivers','libretro/libretro-font.i: blank internal UI font array; original bytes removed','vice/src/c64/cart/easyflash.c: remove bundled EAPI binary and automatic replacement; retain user-supplied bytes'],'changedFileNotices':{'noticeAddedDate':'2026-11-07','files':['include/config.h','Makefile.common'],'originalModificationDates':{'include/config.h':None,'Makefile.common':None},'dateEvidence':'These notices were added on 2026-11-07. The recovered baseline already contains both behavior changes without dates; retained records do not establish their original edit dates. Existing dates in the other three modified files are retained unchanged.','legalClearance':False},'compiler':'Emscripten 4.0.10','archiveFormat':'sorted USTAR; uid/gid/mtime=0; deterministic XZ/LZMA2 preset=9 CRC64'},indent=2)+'\n')
(ROOT/'src/vendor/vice/COPYING').write_bytes(files['COPYING'][0])
print(OUT/name)
