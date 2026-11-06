"""Extract standalone upstream compiler factories, not the UI or other dependencies."""
import pathlib,re,hashlib,json,argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--bundle',type=pathlib.Path,required=True)
parser.add_argument('--output',type=pathlib.Path,required=True)
args=parser.parse_args()
root=args.output
root.mkdir(parents=True,exist_ok=True)
raw=args.bundle.read_bytes()
expected="2bff9b4f18dd5a016d33e2eb83d31c898e7cb9354b0aba4455d26b11d44cb3f4"
if hashlib.sha256(raw).hexdigest()!=expected: raise SystemExit('Pinned upstream bundle hash mismatch')
s=raw.decode()
helpers=s[s.index('function T(e){\"@babel/helpers'):s.index('var{TextHighlightRules:k}') ]
out=[]
for name in ['rgbasm','rgblink','rgbfix']:
 marker=re.search(name+r'-[\w-]+\.wasm',s)
 start=s.rfind('async function',0,marker.start())
 end=s.index('t=a,t})',marker.end())+len('t=a,t}')
 factory=s[start:end]
 path=root/f'{name}.mjs';path.write_text('// Extracted unchanged factory from gbdev/rgbds-live; see THIRD-PARTY.md.\n'+helpers+'\nexport default '+factory+';\n')
 out.append({'name':name,'factoryBytes':path.stat().st_size,'wasm':marker.group(),'wasmBytes':(root/marker.group()).stat().st_size})
(root/'compiler-assets.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out,indent=2))
