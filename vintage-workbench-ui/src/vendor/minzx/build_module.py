"""Reproduce the Worker-safe ES module from the pinned, unmodified MIT source."""
from pathlib import Path
root = Path(__file__).resolve().parent
source = (root / 'Z80.js').read_text()
assert source.count('if (this === window)') == 1
module = source.replace('if (this === window)', 'if (typeof window !== "undefined" && this === window)') + '\nexport default Z80;\n'
(root / 'z80.mjs').write_text(module)
