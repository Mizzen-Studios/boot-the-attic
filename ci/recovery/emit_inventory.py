import base64,gzip,hashlib,json,sys
from pathlib import Path
data=Path(sys.argv[1]).read_bytes(); inventory=json.loads(data)
assert len(inventory['files'])==646
print(json.dumps({'commit':inventory['commit'],'tree':inventory['tree'],'previewFiles':len(inventory['files'])},indent=2))
print('SECOND_LIFE_PREVIEW_INVENTORY_SHA256='+hashlib.sha256(data).hexdigest())
print('SECOND_LIFE_PREVIEW_INVENTORY_GZIP_BASE64_BEGIN')
encoded=base64.b64encode(gzip.compress(data,mtime=0)).decode()
for start in range(0,len(encoded),4096):print(encoded[start:start+4096])
print('SECOND_LIFE_PREVIEW_INVENTORY_GZIP_BASE64_END')
