"""Static integration checks, not browser layout or rendering evidence."""
import hashlib
import json
import pathlib
import re
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / 'src'
class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=[]; self.links=[]; self.buttons=[]
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if 'id' in attrs:self.ids.append(attrs['id'])
        for key in ('href','src'):
            if key in attrs:self.links.append(attrs[key])
        if tag=='button':self.buttons.append(attrs)
p=Page();p.feed((SRC/'browser-dos.html').read_text())
assert len(p.ids)==len(set(p.ids)), 'Duplicate DOM ids'
script=(SRC/'browser-dos-page.js').read_text()
for target in re.findall(r"\$\('([^']+)'\)",script):
    assert target in p.ids, f'Missing DOM target {target}'
for url in p.links:
    if url.startswith(('http:', 'https:', '#')):continue
    assert (SRC/url).is_file(), f'Broken local asset: {url}'
assert 'viewport' in p.ids and 'flatScreen' in p.ids
assert any(b.get('data-key')=='Enter' for b in p.buttons)
assert any(b.get('data-key')=='Escape' for b in p.buttons)
assert "scene?.setFrame(canvas)" in script
assert not re.search(r'/api/live|Bearer|token=',script)
manifest=json.loads((SRC/'vendor/js-dos/manifest.json').read_text())
for name,record in manifest['vendoredFiles'].items():
    path=SRC/'vendor/js-dos'/name
    assert path.stat().st_size==record['bytes'], name
    assert hashlib.sha256(path.read_bytes()).hexdigest()==record['sha256'],name
assert manifest['npmIntegrityVerified'] is True
assert manifest['licenseDeclaredByUpstream']=='GPL-2.0'
assert (SRC/'programs/dos/KEYPROOF.COM').stat().st_size <= 65280
print(f'Static DOS page: {len(p.ids)} unique ids, all script DOM targets/local links present, {len(manifest["vendoredFiles"])} vendor hashes verified. Not browser layout QA.')
