#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
: "${VICE_SOURCE:?Set VICE_SOURCE to the prepared pinned source tree.}"
: "${VICE_BUILD:?Set VICE_BUILD to a writable build directory.}"
DEFAULT_OUT="$ROOT/../../src/vendor/vice"
OUT=${VICE_OUT:-"$DEFAULT_OUT"}
BC="$VICE_SOURCE/vice_x64sc_libretro_emscripten.bc"
EXPORTS=$(cat "$ROOT/exports.json")
TAG=""
OUTNAME=vice.mjs
CFLAGS_PROBE=()

# Opt-in probe link (see PROBE.md).  Needs VICE_PROBE=1 plus an explicit
# probe archive (VICE_PROBE_BC) and an explicit probe output directory
# (VICE_PROBE_OUT) that is not the normal output directory.  The normal path
# below is untouched when VICE_PROBE is unset or 0.
case "${VICE_PROBE:-0}" in
0)
    if [ -n "${VICE_PROBE_BC:-}" ] || [ -n "${VICE_PROBE_OUT:-}" ]; then
        echo "VICE_PROBE_BC/VICE_PROBE_OUT are set but VICE_PROBE is not 1; refusing." >&2
        exit 2
    fi
    ;;
1)
    : "${VICE_PROBE_BC:?Set VICE_PROBE_BC to the archive built with VICE_NATIVE_PROBE=1.}"
    : "${VICE_PROBE_OUT:?Set VICE_PROBE_OUT to an explicit probe output directory.}"
    [ -f "$VICE_PROBE_BC" ] || { echo "VICE_PROBE_BC is not a file: $VICE_PROBE_BC" >&2; exit 2; }
    mkdir -p "$VICE_PROBE_OUT"
    PROBE_OUT_ABS=$(cd -- "$VICE_PROBE_OUT" && pwd)
    for normal in "$DEFAULT_OUT" "${VICE_OUT:-}"; do
        if [ -n "$normal" ] && [ -d "$normal" ] && [ "$(cd -- "$normal" && pwd)" = "$PROBE_OUT_ABS" ]; then
            echo "VICE_PROBE_OUT must not be the normal output directory: $PROBE_OUT_ABS" >&2
            exit 2
        fi
    done
    OUT=$PROBE_OUT_ABS
    BC=$VICE_PROBE_BC
    TAG=-probe
    OUTNAME=vice-probe.mjs
    CFLAGS_PROBE=(-DVICE_NATIVE_PROBE)
    # exports.json stays the normal list; the probe names are appended here
    # so a normal link never exports symbols that do not exist.  The r5 code byte
    # query exports (_sl_probe_code, _sl_probe_code_get) are in this list too.
    EXPORTS="${EXPORTS%]}, \"_sl_probe_break\", \"_sl_probe_break_set\", \"_sl_probe_state\", \"_sl_probe_step\", \"_sl_probe_resume\", \"_sl_probe_reg\", \"_sl_probe_code\", \"_sl_probe_code_get\"]"
    ;;
*)
    echo "VICE_PROBE must be 0 or 1." >&2
    exit 2
    ;;
esac

mkdir -p "$OUT" "$VICE_BUILD"
emcc -O2 ${CFLAGS_PROBE[@]+"${CFLAGS_PROBE[@]}"} -I"$VICE_SOURCE/libretro-common/include" -I"$VICE_SOURCE/vice/src" -I"$VICE_SOURCE/include" -c "$ROOT/bridge.c" -o "$VICE_BUILD/bridge$TAG.o"
cp "$BC" "$VICE_BUILD/libvice$TAG.a"
em++ -O2 "$VICE_BUILD/bridge$TAG.o" "$VICE_BUILD/libvice$TAG.a" --no-entry \
 -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createViceModule -sENVIRONMENT=web,worker,node \
 -sFILESYSTEM=1 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=67108864 -sMAXIMUM_MEMORY=268435456 -sSTACK_SIZE=2097152 \
 "-sEXPORTED_FUNCTIONS=$EXPORTS" \
 '-sEXPORTED_RUNTIME_METHODS=["HEAPU8","HEAP16","FS","UTF8ToString","stringToUTF8","lengthBytesUTF8"]' \
 -o "$OUT/$OUTNAME"
