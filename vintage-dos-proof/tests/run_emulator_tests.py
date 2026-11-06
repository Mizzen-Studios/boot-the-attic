#!/usr/bin/env python3
"""Run the real DOS program in an independently developed DOSBox emulator.

Python generates inputs and verifies DOS-created output files. It does not
interpret the machine code, implement DOS services, or fabricate output.
"""
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import datetime
import argparse

ROOT = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser()
parser.add_argument('--binary', type=Path, default=ROOT / 'build/PROOF.COM')
parser.add_argument('--banner', default='REAL 16-BIT DOS BUILD')
parser.add_argument('--label', default='baseline')
args = parser.parse_args()
local = ROOT / 'vendor/dosbox/usr/bin/dosbox'
emulator = local if local.exists() else shutil.which('dosbox')
if not emulator:
    raise SystemExit('BLOCKED: no DOSBox executable is available.')

run = Path(tempfile.mkdtemp(prefix='dosbox-', dir=ROOT / 'evidence'))
drive = run / 'drive'
drive.mkdir()
(run / 'home').mkdir()
shutil.copy2(args.binary, drive / 'PROOF.COM')
lines = ['@echo off']
for code in range(32, 127):
    stem = f'{code:02X}'
    (drive / f'I{stem}.TXT').write_bytes(bytes([code]))
    lines += [f'PROOF.COM < I{stem}.TXT > O{stem}.TXT',
              f'if errorlevel 1 echo FAIL-{stem} >> ERRORS.TXT']
lines += ['echo DOS-TESTS-FINISHED > DONE.TXT', 'exit']
(drive / 'RUN.BAT').write_bytes(('\r\n'.join(lines) + '\r\n').encode('ascii'))
config = run / 'dosbox.conf'
config.write_text('''[sdl]
fullscreen=false
output=surface
[dosbox]
machine=svga_s3
memsize=4
[cpu]
core=normal
cputype=386
cycles=fixed 3000
[mixer]
nosound=true
[midi]
mpu401=none
mididevice=none
[sblaster]
sbtype=none
[gus]
gus=false
[speaker]
pcspeaker=false
tandy=off
disney=false
[joystick]
joysticktype=none
[ipx]
ipx=false
''')
env = os.environ.copy()
env.update(SDL_VIDEODRIVER='dummy', SDL_AUDIODRIVER='dummy',
           HOME=str(run / 'home'), XDG_CONFIG_HOME=str(run / 'home'))
lib = ROOT / 'vendor/dosbox/usr/lib/x86_64-linux-gnu'
env['LD_LIBRARY_PATH'] = str(lib) + (':' + env['LD_LIBRARY_PATH'] if env.get('LD_LIBRARY_PATH') else '')
command = [str(emulator), '-conf', str(config), '-noconsole',
           '-c', f'mount c "{drive}"', '-c', 'c:', '-c', 'RUN.BAT', '-c', 'exit']
print('Executing genuine DOSBox:', emulator, flush=True)
start = datetime.datetime.now(datetime.timezone.utc).isoformat()
result = subprocess.run(command, env=env, capture_output=True, timeout=90)
(run / 'emulator-stdout.log').write_bytes(result.stdout)
(run / 'emulator-stderr.log').write_bytes(result.stderr)
summary = {
    'started_utc': start,
    'label': args.label,
    'input_binary': str(args.binary),
    'emulator': str(emulator),
    'emulator_returncode': result.returncode,
    'binary_sha256': hashlib.sha256((drive / 'PROOF.COM').read_bytes()).hexdigest(),
    'input_method': 'DOS shell file redirection into real DOS INT 21h/AH=01h',
    'output_method': 'Files written by DOSBox/DOS INT 21h through DOS shell redirection',
    'video_driver': 'SDL dummy (headless, no visual/keyboard UI assertion)',
    'results': [],
}
for code in range(32, 127):
    file = drive / f'O{code:02X}.TXT'
    output = file.read_bytes() if file.exists() else b''
    # DOSBox echoes AH=01h input to its console, not redirected stdout.
    expected = (
        b'\r\n' + args.banner.encode('ascii') + b'\r\n' +
        b'Source -> assembler -> PROOF.COM -> DOS\r\n'
        b'Type one printable character: ' +
        b'\r\nThe CPU calculated its ASCII code: 0x' + f'{code:02X}'.encode('ascii') +
        b'\r\nThis output comes from DOS INT 21h.\r\n'
    )
    summary['results'].append({'ascii': code, 'character': chr(code),
                               'expected_hex': f'0x{code:02X}',
                               'passed': output == expected,
                               'output_file': str(file.relative_to(ROOT)),
                               'output_bytes': len(output)})
summary['passed'] = (result.returncode == 0 and
                     (drive / 'DONE.TXT').exists() and
                     (not (drive / 'ERRORS.TXT').exists() or not (drive / 'ERRORS.TXT').read_bytes()) and
                     all(r['passed'] for r in summary['results']))
summary['total_cases'] = len(summary['results'])
summary['passed_cases'] = sum(r['passed'] for r in summary['results'])
(run / 'results.json').write_text(json.dumps(summary, indent=2) + '\n')
(ROOT / f'evidence/{args.label}-emulator-run.txt').write_text(str(run.relative_to(ROOT)) + '\n')
print(f"DOSBox process exit: {result.returncode}")
print(f"Passed {summary['passed_cases']}/{summary['total_cases']} complete-output comparisons")
print('Evidence:', run)
if not summary['passed']:
    print(result.stdout.decode(errors='replace')[-3000:])
    print(result.stderr.decode(errors='replace')[-3000:])
    first = next((r for r in summary['results'] if not r['passed']), None)
    if first:
        print('First failed output:', (ROOT / first['output_file']).read_bytes() if (ROOT / first['output_file']).exists() else 'MISSING')
    raise SystemExit(1)
print('PASS: all printable ASCII inputs were calculated correctly by the DOS program in DOSBox.')
