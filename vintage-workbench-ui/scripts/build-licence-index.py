#!/usr/bin/env python3
"""Generate static, same-origin notices/source links. No network or JS required."""
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import sys
from urllib.parse import quote

UI = Path(__file__).resolve().parents[1]
ROOT = UI.parent
SRC = UI / 'src'
DEST = SRC / 'licences'

BUILD_INPUT_DIRS = ('atari2600', 'atari800', 'atari800-mature', 'c64',
                    'c64-vice', 'dos-cdrom', 'dos-debug', 'gameboy')
IGNORED_INPUT_DIRS = {'node_modules', 'build', 'debug-build', '__pycache__'}

NES_SW_02_SERVED = ('nes-switch-shape.mjs', 'licences/NES-SW-02-COPYING.txt')
NES_SW_02_MIRRORED = ('docs/NES-SW-02-ASSET.md',
                      'tools/nes-sw-02/make_body.py',
                      'tools/nes-sw-02/trace_copper.py',
                      'tools/nes-sw-02/pack_nes_switch.py')


def nes_sw_02_files():
    """Verify the fixed NES-SW-02 source/notice files; return (served, mirrored) paths."""
    served, mirrored = [], []
    for name in NES_SW_02_SERVED:
        path = SRC / name
        if not path.is_file():
            raise ValueError(f'Missing NES-SW-02 served file: {name}')
        served.append((name, path))
    for name in NES_SW_02_MIRRORED:
        path = UI / name
        if not path.is_file():
            raise ValueError(f'Missing NES-SW-02 build input: {name}')
        mirrored.append((name, path))
    return served, mirrored


def sorted_paths(paths, base):
    """Sort by raw, case-sensitive path parts (the POSIX Path order), on any OS."""
    return sorted(paths, key=lambda path: path.relative_to(base).parts)


def original_build_inputs():
    for folder in BUILD_INPUT_DIRS:
        root = UI / 'native' / folder
        for path in sorted_paths(root.rglob('*'), root):
            parts = path.relative_to(root).parts
            if (path.is_file() and path.suffix != '.pyc'
                    and not any(part.startswith('.') or part in IGNORED_INPUT_DIRS for part in parts)):
                yield path


def inventory_record(path):
    raw = path.read_bytes()
    return {'path': path.relative_to(SRC).as_posix(),
            'bytes': len(raw), 'sha256': sha256(raw).hexdigest()}


def vendor_records():
    vendor = SRC / 'vendor'
    return [inventory_record(path) for path in sorted_paths(vendor.rglob('*'), vendor)
            if path.is_file() and '__pycache__' not in path.parts and path.suffix != '.pyc']


