#!/usr/bin/env python3
"""Audit excluded upstream array bytes locally; emit hashes/results, never payloads."""
import hashlib,json,pathlib,re,sys,tarfile
original, sanitized, wasm, report = map(pathlib.Path,sys.argv[1:])
assert hashlib.sha256(original.read_bytes()).hexdigest() == '45ed7b653473e0a819fdca3679e3797c4606edb8d115afa5fd26265044431225'
patterns = {'vice/src/c64/musdrv.h':['mus_driver','mus_stereo_driver'], 'libretro/libretro-font.i':['font_array'], 'vice/src/c64/cart/easyflash.c':['eapiam29f040']}
def decomment(b):
    return re.sub(rb'/\*.*?\*/|//[^\n]*', b'',b,flags=re.S)
def decode(b):
    return bytes(int(x,16) for x in re.findall(rb'0x([0-9a-fA-F]{1,2})\b',decomment(b)))
arrays={}
with tarfile.open(original) as t:
    for path,names in patterns.items():
        data=t.extractfile('vice-libretro-5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8/'+path).read()
        for name in names:
            m=re.search(name.encode()+rb'\s*\[[^\]]*\]\s*=\s*\{(.*?)\};',data,re.S)
            assert m, name
            arrays[path+':'+name]=decode(m[1])
source={}
with tarfile.open(sanitized) as t:
    for m in t:
        if m.isfile():
            b=t.extractfile(m).read()
            if m.name.endswith(('.c','.h','.i','.cpp','.cc')):
                source[m.name]=decode(b)
binary=wasm.read_bytes()
records=[]
for name,b in arrays.items():
    windows=set(b[i:i+64] for i in range(len(b)-63) if len(set(b[i:i+64]))>=12)
    assert windows, name
    hits=[]
    for target,data in [('vice.wasm',binary),*source.items()]:
        if any(w in data for w in windows):hits.append(target)
    records.append({'array':name,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest(),'distinctive64ByteWindows':len(windows),'matches':hits})
result={'method':'Decode original array initializers; scan every 64-byte window with at least 12 distinct byte values against canonical WASM and normalized hexadecimal source payloads. No excluded payload bytes are saved in this report.','sourceArchiveSha256':hashlib.sha256(sanitized.read_bytes()).hexdigest(),'wasmSha256':hashlib.sha256(binary).hexdigest(),'arrays':records,'pass':all(not r['matches'] for r in records)}
report.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
assert result['pass'], 'Excluded byte sequence remains'
