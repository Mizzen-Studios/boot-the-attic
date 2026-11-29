"""Licence/source package integrity and HTTP checks, not legal/browser clearance."""
import hashlib
from html.parser import HTMLParser
import importlib.util
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import threading
import unittest
import urllib.request
import zipfile

UI = Path(__file__).resolve().parents[1]
ROOT = UI.parent
SRC = UI/'src'
VENDOR = SRC/'vendor'

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

class Links(HTMLParser):
    def __init__(self):
        super().__init__(); self.urls=[]; self.scripts=[]; self.anchors=[]
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        for key in ['href','src']:
            if key in attrs:self.urls.append(attrs[key])
        if tag=='script':self.scripts.append(attrs)
        if tag=='a':self.anchors.append(attrs)

class SectionLinks(Links):
    """Collect only the named section, including nested sections."""
    def __init__(self, section_id):
        super().__init__(); self.section_id=section_id; self.depth=0; self.matches=0
    def handle_starttag(self, tag, attrs):
        if tag=='section':
            if self.depth:
                self.depth+=1
            elif dict(attrs).get('id')==self.section_id:
                self.depth=1; self.matches+=1
        if self.depth:
            super().handle_starttag(tag, attrs)
    def handle_endtag(self, tag):
        if tag=='section' and self.depth:
            self.depth-=1