def outputs():
    build_inputs = list(original_build_inputs())
    records = vendor_records()
    nes_served, nes_mirrored = nes_sw_02_files()
    teardown = [inventory_record(path) for folder in ('teardown-photos', 'teardown-pcb')
                for path in sorted_paths((SRC / folder).rglob('*'), SRC / folder) if path.is_file()]
    records_by_path = {item['path']: item for item in records}
    integration = {}
    data = json.loads((DEST / 'third-party.json').read_text())
    chunks = ['<!doctype html><html lang="en"><head><meta charset="utf-8">',
              '<meta name="viewport" content="width=device-width,initial-scale=1">',
              '<title>Boot the Attic · Licences &amp; source</title>',
              '<link rel="stylesheet" href="/licences/licences.css"></head><body><main>',
              '<p><a href="/room.html">Open the workroom</a> · Keep your existing room tab open to preserve unsaved work.</p>',
              '<h1>Licences &amp; source</h1>',
              '<p class="status">Private preparation. Public release is still gated. This bundle is not MIT-only or permissive-only.</p>',
              '<p>Original project contributions use the scoped MIT licence below. Third-party software, firmware and source archives keep their own terms. Source links and notices must accompany delivered browser binaries.</p>',
              '<nav aria-label="Project licensing documents"><ul>']
    docs = [('LICENSE.txt','Original project MIT licence'), ('LICENSING.md','Scope and exclusions'),
            ('ASSET-PROVENANCE.md','Assets, examples and teardown credits'),
            ('teardown-files.json','Teardown image and board file hashes (JSON)'), ('RELEASE-COMPLIANCE.md','Open release gates'),
            ('RELEASE-READINESS.md','Release-readiness checklist'),
            ('third-party.json','Component index (JSON)'), ('vendor-files.json','Full file hashes (JSON)')]
    for name, label in docs:
        chunks.append(f'<li><a href="/licences/{name}">{escape(label)}</a></li>')
    chunks.extend(['</ul></nav><h2>Components</h2><p><a href="#all-files">All vendored files and source entries</a></p>'])
    for component in data['components']:
        chunks.append(f'<section id="{escape(component["id"])}"><h3>{escape(component["name"])}</h3>')
        chunks.append(f'<p>{escape(component["scope"])}. Terms: {escape(component["terms"])}.</p>')
        for field, title in [('notices','Notices'),('sources','Source / build inputs'),('provenance','Provenance and limits')]:
            if component[field]:
                chunks.append(f'<h4>{title}</h4><ul>')
                for name in component[field]:
                    if 'vendor/' + name not in records_by_path:
                        raise ValueError(f'Broken component link: {name}')
                    chunks.append(f'<li><a href="/vendor/{quote(name)}">{escape(name)}</a></li>')
                chunks.append('</ul>')
        if component.get('integration'):
            chunks.append('<h4>Workbench integration source</h4><ul>')
            for name in component['integration']:
                path = SRC / name
                if not path.resolve().is_relative_to(SRC.resolve()) or not path.is_file():
                    raise ValueError(f'Broken integration source link: {name}')
                integration[name] = inventory_record(path)
                chunks.append(f'<li><a href="/{quote(name)}">{escape(name)}</a></li>')
            chunks.append('</ul>')
        chunks.append(f'<p>{escape(component["limits"])}</p></section>')
    chunks.append('<section id="nes-sw-02"><h2>NES-SW-02 source and notice</h2>'
                  '<p>The served NES-SW-02 switch-board geometry is derived from scans in deiol\'s NES-PCB repository, which is distributed separately under GPL-3.0. '
                  'The notice below is that separate GPL text. This section links the files present in this tree. It does not state that licensing or source correspondence has been cleared or is complete.</p>'
                  '<h3>Served geometry and notice</h3><ul>')
    for name, _path in nes_served:
        chunks.append(f'<li><a href="/{quote(name)}">/{escape(name)}</a></li>')
    chunks.append('</ul><h3>Regeneration document and scripts</h3>'
                  '<p>Byte-identical copies of the regeneration document and its three generator scripts. '
                  'The document refers to an upstream repository link; that link and the upstream scan images are not mirrored or downloaded here. '
                  'Optional photo files mentioned for explanation are not mirrored.</p><ul>')
    for name, _path in nes_mirrored:
        chunks.append(f'<li><a href="/licences/build-inputs/{quote(name)}">{escape(name)}</a></li>')
    chunks.append('</ul></section>')
    chunks.extend(['<section id="build-inputs"><h2>Original integration build inputs</h2>',
                   '<p>Byte-identical copies of the original integration build inputs, including the C64, Game Boy, Atari 800 and DOS debugger recipes. Restore these native paths alongside the src/vendor source files to rebuild; required SDK/build tools are separately obtained and pinned in the scripts or package metadata. These files do not supply missing third-party runtime correspondence.</p><ul>'])
    for path in build_inputs:
        relative=path.relative_to(UI).as_posix()
        chunks.append(f'<li><a href="/licences/build-inputs/{quote(relative)}">{escape(relative)}</a></li>')
    chunks.extend(['</ul></section><section id="all-files"><h2>Every vendored file</h2>',
                   '<p>Directory listing is disabled by the server. These direct links expose each retained source file, complete source archive, notice, binary and provenance record. Archives have additional per-file terms. Hashes are in the JSON inventory above.</p><ul>'])
    for item in records:
        chunks.append(f'<li><a href="/{quote(item["path"])}">{escape(item["path"])}</a> ({item["bytes"]:,} bytes)</li>')
    chunks.append('</ul></section><p>Opening this page does not launch an emulator, contact an account service, or load third-party scripts.</p></main></body></html>\n')
    generated = {SRC/'licences.html': '\n'.join(chunks).encode(),
                 DEST/'teardown-files.json': (json.dumps({'files': teardown}, indent=2)+'\n').encode(),
                 DEST/'vendor-files.json': (json.dumps({'files': records, 'integration': [integration[key] for key in sorted(integration)]},indent=2)+'\n').encode()}
    for path in build_inputs:
        generated[DEST/'build-inputs'/path.relative_to(UI)] = path.read_bytes()
    for name, path in nes_mirrored:
        generated[DEST/'build-inputs'/name] = path.read_bytes()
    for source, target in [('LICENSE','LICENSE.txt'),('LICENSING.md','LICENSING.md'),
                           ('ASSET-PROVENANCE.md','ASSET-PROVENANCE.md'),('RELEASE-COMPLIANCE.md','RELEASE-COMPLIANCE.md'),
                           ('RELEASE-READINESS.md','RELEASE-READINESS.md')]:
        generated[DEST/target] = (ROOT/source).read_bytes()
    return generated

if __name__ == '__main__':
    check = sys.argv[1:] == ['--check']
    if sys.argv[1:] not in ([], ['--check']):
        raise SystemExit('Use no arguments to generate, or --check to verify.')
    for path, data in outputs().items():
        if check:
            if not path.is_file() or path.read_bytes() != data:
                raise SystemExit(f'Stale licence index: {path.relative_to(ROOT)}')
        else:
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(data)
    print('Static licence index ' + ('verified.' if check else 'generated.'))
