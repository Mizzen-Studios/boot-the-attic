#!/bin/sh
# Run the real program using locally extracted or already installed DOSBox.
set -eu
cd "$(dirname "$0")"
if test -x vendor/dosbox/usr/bin/dosbox; then
    EMULATOR="$(pwd)/vendor/dosbox/usr/bin/dosbox"
    LD_LIBRARY_PATH="$(pwd)/vendor/dosbox/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    export LD_LIBRARY_PATH
elif command -v dosbox >/dev/null 2>&1; then
    EMULATOR=dosbox
elif command -v dosbox-x >/dev/null 2>&1; then
    EMULATOR=dosbox-x
else
    printf '%s\n' 'BLOCKED: DOSBox is not installed. Install the official package before running.' >&2
    exit 77
fi
mkdir -p evidence/interactive-home
HOME="$(pwd)/evidence/interactive-home"
XDG_CONFIG_HOME="$HOME"
export HOME XDG_CONFIG_HOME
exec "$EMULATOR" -c "mount c \"$(pwd)/build\"" -c 'c:' -c 'PROOF.COM'