class LicencePackageTest(unittest.TestCase):
    def test_generated_documents_are_current(self):
        subprocess.run([sys.executable,str(UI/'scripts/build-licence-index.py'),'--check'],check=True)

    def test_path_sort_is_raw_case_sensitive_by_part(self):
        spec=importlib.util.spec_from_file_location('licence_sort', UI/'scripts/build-licence-index.py')
        index=importlib.util.module_from_spec(spec);spec.loader.exec_module(index)
        base=Path('base')
        names=['b.txt','a/z','a-b','B.txt','a.b','A/y','a/Z']
        result=[p.relative_to(base).as_posix() for p in index.sorted_paths([base/n for n in names],base)]
        # Sorting compares POSIX path parts, not the joined string. The first part
        # 'a' is a prefix of 'a-b' and 'a.b', so it sorts before them regardless
        # of what separator character follows. Uppercase sorts before lowercase.
        self.assertEqual(result,['A/y','B.txt','a/Z','a/z','a-b','a.b','b.txt'])

    def test_root_scope_and_component_coverage(self):
        self.assertIn('MIT License',(ROOT/'LICENSE').read_text())
        scope=(ROOT/'LICENSING.md').read_text()
        for phrase in ['not MIT-only or permissive-only','src/vendor is not relicensed MIT','history','provisional']:
            self.assertIn(phrase,scope)
        data=json.loads((SRC/'licences/third-party.json').read_text())
        self.assertEqual({x['id'] for x in data['components']},
                         {'three','rgbds','binjgb','v86','seabios','freedos','nasm','cc65','jsnes','chips','open-roms','6502ts','minzx','atari800','vice-c64','gcdrom','shsucdx'})
        for component in data['components']:
            self.assertTrue(component['notices']);self.assertTrue(component['limits'])
            for name in component['notices']+component['sources']+component['provenance']:
                self.assertTrue((VENDOR/name).is_file(),name)

    def test_every_vendored_file_is_linked_and_hashed(self):
        data=json.loads((SRC/'licences/vendor-files.json').read_text())['files']
        actual={p.relative_to(SRC).as_posix() for p in VENDOR.rglob('*') if p.is_file()
                and '__pycache__' not in p.parts and p.suffix!='.pyc'}
        self.assertEqual(actual,{r['path'] for r in data})
        for record in data:
            raw=(SRC/record['path']).read_bytes()
            self.assertEqual(record['bytes'],len(raw),record['path'])
            self.assertEqual(record['sha256'],digest(raw),record['path'])

    def test_original_build_inputs_are_byte_identical(self):
        spec=importlib.util.spec_from_file_location('licence_index', UI/'scripts/build-licence-index.py')
        index=importlib.util.module_from_spec(spec);spec.loader.exec_module(index)
        files=list(index.original_build_inputs())
        actual={p.relative_to(UI).as_posix() for p in files}
        self.assertTrue({
            'native/c64/build-debug.sh',
            'native/gameboy/build-gameboy-debug.sh',
            'native/gameboy/patch-binjgb.py',
            'native/atari800-mature/build-debug.sh',
            'native/atari800-mature/debug-bridge.c',
            'native/atari800-mature/patch-cpu.py',
            'native/dos-debug/build-debug.sh',
            'native/dos-debug/attic_debug.rs',
            'native/dos-debug/rust-toolchain.sha256',
            'native/dos-debug/COPYRIGHT',
            'native/dos-debug/LICENSE-APACHE',
            'native/dos-debug/LICENSE-MIT',
        } <= actual)
        self.assertGreaterEqual(len(files),17)
        for path in files:
            self.assertEqual(path.read_bytes(),(SRC/'licences/build-inputs'/path.relative_to(UI)).read_bytes(),str(path))

    def test_optional_debugger_inventory_and_provenance(self):
        data=json.loads((SRC/'licences/vendor-files.json').read_text())
        components={c['id']: c for c in json.loads((SRC/'licences/third-party.json').read_text())['components']}
        page=Links();page.feed((SRC/'licences.html').read_text())
        for component,note,binaries in [
            ('chips','chips/C64-DEBUG-BUILD.md',['chips/c64-debug.wasm']),
            ('binjgb','binjgb/DEBUG-BUILD.md',['binjgb/binjgb-debug.wasm']),
            ('atari800','atari800/DEBUG-BUILD.md',['atari800/atari800-debug.mjs','atari800/atari800-debug.wasm']),
            ('v86','v86/DEBUG-BUILD.md',['v86/attic-dos-debug.wasm.gz']),
        ]:
            self.assertIn(note,components[component]['provenance'])
            for relative in [note,*binaries]:
                url='vendor/'+relative
                self.assertIn('/'+url,page.urls)
                record=next(item for item in data['files'] if item['path']==url)
                self.assertEqual(record['sha256'],digest((SRC/url).read_bytes()))
        path='emulators/browser-atari800-debug-worker.js'
        self.assertIn(path,components['atari800']['integration'])
        self.assertIn('/'+path,page.urls)
        raw=(SRC/path).read_bytes()
        self.assertIn({'path':path,'bytes':len(raw),'sha256':digest(raw)},data['integration'])

    def test_cdrom_source_and_licence_boundaries(self):
        components = {c['id']: c for c in json.loads((SRC/'licences/third-party.json').read_text())['components']}
        self.assertIn('GPL-2.0-or-later', components['gcdrom']['terms'])
        self.assertIn('Zlib', components['shsucdx']['terms'])
        self.assertIn('ALTERED SOURCE', (VENDOR/'dos-cdrom/sources/gcdrom-v86/XCDROM.ASM').read_text())
        self.assertNotEqual((VENDOR/'dos-cdrom/GCDSTOCK.SYS').read_bytes(), (VENDOR/'dos-cdrom/GCDROM.SYS').read_bytes())
        subprocess.run([sys.executable, str(UI/'native/dos-cdrom/test_manifest.py')], check=True)
        self.assertTrue((SRC/'licences/build-inputs/native/dos-cdrom/build.py').is_file())
        self.assertTrue((SRC/'licences/build-inputs/native/dos-cdrom/patched-guest-success.txt').is_file())

    def test_source_repack_retains_every_recorded_entry(self):
        report=json.loads((VENDOR/'v86/source-packaging.json').read_text())
        raw=(VENDOR/'v86/v86-source.tar.gz').read_bytes()
        self.assertEqual(digest(raw),report['outputArchiveSha256'])
        self.assertEqual(len(report['removed']),6)
        self.assertEqual(len(report['retained']),635)
        expected={'bochs-bios.bin','bochs-vgabios.bin','seabios-debug.bin','seabios.bin','vgabios-debug.bin','vgabios.bin'}
        self.assertEqual({Path(p).name for p in report['removed']},expected)
        with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as archive:
            self.assertEqual(set(archive.getnames()),set(report['retained']))
            self.assertFalse(set(archive.getnames()) & set(report['removed']))
            for member in archive:
                entry=report['retained'][member.name]
                self.assertEqual((member.mode,member.size,member.type.decode('ascii'),member.linkname),
                                 (entry['mode'],entry['bytes'],entry['type'],entry['linkname']))
                if member.isfile():self.assertEqual(digest(archive.extractfile(member).read()),entry['sha256'],member.name)
            prefix='v86-'+report['upstreamCommit']+'/'
            for required in ['Makefile','Cargo.toml','LICENSE','LICENSE.MIT','bios/COPYING.LESSER',
                             'bios/fetch-and-build-seabios.sh','bios/seabios.config','bios/seabios-debug.config']:
                self.assertIn(prefix+required,archive.getnames())

    def test_freedos_source_and_shell_package_identity(self):
        with zipfile.ZipFile(VENDOR/'freedos/sources/command.zip') as package:
            shell=package.read('BIN/COMMAND.COM')
            self.assertEqual(shell,(VENDOR/'freedos/COMMAND.COM').read_bytes())
            self.assertEqual(shell,(VENDOR/'freedos/binaries/COMMAND.COM').read_bytes())
            self.assertIn(b'WATCOMC',package.read('DOC/COMMAND/VERSION.TXT'))
            self.assertIn(b'Open Watcom C/C++16 Run-Time system',shell)
            nested=package.read('SOURCE/FREECOM/SOURCES.ZIP')
            with zipfile.ZipFile(io.BytesIO(nested)) as source:
                names={n.lower() for n in source.namelist()}
                for required in ['freecom/build.sh','freecom/shell/makefile.mak','freecom/mkfiles/watcom.mak']:
                    self.assertIn(required,names)
                self.assertTrue(any('suppl/' in n for n in names))
        with zipfile.ZipFile(VENDOR/'freedos/sources/ke2046s.zip') as source:
            self.assertIn('source/ke2046/kernel/makefile',{n.lower() for n in source.namelist()})

    def test_notice_evidence_is_retained_without_false_clearance(self):
        legacy=UI/'tests/fixtures/private-legacy-nasm'
        dj=(legacy/'DJGPP-RUNTIME-NOTICE.md').read_text()
        self.assertIn('not verified corresponding source',dj)
        self.assertIn('exact package used to build NASM is not identified',dj)
        evidence=json.loads((legacy/'DJGPP-HISTORICAL-PACKAGE-EVIDENCE.json').read_text())
        package=evidence['packages'][0]
        raw=(legacy/package['retained_path']).read_bytes()
        self.assertEqual(digest(raw),package['sha256'])
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            self.assertEqual(len(archive.infolist()),package['zip_members'])
            for member,notice in package['notices'].items():
                self.assertEqual(archive.read(member),(legacy/notice['byte_identical_to']).read_bytes())
        for package in evidence['packages'][1:]:
            self.assertNotEqual(package['libc']['build_strings'],evidence['nasm_embedded_build_strings'])
        binary=(legacy/'NASM.EXE').read_bytes()
        self.assertIn(b'go32stub, v 2.05T',binary)
        self.assertIn(b'DJGPP libc built Oct 18 2015',binary)
        cc=(VENDOR/'cc65/WASI-PROVENANCE-REVIEW.md').read_text()
        for pin in ['2fc32bc81b9f07f8d9525edea59bfbaf760c06d6','161b3195fc2558d2b1ba3eb9ffae3b2b47407623']:
            self.assertIn(pin,cc)
        self.assertIn('not a unique libc identifier',cc)

    def test_nasm_served_tree_is_wasi_only(self):
        wasm_sha='606b339d5230143017350f7f79d095020c228d235b5c1cf5b1b616a8119b25f1'
        wasm=(VENDOR/'nasm/nasm-wasi.wasm').read_bytes()
        self.assertEqual((len(wasm),digest(wasm)),(1456366,wasm_sha))
        manifest=json.loads((VENDOR/'nasm/manifest.json').read_text())
        self.assertEqual(manifest['files']['nasm-wasi.wasm'],{'bytes':1456366,'sha256':wasm_sha})
        for name in ['NASM.EXE','CWSDPMI.EXE','djgpp-2.05-library-source.zip']:
            self.assertFalse((VENDOR/'nasm'/name).exists(),name)
            self.assertNotIn(name,manifest['files'])
        readme=(VENDOR/'nasm/README.md').read_text(encoding='utf-8')
        self.assertIn(wasm_sha,readme);self.assertIn('private-legacy-nasm',readme)
        self.assertIn('private-legacy-nasm',(VENDOR/'nasm/WASI-BUILD-PROVENANCE.md').read_text(encoding='utf-8'))
        component=next(c for c in json.loads((SRC/'licences/third-party.json').read_text())['components'] if c['id']=='nasm')
        self.assertIn(wasm_sha,component['limits'])
        linked=component['notices']+component['sources']+component['provenance']
        self.assertTrue([n for n in linked if n.startswith('nasm/')])
        for name in linked:
            self.assertNotRegex(name,r'(?i)djgpp|cwsdpmi|NASM\.EXE')
        self.assertIn('nasm/rebuild-wasi.sh',component['sources'])
        self.assertIn('nasm/WASI-BUILD-PROVENANCE.md',component['provenance'])
        self.assertFalse([p for p in VENDOR.rglob('*') if p.is_file() and re.search(r'(?i)djgpp|cwsdpmi',p.name) and 'nasm' in p.parts])

    def test_discoverable_new_tab_link_and_no_active_index_code(self):
        page=Links();page.feed((SRC/'licences.html').read_text(encoding='utf-8'))
        self.assertFalse(page.scripts)
        for name in ['index.html','room.html']:
            links=Links();links.feed((SRC/name).read_text(encoding='utf-8'))
            candidates=[a for a in links.anchors if a.get('href')=='/licences.html']
            # Room rail, build limitations, workspace help and the game library.
            self.assertEqual(len(candidates),4 if name=='room.html' else 1,name)
            for candidate in candidates:
                self.assertEqual(candidate.get('target'),'_blank')
                self.assertIn('noopener',candidate.get('rel',''))
        css=(SRC/'room-immersive.css').read_text(encoding='utf-8')
        self.assertIn('.immersive-room .view-tools #licencesLink{display:inline-flex;',css)
        self.assertIn('body[data-screen] .view-tools #licencesLink{display:none}',css)
        room=(SRC/'room.html').read_text(encoding='utf-8')
        self.assertIn('Licences &amp; source',room.split('<summary>Build details & limitations</summary>')[1])
        library=SectionLinks('gameLibraryPanel')
        library.feed(room)
        self.assertEqual(library.matches,1,'One embedded Library section must exist.')
        library_links=[a for a in library.anchors if a.get('href')=='/licences.html']
        self.assertEqual(len(library_links),1,'Library retains a discoverable toolchain licence/source link.')
        self.assertEqual(library_links[0].get('target'),'_blank')
        self.assertIn('noopener',library_links[0].get('rel',''))

    def test_library_link_scope_includes_nested_sections_not_neighboring_panels(self):
        library=SectionLinks('gameLibraryPanel')
        library.feed('<a href="/outside-before"></a><section id="gameLibraryPanel">'
                     '<section><a href="/nested"></a></section><a href="/inside-after"></a>'
                     '</section><section><a href="/outside-after"></a></section>')
        self.assertEqual(library.matches,1)
        self.assertEqual(library.urls,['/nested','/inside-after'])

    def test_every_index_link_is_served_with_expected_bytes(self):
        spec=importlib.util.spec_from_file_location('static_licences',UI/'serve.py')
        serve=importlib.util.module_from_spec(spec);spec.loader.exec_module(serve)
        page=Links();page.feed((SRC/'licences.html').read_text())
        with serve.StaticServer(('127.0.0.1',0)) as server:
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            count=0
            try:
                for url in sorted(set(page.urls)):
                    if url.startswith('#'):continue
                    self.assertTrue(url.startswith('/'),url)
                    with urllib.request.urlopen(f'http://127.0.0.1:{server.server_port}'+url,timeout=10) as response:
                        self.assertEqual(response.status,200,url)
                        self.assertEqual(response.read(),(SRC/urllib.parse.unquote(url.lstrip('/'))).read_bytes(),url)
                        self.assertIn("default-src 'none'",response.headers['Content-Security-Policy'])
                        count+=1
            finally:
                server.shutdown();thread.join()
        print(f'{count} unique same-origin licence/source/document links fetched and byte-verified.')

