"""Reproduce the Worker-safe ES module and reviewed CPU fixes from MIT source."""
from pathlib import Path
import json
root = Path(__file__).resolve().parent
source = (root / 'Z80.js').read_text()
assert source.count('if (this === window)') == 1
module = source.replace('if (this === window)', 'if (typeof window !== "undefined" && this === window)')
for fix in json.loads((root / 'cpu-fixes.json').read_text()):
    assert module.count(fix['before']) == 1, fix['name']
    module = module.replace(fix['before'], fix['after'])
module += '\nexport default Z80;\n'
(root / 'z80.mjs').write_text(module)
