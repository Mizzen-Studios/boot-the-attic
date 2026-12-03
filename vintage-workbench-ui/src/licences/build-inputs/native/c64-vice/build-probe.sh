#!/usr/bin/env bash
# Opt-in offline build of the VICE main-CPU inspection probe (vice-probe.mjs / vice-probe.wasm).
#
#   VICE_NATIVE_PROBE=1 VICE_PROBE_OUT=<existing dir> native/c64-vice/build-probe.sh
#
# Never writes vice.mjs, vice.wasm or BUILD-PROVENANCE.json. Needs no network.
# Optional: VICE_PROBE_WORK=<missing or empty dir>, VICE_PROBE_MAX_CALLS=<digits>, JOBS=<n>.
set -euo pipefail

ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
SOURCE_BUNDLE=$(cd "$ROOT/../../src/vendor/vice/source" && pwd)
ORDINARY_OUT=$(cd "$ROOT/../../src/vendor/vice" && pwd -P)
PATCH_FILE="$ROOT/probe.patch"
PROBE_DIR="$ROOT/probe"
# Upstream files the patch may touch, as paths inside the extracted source tree.
ALLOWED=(vice/src/6510dtvcore.c vice/src/mainc64cpu.c vice/src/c64/c64memsc.c libretro/libretro-core.c Makefile.x64sc)
OUTPUT_NAMES=(vice-probe.mjs vice-probe.wasm BUILD-PROBE-PROVENANCE.json)

die() { echo "build-probe: $*" >&2; exit 1; }

# ---- opt-in and argument checks (nothing is created before these pass) ----
[[ "${VICE_NATIVE_PROBE:-}" == 1 ]] || die 'opt-in required: set VICE_NATIVE_PROBE=1'
: "${VICE_PROBE_OUT:?Set VICE_PROBE_OUT to an existing output directory.}"
[[ -d "$VICE_PROBE_OUT" ]] || die "VICE_PROBE_OUT is not an existing directory: $VICE_PROBE_OUT"
OUT=$(cd "$VICE_PROBE_OUT" && pwd -P)
[[ "$OUT" != "$ORDINARY_OUT" ]] || die "VICE_PROBE_OUT must not be the ordinary output directory: $OUT"
for name in "${OUTPUT_NAMES[@]}"; do
  [[ ! -e "$OUT/$name" && ! -L "$OUT/$name" ]] || die "refusing to overwrite $OUT/$name"
done
if [[ -n "${VICE_PROBE_MAX_CALLS:-}" ]]; then
  [[ "$VICE_PROBE_MAX_CALLS" =~ ^[0-9]+$ ]] || die 'VICE_PROBE_MAX_CALLS must be digits'
fi
for f in "$PATCH_FILE" "$PROBE_DIR/bridge.c" "$PROBE_DIR/link.sh" "$PROBE_DIR/exports.json" "$ROOT/write-probe-provenance.py"; do
  [[ -f "$f" ]] || die "missing input: ${f#"$ROOT"/}"
done
emcc --version | head -1 | grep -F '4.0.10' >/dev/null || die 'requires Emscripten 4.0.10 on PATH'

# ---- empty, fresh work tree ----
if [[ -n "${VICE_PROBE_WORK:-}" ]]; then
  mkdir -p "$VICE_PROBE_WORK"
  WORK=$(cd "$VICE_PROBE_WORK" && pwd -P)
  [[ -z "$(ls -A "$WORK")" ]] || die "work tree is not empty: $WORK"
else
  WORK=$(mktemp -d "${TMPDIR:-/tmp}/c64-vice-probe.XXXXXXXX")
fi

# Remove only the files this run created in the output directory if it fails.
CREATED=()
cleanup() {
  local status=$?
  if (( status != 0 )); then
    for f in "${CREATED[@]}"; do rm -f -- "$f"; done
    echo "build-probe: failed; work tree kept at $WORK" >&2
  fi
}
trap cleanup EXIT

# ---- reproducible environment ----
export SOURCE_DATE_EPOCH=0 TZ=UTC LC_ALL=C
export VICE_BUILD="$WORK/link"
export VICE_SOURCE="$WORK/vice-source"
mkdir "$VICE_BUILD" "$WORK/probe-bc"

# ---- verify the bundled archive, then extract and verify every file ----
(cd "$SOURCE_BUNDLE" && sha256sum -c SHA256SUMS && sha256sum -c RUNTIME-SHA256SUMS)
[[ $(wc -l < "$SOURCE_BUNDLE/SHA256SUMS") -eq 1 ]] || die 'SHA256SUMS must list exactly one archive'
ARCHIVE=$(awk '{print $2}' "$SOURCE_BUNDLE/SHA256SUMS")
[[ "$ARCHIVE" =~ ^[A-Za-z0-9._-]+$ ]] || die "unexpected archive name: $ARCHIVE"
tar -xJf "$SOURCE_BUNDLE/$ARCHIVE" -C "$WORK"
[[ -d "$VICE_SOURCE" ]] || die 'archive did not extract to vice-source/'
(cd "$VICE_SOURCE" && sha256sum -c "$SOURCE_BUNDLE/FILES.sha256" > "$WORK/source-verification.log")
[[ ! -e "$VICE_SOURCE/include/embedded" && ! -e "$VICE_SOURCE/vice/data" && ! -e "$VICE_SOURCE/vice/src/c64/musdrv.h" ]]

