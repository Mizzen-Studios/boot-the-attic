#!/bin/sh
# Run against a fresh copy of binjgb 16621111ed0ee73bcc45c912a823bcebedcffc0f.
set -eu
: "${WASI_SDK_PATH:?pin official WASI SDK 34}"
root="$(cd "$(dirname "$0")" && pwd)"
cd "$1"
python "$root/patch-binjgb.py" src/emulator.c
exports="malloc free emulator_delete emulator_get_A emulator_get_BC emulator_get_DE emulator_get_F emulator_get_HL emulator_get_PC emulator_get_SP emulator_get_ticks_f64 emulator_new_simple emulator_read_mem emulator_run_until_f64 emulator_set_builtin_palette emulator_set_default_joypad_callback get_frame_buffer_ptr get_frame_buffer_size joypad_delete joypad_new set_joyp_A set_joyp_B set_joyp_up set_joyp_down set_joyp_left set_joyp_right set_joyp_start set_joyp_select attic_debug_abi attic_debug_points attic_debug_count attic_debug_retired attic_debug_skip attic_debug_waiting attic_debug_vram attic_debug_checkpoint_size attic_debug_checkpoint_write attic_debug_checkpoint_read"
set --
for item in $exports; do set -- "$@" "-Wl,--export=$item"; done
"$WASI_SDK_PATH/bin/clang" --target=wasm32-wasip1 --sysroot="$WASI_SDK_PATH/share/wasi-sysroot" -mexec-model=reactor \
 -std=gnu11 -O2 -DNDEBUG -I src \
 src/memory.c src/common.c src/emulator.c src/joypad.c src/rewind.c src/emscripten/wrapper.c \
 -Wl,--export-memory -Wl,--max-memory=67108864 -Wl,--strip-all "$@" -o "$root/binjgb-debug.wasm"
