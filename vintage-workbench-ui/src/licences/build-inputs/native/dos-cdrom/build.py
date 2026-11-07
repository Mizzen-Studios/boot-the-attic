#!/usr/bin/env python3
"""Rebuild the independently licensed DOS CD-ROM programs using NASM 2.16.03."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
VENDOR = ROOT / 'src/vendor/dos-cdrom'

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--nasm', required=True, help='Path to NASM 2.16.03 host executable')
    parser.add_argument('--output', required=True, type=Path, help='Build destination, outside checked-in vendor inputs')
    args = parser.parse_args()
    nasm = str(Path(args.nasm).resolve())
    version = subprocess.check_output([nasm, '-v'], text=True).strip()
    if not version.startswith('NASM version 2.16.03 '):
        raise SystemExit(f'Expected NASM 2.16.03, found {version}')
    manifest = json.loads((VENDOR / 'manifest.json').read_text())
    for filename, expected in manifest['files'].items():
        path = VENDOR / filename
        if len(path.read_bytes()) != expected['bytes'] or digest(path) != expected['sha256']:
            raise SystemExit(f'Input mismatch: {filename}')
    out = args.output.resolve()
    if out == VENDOR or VENDOR in out.parents:
        raise SystemExit('Output must not overwrite vendored inputs')
    out.mkdir(parents=True, exist_ok=True)
    jobs = [('gcdrom', 'XCDROM.ASM', 'GCDSTOCK.SYS'), ('shsucdx', 'shsucdx.nsm', 'SHSUCDX.COM')]
    if (VENDOR / 'sources/gcdrom-v86/XCDROM.ASM').is_file():
        jobs.append(('gcdrom-v86', 'XCDROM.ASM', 'GCDROM.SYS'))
    results = {}
    with tempfile.TemporaryDirectory(prefix='dos-cdrom-build-') as temp:
        for directory, source, binary in jobs:
            work = Path(temp) / directory
            shutil.copytree(VENDOR / 'sources' / directory, work)
            if directory.startswith('gcdrom'):
                # DOS is case-insensitive; preserve source bytes, create the include alias.
                shutil.copyfile(work / 'XCDMSGS.ENG', work / 'xcdmsgs.eng')
            command = [nasm, '-f', 'bin', '-O9', '-o', str(out / binary), source]
            run = subprocess.run(command, cwd=work, capture_output=True, text=True)
            (out / (binary + '.log')).write_text(run.stdout + run.stderr)
            if run.returncode:
                raise SystemExit(f'{binary} failed; see {out / (binary + ".log")}')
            actual = digest(out / binary)
            expected = manifest['files'][binary]['sha256']
            if actual != expected:
                raise SystemExit(f'{binary} differs: expected {expected}, got {actual}')
            results[binary] = {'sha256': actual, 'bytes': (out / binary).stat().st_size, 'reproduced': True}
    (out / 'build-report.json').write_text(json.dumps({'nasm': version, 'outputs': results}, indent=2) + '\n')
    print(json.dumps(results, indent=2))

if __name__ == '__main__':
    main()
