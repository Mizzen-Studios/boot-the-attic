#!/usr/bin/env python3
"""Reproduce the narrow minified-library patch without rebuilding v86.

The unchanged npm library is retained. The equivalent unminified upstream-source
change is scheduler-csp.patch; v86-yield-worker.js holds its original timing code.
"""
from pathlib import Path
import hashlib
ROOT = Path(__file__).resolve().parent
source = (ROOT / 'libv86.upstream.mjs').read_bytes()
assert hashlib.sha256(source).hexdigest() == 'f9f3b4cae7dafb882e10e51aae9137ec52d5aed5ffbc9026f9081c73bbaae4c8'
text = source.decode()
old = 'function(){const b=URL.createObjectURL(new Blob(["("+a.toString()+")()"],{type:"text/javascript"}));this.worker=new Worker(b);this.worker.onmessage=c=>this.yield_callback(c.data);URL.revokeObjectURL(b)}'
new = 'function(){this.worker=new Worker(new URL("./v86-yield-worker.js",import.meta.url));this.worker.onmessage=c=>this.yield_callback(c.data)}'
assert text.count(old) == 1, 'Pinned scheduler fragment changed'
(ROOT / 'libv86.mjs').write_text(text.replace(old, new))
print('Reproduced same-origin scheduler patch:', hashlib.sha256((ROOT / 'libv86.mjs').read_bytes()).hexdigest())
