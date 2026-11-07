#!/usr/bin/env bash
# Link a disposable test-only module from a completed native build. Production
# builds never expose raw VICE sector/image internals.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
: "${VICE_BUILD:?Set VICE_BUILD to the completed build directory}"
TEST_OUT=$(mktemp -d "${TMPDIR:-/tmp}/c64-vice-test.XXXXXXXX")
python3 - "$ROOT/exports.json" "$TEST_OUT/exports.json" <<'PY'
import json,sys
exports=json.load(open(sys.argv[1]))+['_file_system_get_image','_disk_image_write_sector']
open(sys.argv[2],'w').write(json.dumps(exports))
PY
em++ -O2 "$VICE_BUILD/bridge.o" "$VICE_BUILD/libvice.a" --no-entry \
 -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createViceModule -sENVIRONMENT=web,worker,node \
 -sFILESYSTEM=1 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=67108864 -sMAXIMUM_MEMORY=268435456 -sSTACK_SIZE=2097152 \
 "-sEXPORTED_FUNCTIONS=$(cat "$TEST_OUT/exports.json")" \
 '-sEXPORTED_RUNTIME_METHODS=["HEAPU8","HEAP16","FS","UTF8ToString","stringToUTF8","lengthBytesUTF8"]' \
 -o "$TEST_OUT/vice.mjs"
node --wasm-num-compilation-tasks=0 --no-wasm-tier-up "$ROOT/test-writable.mjs" "$TEST_OUT/vice.mjs"
