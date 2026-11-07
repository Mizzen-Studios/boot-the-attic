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

def outputs():
    build_inputs = [p for folder in ['atari2600','atari800','atari800-mature','c64','c64-vice','dos-cdrom']
                    for p in sorted((UI/'native'/folder).rglob('*'))
                    if p.is_file() and not p.name.startswith('.') and p.suffix != '.pyc' and not {'node_modules','build','.build-cache','__pycache__'} & set(p.parts)]
    records = []
    for path in sorted((SRC / 'vendor').rglob('*')):
        if not path.is_file() or '__pycache__' in path.parts or path.suffix == '.pyc':
            continue
        raw = path.read_bytes()
        records.append({'path': path.relative_to(SRC).as_posix(),
                        'bytes': len(raw), 'sha256': sha256(raw).hexdigest()})
    data = json.loads((DEST / 'third-party.json').read_text())
    chunks = ['<!doctype html><html lang="en"><head><meta charset="utf-8">',
              '<meta name="viewport" content="width=device-width,initial-scale=1">',
              '<title>SECOND LIFE · Licences &amp; source</title>',
              '<link rel="stylesheet" href="/licences/licences.css"></head><body><main>',
              '<p><a href="/room.html">Open the workroom</a> · Keep your existing room tab open to preserve unsaved work.</p>',
              '<h1>Licences &amp; source</h1>',
              '<p class="status">Private preparation. Public release is still gated. This bundle is not MIT-only or permissive-only.</p>',
              '<p>Original project contributions use the scoped MIT licence below. Third-party software, firmware and source archives keep their own terms. Source links and notices must accompany delivered browser binaries.</p>',
              '<nav aria-label="Project licensing documents"><ul>']
    docs = [('LICENSE.txt','Original project MIT licence'), ('LICENSING.md','Scope and exclusions'),
            ('ASSET-PROVENANCE.md','Assets and examples'), ('RELEASE-COMPLIANCE.md','Open release gates'),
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
                    if not (SRC/'vendor'/name).is_file():
                        raise ValueError(f'Broken component link: {name}')
                    chunks.append(f'<li><a href="/vendor/{quote(name)}">{escape(name)}</a></li>')
                chunks.append('</ul>')
        chunks.append(f'<p>{escape(component["limits"])}</p></section>')
    chunks.extend(['<section id="build-inputs"><h2>Original integration build inputs</h2>',
                   '<p>Byte-identical copies of the repository native/c64, native/c64-vice, native/atari2600, native/atari800, native/atari800-mature and native/dos-cdrom inputs. Restore these native paths alongside the src/vendor source files to rebuild; required SDK/build tools are separately obtained and pinned in the scripts or package metadata. These files do not supply missing third-party runtime correspondence.</p><ul>'])
    for path in build_inputs:
        relative=path.relative_to(UI).as_posix()
        chunks.append(f'<li><a href="/licences/build-inputs/{quote(relative)}">{escape(relative)}</a></li>')
    chunks.extend(['</ul></section><section id="all-files"><h2>Every vendored file</h2>',
                   '<p>Directory listing is disabled by the server. These direct links expose each retained source file, complete source archive, notice, binary and provenance record. Archives have additional per-file terms. Hashes are in the JSON inventory above.</p><ul>'])
    for item in records:
        chunks.append(f'<li><a href="/{quote(item["path"])}">{escape(item["path"])}</a> ({item["bytes"]:,} bytes)</li>')
    chunks.append('</ul></section><p>Opening this page does not launch an emulator, contact an account service, or load third-party scripts.</p></main></body></html>\n')
    generated = {SRC/'licences.html': '\n'.join(chunks).encode(),
                 DEST/'vendor-files.json': (json.dumps({'files': records},indent=2)+'\n').encode()}
    for path in build_inputs:
        generated[DEST/'build-inputs'/path.relative_to(UI)] = path.read_bytes()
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