# ---- patch scope: only allowed upstream files, nothing created or deleted ----
! grep -Eq '^(rename |copy |GIT binary patch|(---|\+\+\+) /dev/null)' "$PATCH_FILE" || die 'patch creates, deletes or renames files'
mapfile -t TARGETS < <(awk -F'\t' '/^\+\+\+ /{sub(/^\+\+\+ b\//,"",$1); print $1}' "$PATCH_FILE")
(( ${#TARGETS[@]} > 0 )) || die 'patch has no targets (expected unified diff with a/ b/ prefixes)'
for t in "${TARGETS[@]}"; do
  ok=0; for a in "${ALLOWED[@]}"; do [[ "$t" == "$a" ]] && ok=1; done
  (( ok )) || die "patch touches a file outside the allowed set: $t"
done

# ---- apply with no fuzz and no offset ----
apply() { patch -p1 -F0 --no-backup-if-mismatch -d "$VICE_SOURCE" -i "$PATCH_FILE" "$@"; }
apply --dry-run > "$WORK/patch-dry-run.log" 2>&1 || { cat "$WORK/patch-dry-run.log" >&2; die 'patch does not apply cleanly'; }
! grep -Eiq 'fuzz|offset' "$WORK/patch-dry-run.log" || { cat "$WORK/patch-dry-run.log" >&2; die 'patch applies only with fuzz or offset'; }
apply > "$WORK/patch-apply.log" 2>&1 || die 'patch failed'
[[ -z "$(find "$VICE_SOURCE" \( -name '*.rej' -o -name '*.orig' \) -print -quit)" ]] || die 'patch left reject or backup files'

# Only the allowed files may now differ from FILES.sha256.
(cd "$VICE_SOURCE" && sha256sum -c "$SOURCE_BUNDLE/FILES.sha256" 2>/dev/null || true) \
  | sed -n 's/^\(\.\/\)\{0,1\}\(.*\): FAILED.*$/\2/p' > "$WORK/changed-files.txt"
while IFS= read -r changed; do
  ok=0; for a in "${ALLOWED[@]}"; do [[ "$changed" == "$a" ]] && ok=1; done
  (( ok )) || die "unexpected modified source file: $changed"
done < "$WORK/changed-files.txt"

# ---- build the probe archive (flags match the ordinary build plus VICE_NATIVE_PROBE=1) ----
MAKE_ARGS=(platform=emscripten EMUTYPE=x64sc CC=emcc CXX=em++ AR=emar NO_7ZIP=1 VICE_NATIVE_PROBE=1 'GIT_VERSION=" unknown"')
[[ -z "${VICE_PROBE_MAX_CALLS:-}" ]] || MAKE_ARGS+=("VICE_PROBE_MAX_CALLS=$VICE_PROBE_MAX_CALLS")
emmake make -C "$VICE_SOURCE" -j"${JOBS:-6}" "${MAKE_ARGS[@]}"
cp -- "$VICE_SOURCE/vice_x64sc_libretro_emscripten.bc" "$WORK/probe-bc/vice-probe.bc"

# ---- link into the work tree ----
export VICE_PROBE=1 VICE_PROBE_BC="$WORK/probe-bc/vice-probe.bc" VICE_PROBE_OUT="$WORK/out"
mkdir "$VICE_PROBE_OUT"
bash "$PROBE_DIR/link.sh"
for name in vice-probe.mjs vice-probe.wasm; do [[ -s "$WORK/out/$name" ]] || die "link did not produce $name"; done

# ---- publish without overwriting, then record provenance next to the outputs ----
for name in vice-probe.mjs vice-probe.wasm; do
  [[ ! -e "$OUT/$name" && ! -L "$OUT/$name" ]] || die "refusing to overwrite $OUT/$name"
  cp -n -- "$WORK/out/$name" "$OUT/$name"
  CREATED+=("$OUT/$name")
  cmp -s -- "$WORK/out/$name" "$OUT/$name" || die "copy of $name differs"
done
CREATED+=("$OUT/BUILD-PROBE-PROVENANCE.json")
python3 "$ROOT/write-probe-provenance.py" "$OUT"
python3 "$ROOT/write-probe-provenance.py" --verify "$OUT"
echo "Probe outputs and BUILD-PROBE-PROVENANCE.json written to $OUT. Not functionally tested."