CC65_SOURCE = VENDOR/'cc65/cc65-d8a486acdef93ea1ba432a6a35b96cf1b797bda5-source.tar.gz'
CC65_SOURCE_BYTES = 376680
CC65_SOURCE_SHA256 = '7e1d7f178ac9494b9a827cf3116fe72f66d41687d47ebc706bd6002668e0b1f9'
ATARI800_SOURCE = VENDOR/'atari800/atari800-7.2.1-src.tgz'
ACID800_SHA256 = '331541731e2e1070a59fa886cc21dfda09628f6217834d6f294be7ca06877484'

def read_members(archive_path, names):
    """Read exact full member names into memory.

    Each name must match exactly one member, and it must be a regular file.
    """
    found = {key: [] for key in names}
    with tarfile.open(archive_path, 'r:*') as archive:
        for member in archive:
            if member.name in found:
                found[member.name].append(member)
        for key, members in found.items():
            if len(members) != 1:
                raise AssertionError(f'{archive_path.name}: {key} matched {len(members)} members')
            if not members[0].isreg():
                raise AssertionError(f'{archive_path.name}: {key} is not a regular file')
        return {key: archive.extractfile(m[0]).read() for key, m in found.items()}

def hex_initializer(source):
    """Bytes of the one 0x.. brace initializer in a known Altirra ROM source."""
    source = re.sub(r'/\*.*?\*/|//[^\n]*', '', source, flags=re.S)
    if source.count('{') != 1:
        raise AssertionError('expected exactly one brace initializer')
    tokens = [t.strip() for t in source[source.index('{')+1:source.index('}')].split(',') if t.strip()]
    if not all(re.fullmatch(r'0[xX][0-9a-fA-F]{1,2}', t) for t in tokens):
        raise AssertionError('initializer is not plain hex bytes')
    return bytes(int(t, 16) for t in tokens)

