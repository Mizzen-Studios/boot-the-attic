#!/usr/bin/env python3
"""Record the exact source, bridge, scripts and output hashes after linking."""
import hashlib,json,pathlib,subprocess,sys
root=pathlib.Path(__file__).resolve().parents[2]
out=pathlib.Path(sys.argv[1]).resolve()
paths=['native/c64-vice/bridge.c','native/c64-vice/exports.json','native/c64-vice/link.sh','native/c64-vice/build.sh','native/c64-vice/package-source.py','native/c64-vice/package-runtime-source.py','native/c64-vice/write-provenance.py','src/vendor/vice/source/SHA256SUMS','src/vendor/vice/source/FILES.sha256','src/vendor/vice/source/PROVENANCE.json','src/vendor/vice/source/RUNTIME-SHA256SUMS','src/vendor/vice/source/emscripten-4.0.10-runtime-source.tar.json']
hashfile=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
record={'buildEnvironment':{'SOURCE_DATE_EPOCH':'0','TZ':'UTC','LC_ALL':'C','GIT_VERSION':'\" unknown\"'},'compiler':subprocess.check_output(['emcc','--version'],text=True).splitlines()[0], 'inputs':{p:hashfile(root/p) for p in paths},'outputs':{p:hashfile(out/p) for p in ['vice.mjs','vice.wasm']},'firmwareBundled':False}
(out/'BUILD-PROVENANCE.json').write_text(json.dumps(record,indent=2)+'\n')
