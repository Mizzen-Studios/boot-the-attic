#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
import hashlib, json, os, pathlib, sys
ORIGINAL_SHA256 = 'b05b7b0932a19754eef42839aa0f04aa8a5ec1e55f51054ef3f802d83c7362f7'
ORIGINAL_URL = 'https://github.com/atari800/atari800/releases/download/ATARI800_7_2_1/atari800-7.2.1-src.tgz'
out, root, archive = map(pathlib.Path, sys.argv[1:4])
original_sha256 = sys.argv[4] if len(sys.argv) > 4 else ORIGINAL_SHA256
original_url = sys.argv[5] if len(sys.argv) > 5 else ORIGINAL_URL
selection = sys.argv[6] if len(sys.argv) > 6 else 'unspecified'
def record(path):
    data = path.read_bytes()
    return {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
XEX_PLAY_CHECKPOINT = {
    'supported': True,
    'scope': 'normal-play XEX, no mounted media, one volatile same-run checkpoint via libatari800',
    'persistent': False,
    'portable_snapshot': False,
    'unsupported': ['ATR/mounted media', 'BASIC-only', 'debug build',
                    'portable/general snapshot', 'exact future PCM'],
    'description': 'Emitted only when exports.json declares the checkpoint exports used '
                   'by normal wasm outputs. It is not a portable snapshot; the checkpoint '
                   'is lost on reload and does not reproduce future PCM exactly. Debug '
                   'outputs are unaffected and never claim it.',
}
# The field is derived from the adapter's export list so builds without the
# checkpoint exports (including debug) do not claim it.
CHECKPOINT_EXPORTS = {'_a8_state_available', '_a8_save_state',
                      '_a8_restore_state', '_a8_clear_state'}
_exports = json.loads((root / 'exports.json').read_text())
has_checkpoint = (isinstance(_exports, list)
                  and CHECKPOINT_EXPORTS <= {e for e in _exports if isinstance(e, str)})
result = {
    'upstream': {'project': 'Atari800', 'version': '7.2.1', 'tag': 'ATARI800_7_2_1',
        'commit': '63a381884175e3cbfc745ff00dfb3d70d928eb50',
        'source_url': 'https://github.com/atari800/atari800/releases/download/ATARI800_7_2_1/atari800-7.2.1-src.tgz',
        'source_archive': record(archive), 'upstream_source_changes': []},
    'toolchain': {'emscripten': '4.0.10', 'emscripten_commit': 'b7dc6e5747465580df5984e723b9d1f10d8e804b',
        'emsdk_release': '8103ffedfb0c42d231c6af6859a5a1a832260b43',
        'emsdk_tar_sha256': '2497b55ddbba9bf9be2d18cfca3e973d40a0cfaa8d18f6caacb882a65b2faf1c'},
    'machine': {'model': 'Atari 400/800', 'ram_kib': 48, 'video': 'NTSC',
        'firmware': 'built-in Altirra OS and Altirra BASIC', 'audio': 'signed 16-bit mono POKEY PCM',
        'networking_and_rom_downloads': False, 'snapshot_support': False,
        'disk_media': {'drive': 1, 'format': 'ATR', 'default': 'read-only',
            'writable_copy': True, 'exact_disk_export': True, 'max_bytes': 16 * 1024 * 1024}},
    'files': {name: record(out / name) for name in ['atari800.mjs','atari800.wasm','config.h']},
    'adapter': {name: record(root / name) for name in ['bridge.c','bridge.h','exports.json','build.sh']},
    'disk_verification_sources': {name: record(root / name) for name in
        ['disk-fixtures.mjs','disk-test.mjs','disk-transaction-probe.c']},
}
if has_checkpoint:
    result['machine']['xex_play_checkpoint'] = XEX_PLAY_CHECKPOINT
# Separate from the legacy XEX record above. Standalone Altirra BASIC needs only the
# normal checkpoint exports, so it is recorded for plain and overlay builds alike.
# Native fixtures only: no browser result is claimed here.
BASIC_LIMITS = [
    'native fixtures only; browser not separately verified here',
    'no writable guest mutation in BASIC measured',
    'no general game, disk or BASIC compatibility',
    'no full register coverage (PC only is read; not A, X, Y, S or P)',
    'no exact future PCM',
    'no debug build, warm start or mid-SIO checkpoint',
    'not a portable snapshot; not persistent',
]
if has_checkpoint:
    result['machine']['basic_checkpoint'] = {
        'supported': True,
        'scope': 'normal-build standalone Altirra BASIC, no media, one volatile same-run '
                 'checkpoint available only after a latched live Ready proof',
        'verified_fidelity': 'Targeted native fixtures: exact PC, RAM, pixels and frame '
                 'after restore, and a restored run matches an unrewound twin.',
        'persistent': False,
        'portable_snapshot': False,
        'unsupported': BASIC_LIMITS,
    }
# Optional guarded mounted-checkpoint overlay. A8_MOUNTED_SIO_PROBE defaults to
# '1' (normal build). It is recorded only when the normal checkpoint exports are
# present (debug/other exports never claim it) and the named adapter file exists.
# This is separate from xex_play_checkpoint and from the pristine upstream archive.
PROBE_ENV = 'A8_MOUNTED_SIO_PROBE'
PROBE_ADAPTER = 'sio-checkpoint-probe.inc'
probe_value = os.environ.get(PROBE_ENV, '1')
probe_path = root / PROBE_ADAPTER
if probe_value == '1' and has_checkpoint and probe_path.is_file():
    result['machine']['mounted_checkpoint_overlay'] = {
        'recorded': True,
        'environment': {'name': PROBE_ENV, 'value': probe_value, 'default': '1'},
        'adapter': {'name': PROBE_ADAPTER, **record(probe_path)},
        'relationship': {
            'applied_overlay_to_build_source': True,
            'pristine_upstream_archive_modified': False,
            'build_source_identical_to_pristine_archive': False,
            'note': 'The overlay is applied to the build source after extraction. '
                    'The patched scratch source is not the pristine upstream archive; '
                    'upstream.source_archive and upstream_source_changes describe '
                    'the archive input only.',
        },
        'scope': 'normal-runtime checkpoint verified on a single owned D1 ATR with '
                 'BASIC disabled on ATR boot after 180 frames or around completed XEX '
                 'landings; also a BASIC-enabled boot of one owned D1 ATR '
                 '(read-only, writable or header-protected) after a latched live Ready proof',
        'verified_fidelity': 'Verified for a single owned D1 ATR in normal runtime: '
                 '103 rollback, 106 busy refusal, 105 backup recovery, and exact '
                 'immediate pixels and disk bytes. BASIC-enabled ATR boot: targeted '
                 'native fixtures restore exact PC, RAM, pixels, frame and D1 bytes and '
                 'match an unrewound twin.',
        'basic_enabled_atr': {
            'unsupported': BASIC_LIMITS,
        },
        'persistent': False,
        'portable_snapshot': False,
        'unsupported': ['mid-SIO checkpoint', 'debug build', 'warm start',
                        'portable/general snapshot', 'exact future PCM',
                        'writable guest mutation under BASIC (not measured)',
                        'full register coverage', 'general compatibility'],
    }
(out / 'build-provenance.json').write_text(json.dumps(result, indent=2) + '\n')
# Separate record: the upstream release is not necessarily the exact input used.
used = record(archive)
source_input = {
    'original_upstream': {'url': original_url, 'sha256': original_sha256},
    'used_input': {'selection': selection, **used,
                   'is_original_archive': used['sha256'] == original_sha256},
    'note': 'upstream.source_archive in build-provenance.json describes the used input.',
    'build_script': record(root / 'build.sh'),
}
(out / 'build-source-input.json').write_text(json.dumps(source_input, indent=2) + '\n')