class ReleaseSourceArchiveTest(unittest.TestCase):
    """Offline byte and notice checks of two delivered source archives.

    Scope: this only compares archive members. It does not verify any WASM,
    grant any rights, or settle the package's licence terms.
    """
    def test_cc65_source_is_compiler_only_and_complete(self):
        raw = CC65_SOURCE.read_bytes()
        self.assertEqual((len(raw), digest(raw)), (CC65_SOURCE_BYTES, CC65_SOURCE_SHA256))
        prefix = 'cc65-d8a486acdef93ea1ba432a6a35b96cf1b797bda5/'
        with tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz') as archive:
            members = archive.getmembers()
            self.assertEqual(len(members), 250)
            names = [m.name for m in members]
            self.assertEqual(len(set(names)), 250)
            for m in members:
                self.assertTrue(m.isreg() or m.isdir(), m.name)
                self.assertTrue(m.name == prefix.rstrip('/') or m.name.startswith(prefix), m.name)
                self.assertNotIn('..', m.name.split('/'), m.name)
            files = {m.name[len(prefix):]: m for m in members if m.isreg()}
            # Held unrelated font/ROM material is absent, not just empty.
            self.assertNotIn('samples/kim1/font.rom', files)
            self.assertFalse([n for n in files if n.lower().endswith(('.rom', '.font'))])
            self.assertFalse([n for n in files if n.startswith('samples/')])
            # Compiled-source roots, build files and the licence are retained.
            for root in ['src/ca65/', 'src/ld65/', 'src/common/']:
                self.assertTrue([n for n in files if n.startswith(root) and n.endswith('.c')], root)
                self.assertTrue([n for n in files if n.startswith(root) and n.endswith('.h')], root)
            self.assertIn('src/Makefile', files)
            # The archive has one top-level src/Makefile and no per-target Makefiles;
            # it must declare both target stems.
            makefile = archive.extractfile(files['src/Makefile']).read().decode('utf-8', 'replace')
            declared = '\n'.join(l for l in makefile.splitlines() if not l.lstrip().startswith('#'))
            for stem in ('ca65', 'ld65'):
                self.assertRegex(declared, r'(?<![\w./-])' + stem + r'(?![\w./-])', stem)
            self.assertEqual([n for n in files if n.rsplit('/', 1)[-1] == 'Makefile'], ['src/Makefile'])
            # No alternate bundled libsrc subtree and no font files of any kind.
            self.assertFalse([n for n in names if 'libsrc' in n.split('/')])
            self.assertFalse([n for n in files if n.lower().endswith('.fnt')])
            self.assertEqual([n for n in files if n.rsplit('/', 1)[-1] == 'LICENSE'], ['LICENSE'])
            self.assertIn('LICENSE', files)
            self.assertIn(b'as-is', archive.extractfile(files['LICENSE']).read())

    def test_cc65_live_metadata_pins_compiler_only_archive(self):
        old_sha = '98f77ee81a452c0c240a18f371ae77fa2b6376f0fe80b2edda5828a172c8c253'
        manifest = json.loads((VENDOR/'cc65/manifest.json').read_text())
        self.assertEqual(manifest['files'][CC65_SOURCE.name],
                         {'bytes': CC65_SOURCE_BYTES, 'sha256': CC65_SOURCE_SHA256})
        evidence = json.loads((VENDOR/'cc65/build-evidence/build.json').read_text())['cc65']
        self.assertEqual((evidence['archiveSha256'], evidence['archiveBytes'], evidence['archiveMembers']),
                         (CC65_SOURCE_SHA256, CC65_SOURCE_BYTES, 250))
        self.assertIn(f"SOURCE_SHA256 = '{CC65_SOURCE_SHA256}'", (VENDOR/'cc65/rebuild-wasi.py').read_text())
        index = json.loads((SRC/'licences/vendor-files.json').read_text())['files']
        record = next(r for r in index if r['path'] == 'vendor/cc65/'+CC65_SOURCE.name)
        self.assertEqual((record['bytes'], record['sha256']), (CC65_SOURCE_BYTES, CC65_SOURCE_SHA256))
        for name in ['manifest.json', 'build-evidence/build.json', 'rebuild-wasi.py', 'README.md']:
            self.assertNotIn(old_sha, (VENDOR/'cc65'/name).read_text(), name)

    def test_acid800_disk_digest_and_mit_notice(self):
        disk, readme = 'atari800-7.2.1/test/acid800.atr', 'atari800-7.2.1/test/README.html'
        members = read_members(ATARI800_SOURCE, names=[disk, readme])
        self.assertEqual(digest(members[disk]), ACID800_SHA256)
        notice = members[readme].decode('utf-8')
        for required in ['The Acid800 test suite is licensed under the MIT license.',
                         'Copyright (C) 2010-2022 Avery Lee']:
            self.assertIn(required, notice)

    def test_altirra_rom_sources_embed_the_same_font(self):
        prefix = 'atari800-7.2.1/'
        files = {'800': prefix+'src/roms/altirraos_800.c', 'xl': prefix+'src/roms/altirraos_xl.c',
                 '5200': prefix+'src/roms/altirra_5200_charset.c'}
        emuos = prefix+'emuos/src/'
        bins = {'font': emuos+'atarifont.bin', 'ifont': emuos+'atariifont.bin'}
        incs = {'font': emuos+'atarifont.inc', 'ifont': emuos+'atariifont.inc'}
        members = read_members(ATARI800_SOURCE, names=[*files.values(), *bins.values(), *incs.values()])
        roms = {key: hex_initializer(members[path].decode('latin-1')) for key, path in files.items()}
        self.assertEqual({key: len(rom) for key, rom in roms.items()}, {'800': 10240, 'xl': 16384, '5200': 1024})
        font = members[bins['font']]
        ifont = members[bins['ifont']]
        self.assertEqual(len(font), 1024)
        self.assertEqual(len(ifont), 1024)
        for key in bins:
            notice = members[incs[key]].decode('latin-1')
            self.assertIn('Copyright (C) 2008-2016 Avery Lee', notice, incs[key])
            self.assertIn(bins[key].rsplit('/', 1)[1], notice, incs[key])
        self.assertEqual(roms['800'][0x800:0xC00], font)
        self.assertEqual(roms['xl'][0x2000:0x2400], font)
        self.assertEqual(roms['5200'], font)
        self.assertEqual(roms['xl'][0xC00:0x1000], ifont)

if __name__=='__main__':unittest.main(verbosity=2)
