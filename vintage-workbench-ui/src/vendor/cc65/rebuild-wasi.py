#!/usr/bin/env python3
"""Build ca65/ld65 from retained source with hash-pinned official WASI SDK 31.

Requires Python 3.12+, GNU make, Linux x86_64 and the official SDK tarball.
Never installs system packages, downloads code, or changes production assets.
The output directory must not exist. See REBUILD-PROVENANCE.md.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile

SDK_SHA256 = 'e1cdf3f851ba090353c255627b1da997db57e0efc27631c5da55089c8bfb6a5d'
SOURCE_SHA256 = '7e1d7f178ac9494b9a827cf3116fe72f66d41687d47ebc706bd6002668e0b1f9'
SOURCE_BYTES = 376680
SOURCE_MEMBERS = 250
CC65 = 'd8a486acdef93ea1ba432a6a35b96cf1b797bda5'
SDK_COMMIT = '2e6b578a6986005e29e01c10b94843fdb2a76f0a'
LIBC_COMMIT = '2fc32bc81b9f07f8d9525edea59bfbaf760c06d6'
LLVM_COMMIT = '4434dabb69916856b824f68a64b029c67175e532'

def record(raw):
    return {'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sdk-archive', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    here = Path(__file__).resolve().parent
    source = here / f'cc65-{CC65}-source.tar.gz'
    for path, expected in [(args.sdk_archive, SDK_SHA256), (source, SOURCE_SHA256)]:
        if record(path.read_bytes())['sha256'] != expected:
            raise SystemExit(f'Unexpected input hash: {path}')
    if source.stat().st_size != SOURCE_BYTES:
        raise SystemExit(f'Unexpected input size: {source}')
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    for archive in [args.sdk_archive, source]:
        with tarfile.open(archive) as stream:
            if archive == source and len(stream.getmembers()) != SOURCE_MEMBERS:
                raise SystemExit(f'Unexpected member count: {source}')
            stream.extractall(output, filter='data')
    sdk = output / 'wasi-sdk-31.0-x86_64-linux'
    tree = output / f'cc65-{CC65}'
    sysroot = sdk / 'share/wasi-sysroot'
    # Do not let host CFLAGS, MAKEFLAGS/-e, CPATH or compiler injection variables
    # silently alter the pinned command. Only standard host build utilities
    # are selected through PATH; compiler/archive/link paths are absolute.
    env = {'PATH': '/usr/bin:/bin', 'LC_ALL': 'C', 'TZ': 'UTC'}
    evidence = {
        'sdk': {'version': '31.0', 'archiveSha256': SDK_SHA256,
                'releaseUrl': 'https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-31',
                'sourceCommit': SDK_COMMIT, 'versionFile': (sdk/'VERSION').read_text(),
                'llvmCommit': LLVM_COMMIT, 'wasiLibcCommit': LIBC_COMMIT},
        'cc65': {'sourceCommit': CC65, 'archiveSha256': SOURCE_SHA256,
                 'archiveBytes': SOURCE_BYTES, 'archiveMembers': SOURCE_MEMBERS,
                 'archiveScope': 'compiler-only subset of the pinned commit',
                 'sourceModifications': 'none', 'buildId': 'Git d8a486acd'},
        'host': {'make': subprocess.check_output(['/usr/bin/make', '--version'], text=True).splitlines()[0],
                 'buildEnvironment': env},
        'toolFiles': {}, 'tools': {},
    }
    for name in ['bin/clang-22', 'bin/llvm-ar', 'bin/lld', 'bin/clang.cfg']:
        evidence['toolFiles'][name] = record((sdk/name).read_bytes())
    # Sequential target links keep maps separate; parallel compilation is safe.
    for tool in ['ca65', 'ld65']:
        mapfile = output / (tool + '.map')
        command = ['/usr/bin/make', '-C', str(tree/'src'), '-j4', tool,
                   f'CC={sdk}/bin/clang --sysroot={sysroot}', f'AR={sdk}/bin/llvm-ar',
                   'USER_CFLAGS=-O2 -D_WASI_EMULATED_GETPID',
                   f'LDFLAGS=-Wl,-z,stack-size=8388608 -Wl,--Map={mapfile} -Wl,--trace',
                   'LDLIBS=-lwasi-emulated-getpid', 'EXE_SUFFIX=.wasm', 'BUILD_ID=Git d8a486acd']
        result = subprocess.run(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        rawlog = result.stdout.decode()
        (output/(tool+'.build.log')).write_text(rawlog.replace(str(output), '$BUILD'))
        if result.returncode:
            raise SystemExit(f'{tool} failed; inspect its build log')
        rawmap = mapfile.read_text()
        mapfile.write_text(rawmap.replace(str(output), '$BUILD'))
        runtime = {}
        # LLD maps and --trace identify the SDK objects actually admitted by the link.
        pattern = re.escape(str(sdk)) + r'/[^\s():]+(?:\([^()]+\))?'
        for value in sorted(set(re.findall(pattern, rawmap + '\n' + rawlog))):
            if '.a(' in value:
                filename, member = value[:-1].split('(', 1)
                raw = subprocess.check_output([str(sdk/'bin/llvm-ar'), 'p', filename, member])
            else:
                filename, member = value, None
                if not Path(filename).is_file() or not filename.endswith(('.a', '.o')):
                    continue
                raw = Path(filename).read_bytes()
            relative = str(Path(filename).relative_to(sdk))
            key = relative + (f'({member})' if member else '')
            runtime[key] = record(raw)
        binary = (tree/'bin'/(tool+'.wasm')).read_bytes()
        (output/(tool+'.wasm')).write_bytes(binary)
        evidence['tools'][tool] = {'binary': record(binary), 'runtimeInputs': runtime,
                                   'command': [part.replace(str(output), '$BUILD') for part in command]}
    (output/'build.json').write_text(json.dumps(evidence, indent=2)+'\n')
    print(json.dumps({tool: evidence['tools'][tool]['binary'] for tool in evidence['tools']}, indent=2))

if __name__ == '__main__':
    main()
