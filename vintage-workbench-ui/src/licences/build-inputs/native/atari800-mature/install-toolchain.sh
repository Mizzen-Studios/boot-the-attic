#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
set -euo pipefail
DEST=${1:?Usage: install-toolchain.sh /absolute/toolchain/directory}
mkdir -p "$DEST"
DEST=$(cd "$DEST" && pwd)
URL=https://codeload.github.com/emscripten-core/emsdk/tar.gz/refs/tags/4.0.10
SHA256=2497b55ddbba9bf9be2d18cfca3e973d40a0cfaa8d18f6caacb882a65b2faf1c
if [[ ! -f "$DEST/emsdk-4.0.10.tar.gz" ]]; then
  curl --fail --location --proto '=https' --tlsv1.2 "$URL" -o "$DEST/emsdk-4.0.10.tar.gz"
fi
printf '%s  %s\n' "$SHA256" "$DEST/emsdk-4.0.10.tar.gz" | sha256sum --check -
tar -xzf "$DEST/emsdk-4.0.10.tar.gz" -C "$DEST"
export TMPDIR="$DEST/tmp"
mkdir -p "$TMPDIR"
# This pinned manifest resolves 4.0.10 to SDK release
# 8103ffedfb0c42d231c6af6859a5a1a832260b43 (not "latest").
"$DEST/emsdk-4.0.10/emsdk" install 4.0.10
"$DEST/emsdk-4.0.10/emsdk" activate 4.0.10
printf '\nSet EMSDK=%s/emsdk-4.0.10 when invoking build.sh\n' "$DEST"
