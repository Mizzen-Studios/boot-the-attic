# VICE inspection probe: release packaging

Intended repo location: `native/c64-vice/DELIVERY.md`. All paths are relative to the UI project root. This slice packages the probe described in `native/c64-vice/PROBE.md`. It does not publish anything, and nothing here records that the probe passed any test.

## Status

| Item | State |
| --- | --- |
| `build-probe.sh`, `write-probe-provenance.py`, this file, `NOTICE.md` update | Written. Not run: no shell was available when they were written. |
| `native/c64-vice/probe.patch` | **Not in this slice.** It must be generated from the pinned archive and the maintainer's modified `6510dtvcore.c`, `mainc64cpu.c`, `libretro-core.c` and `Makefile.x64sc`. `build-probe.sh` stops if it is missing. |
| `native/c64-vice/probe/bridge.c`, `link.sh`, `exports.json` | **Not in this slice.** These are the probe-capable versions used by `qa-build-r3.sh` (PROBE.md describes the `VICE_PROBE*` mode of `link.sh`). The `native/c64-vice/link.sh` and `bridge.c` in the repo are the ordinary ones and are left unchanged. `build-probe.sh` stops if any of the three is missing. |
| Expected SHA-256 values for probe files | None recorded. They are produced by the build and written to `BUILD-PROBE-PROVENANCE.json`. |

## Files

| Path | Role |
| --- | --- |
| `native/c64-vice/probe.patch` | One unified patch, `-p1`, relative to the extracted `vice-source/`. Touches only `vice/src/6510dtvcore.c`, `vice/src/mainc64cpu.c`, `libretro/libretro-core.c`, `Makefile.x64sc`. |
| `native/c64-vice/probe/bridge.c`, `link.sh`, `exports.json` | Probe bridge, link step and exports. |
| `native/c64-vice/build-probe.sh` | Opt-in build driver. |
| `native/c64-vice/write-probe-provenance.py` | Writes and verifies `BUILD-PROBE-PROVENANCE.json`. |
| `src/vendor/vice/source/` | Pinned ROM-free archive, `SHA256SUMS`, `FILES.sha256`, runtime source and manifests (already in the repo, not changed). |

Probe outputs: `vice-probe.mjs`, `vice-probe.wasm` and `BUILD-PROBE-PROVENANCE.json`, written to a directory you supply. They never use the names `vice.mjs`, `vice.wasm` or `BUILD-PROVENANCE.json`, and the ordinary output directory `src/vendor/vice` is refused as a destination.

## Build

Needs Emscripten 4.0.10 on `PATH`, `bash`, `tar` with xz, GNU `patch`, `sha256sum`, `python3`. No network access is used.

```
mkdir -p /path/to/probe-out
VICE_NATIVE_PROBE=1 VICE_PROBE_OUT=/path/to/probe-out native/c64-vice/build-probe.sh
```

Without `VICE_NATIVE_PROBE=1` the script exits before creating anything. Optional: `VICE_PROBE_WORK=<missing or empty dir>` for the work tree (default is a new `mktemp -d`), `VICE_PROBE_MAX_CALLS=<digits>`, `JOBS=<n>` (default 6).

Steps, in order, each fatal on failure:

1. Refuse if any of the three output names already exists in `VICE_PROBE_OUT`.
2. Create an empty work tree.
3. `sha256sum -c SHA256SUMS` and `RUNTIME-SHA256SUMS` in `src/vendor/vice/source`, extract the archive, then `sha256sum -c FILES.sha256` over the extracted tree. This happens before the patch is applied.
4. Check that `probe.patch` only modifies the four allowed files and creates, deletes or renames nothing.
5. `patch -p1 -F0` as a dry run, then for real. Any fuzz or line offset, reject or backup file fails the build. Afterwards, only the four allowed files may differ from `FILES.sha256`.
6. `emmake make platform=emscripten EMUTYPE=x64sc CC=emcc CXX=em++ AR=emar NO_7ZIP=1 VICE_NATIVE_PROBE=1 'GIT_VERSION=" unknown"'` (plus `VICE_PROBE_MAX_CALLS` if set), with `SOURCE_DATE_EPOCH=0 TZ=UTC LC_ALL=C`.
7. Link with `probe/link.sh` using `VICE_PROBE=1`, a probe-specific copy of the `.bc`, and an output directory inside the work tree.
8. Copy the two outputs to `VICE_PROBE_OUT` without overwriting, then write and re-verify `BUILD-PROBE-PROVENANCE.json` there. On failure the script removes only the files it created in `VICE_PROBE_OUT`.

## Provenance

`BUILD-PROBE-PROVENANCE.json` records the SHA-256 of:

- `probe.patch`, the three `probe/` files, `build-probe.sh`, `write-probe-provenance.py`;
- `SHA256SUMS`, `FILES.sha256`, `PROVENANCE.json`, `RUNTIME-SHA256SUMS` and the runtime manifest;
- every file named in `SHA256SUMS` and `RUNTIME-SHA256SUMS` (the source archive and the runtime source archive), each checked against its list while recorded;
- `vice-probe.mjs` and `vice-probe.wasm`.

It also records the environment variables, the `emcc` version line and `firmwareBundled: false`. The script reads only repo files and those exact three basenames in the output directory.

## Independent verification

Run from the UI project root. Each command stands alone.

1. Source archive and lists (no probe files involved):

   ```
   (cd src/vendor/vice/source && sha256sum -c SHA256SUMS && sha256sum -c RUNTIME-SHA256SUMS)
   ```

2. Patch scope and clean application to a fresh extraction:

   ```
   R=$PWD
   grep '^+++ ' native/c64-vice/probe.patch
   d=$(mktemp -d) && tar -xJf src/vendor/vice/source/vice-libretro-5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8-rom-free.tar.xz -C "$d"
   (cd "$d/vice-source" && sha256sum -c "$R/src/vendor/vice/source/FILES.sha256" >/dev/null)
   patch -p1 -F0 --dry-run -d "$d/vice-source" -i "$R/native/c64-vice/probe.patch"
   rm -r "$d"
   ```

3. Rebuild and compare. Run `build-probe.sh` into a second empty directory and compare, on each machine, the hashes of `vice-probe.mjs` and `vice-probe.wasm`:

   ```
   sha256sum /path/to/probe-out-1/vice-probe.* /path/to/probe-out-2/vice-probe.*
   ```

   A mismatch means the build did not reproduce. It is reported as a failure and is not adjusted or excused. Different Emscripten installs, cache state or host tools can cause it.

4. Provenance against the files on disk:

   ```
   python3 native/c64-vice/write-probe-provenance.py --verify /path/to/probe-out
   ```

   Exit 0 means every recorded input and output hash matches what is on disk now. Exit 1 lists each mismatch.

5. Ordinary files untouched: `src/vendor/vice/vice.mjs`, `vice.wasm` and `BUILD-PROVENANCE.json` keep the hashes in the existing `BUILD-PROVENANCE.json`.

6. Normal build has no probe code (acceptance 1a in `PROBE.md`):

   ```
   grep -c -e sl_probe -e retro_probe src/vendor/vice/vice.mjs   # expect 0
   ```

## Not claimed

- No acceptance test in `PROBE.md` is claimed as run for these outputs. PROBE.md reports earlier maintainer results on an earlier build, and its acceptance 1 and 5 to 8 have no recorded results.
- The audio-repeatability question in `PROBE.md` is open.
- Reproducibility of the two outputs across machines is not established until step 3 has been done.
- This is an engineering record, not legal clearance.
