#!/usr/bin/env python3
"""HISTORICAL native-only development proof, not the browser product server.

Use serve.py for the browser-local workroom. This legacy service launches native
compiler/emulator processes and remains only for regression evidence.

Private local assembly workbench. Network containment, NOT a hostile-code sandbox.

Only use assembly you trust. DOSBox supports redirected batch output and bounded
live SDL framebuffer sessions. This adapter is assistant-authored, not Kiro-authored.
"""
from __future__ import annotations
import argparse
import hashlib
import hmac
import http.server
import json
import os
from pathlib import Path
import re
import resource
import runpy
import secrets
import signal
import subprocess
import sys
import tempfile
import threading
import time

from live_dos import LiveSession

ROOT = Path(__file__).resolve().parent
PROOF = ROOT.parent / 'vintage-dos-proof'
GUARD = ROOT.parent / 'kiroween-acp-bridge/offline_guard.py'
UI_RECEIPT = ROOT / 'artifacts/kiro-ui-authorship/receipt.json'
RECEIPT = ROOT.parent / 'kiroween-acp-bridge/evidence/development-receipt.json'
VENDORED_DOSBOX = PROOF / 'vendor/dosbox/usr/bin/dosbox'
SYSTEM_DOSBOX = Path('/usr/bin/dosbox')
VENDORED_LIB = PROOF / 'vendor/dosbox/usr/lib/x86_64-linux-gnu'
MAX_SOURCE = 32768
BUILD_LOCK = threading.Lock()
ARTIFACTS = {}  # bounded, process-private immutable bytes, never client-selected paths
ARTIFACT_LOCK = threading.Lock()
CONFIG = '''[sdl]
fullscreen=false
output=surface
[dosbox]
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
'''


def emulator_configuration():
    """Prefer the verified vendor layout; never search PATH or download binaries.

    An installed system DOSBox is deliberately not assigned a version number.
    A present but broken vendor executable fails closed, without fallback.
    """
    if VENDORED_DOSBOX.exists():
        return VENDORED_DOSBOX, 'DOSBox 0.74-3', VENDORED_LIB
    if SYSTEM_DOSBOX.exists():
        return SYSTEM_DOSBOX, 'DOSBox', None
    return SYSTEM_DOSBOX, 'DOSBox (not installed)', None


def validate(source, input_char):
    if not isinstance(source, str) or not source or len(source.encode('utf-8')) > MAX_SOURCE:
        raise ValueError('Source must be nonempty and at most 32 KiB.')
    if not isinstance(input_char, str) or len(input_char) != 1 or not 32 <= ord(input_char) <= 126:
        raise ValueError('Input must be exactly one printable ASCII character.')
    if any(ord(c) > 126 or (ord(c) < 32 and c not in '\r\n\t') for c in source):
        raise ValueError('Source must be printable ASCII, tabs and line breaks.')
    # Tokenize strings before comments so comment markers in .ascii stay data.
    token = re.compile(r'"(?:[^"\\\n]|\\[^\n])*"|/\*[\s\S]*?\*/|\#[^\n]*')
    def scrub(m):
        s = m.group()
        return '"STRING"' if s.startswith('"') else '\n' * s.count('\n')
    clean = token.sub(scrub, source)
    if '/*' in clean or '*/' in clean or '\\' in clean or ';' in clean or '=' in clean:
        raise ValueError('Unterminated comments, continuations, macros and statement separators are not supported.')
    lines = [x.strip() for x in clean.splitlines() if x.strip()]
    if lines.count('.code16') != 1 or lines.count('.arch i8086') != 1 or set(lines[:2]) != {'.code16', '.arch i8086'}:
        raise ValueError('Source must begin with exactly one .code16 and one .arch i8086 directive.')
    for line in lines:
        if line.startswith('.'):
            if line in ('.code16', '.arch i8086', '.section .text', '.global _start'):
                continue
            if re.fullmatch(r'\.ascii\s+"STRING"(?:\s*,\s*"STRING")*', line):
                continue
            if re.fullmatch(r'\.(byte|word)\s+(?:0x[0-9a-fA-F]+|[0-9]+)(?:\s*,\s*(?:0x[0-9a-fA-F]+|[0-9]+))*', line):
                continue
            raise ValueError('Unsupported assembler directive. Includes, macros and host-file directives are forbidden.')
        if '.' in line or '"' in line:
            raise ValueError('Only plain instructions and labels are supported outside approved directives.')


def worker(phase, folder):
    """Fresh isolated process loads existing guard before any compiler/emulator."""
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_CPU, (3, 3))
    resource.setrlimit(resource.RLIMIT_FSIZE, (1048576, 1048576))
    resource.setrlimit(resource.RLIMIT_AS, (536870912, 536870912))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))
    runpy.run_path(str(GUARD))['restrict_network']()
    commands = {
        'assemble': ['/usr/bin/as', '--32', '-o', 'PROGRAM.o', 'PROGRAM.S'],
        'link': ['/usr/bin/ld', '-m', 'elf_i386', '-T', 'com.ld', '-o', 'PROGRAM.COM', 'PROGRAM.o'],
        'run': [str(emulator_configuration()[0]), '-conf', 'dosbox.conf', '-noconsole',
                '-c', f'mount c "{folder}/drive"', '-c', 'config -securemode', '-c', 'c:', '-c', 'RUN.BAT', '-c', 'exit'],
    }
    os.execve(commands[phase][0], commands[phase], dict(os.environ))


def execute(phase, folder):
    env = {'PATH': '/usr/bin:/bin', 'LANG': 'C', 'LC_ALL': 'C',
           'HOME': str(folder / 'home'), 'XDG_CONFIG_HOME': str(folder / 'home'),
           'SDL_VIDEODRIVER': 'dummy', 'SDL_AUDIODRIVER': 'dummy'}
    if phase == 'run' and emulator_configuration()[2] is not None:
        env['LD_LIBRARY_PATH'] = str(emulator_configuration()[2])
    # File-backed diagnostics avoid unbounded PIPE buffering for malformed input.
    with tempfile.TemporaryFile() as log:
        process = subprocess.Popen([sys.executable, str(ROOT / 'server.py'), '--worker', phase, str(folder)],
                                   cwd=folder, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                   close_fds=True, start_new_session=True)
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            raise RuntimeError(f'{phase}: execution timed out (5 second limit).') from None
        log.seek(0)
        diagnostic = log.read(32768).decode('utf-8', 'replace').replace(str(folder), '<private-build>')
        if process.returncode:
            raise RuntimeError(f'{phase} exited with status {process.returncode}:\n{diagnostic}')
        return diagnostic


def build(source, input_char="A", compile_only=False):
    validate(source, input_char)
    start = time.monotonic()
    build_id = secrets.token_hex(16)
    result = {'ok': False, 'output': '', 'diagnostics': '', 'binary': {'sha256': '', 'bytes': 0},
              'buildId': build_id, 'sourceSha256': hashlib.sha256(source.encode()).hexdigest(),
              'engine': emulator_configuration()[1], 'elapsedMs': 0}
    with tempfile.TemporaryDirectory(prefix='dos-workbench-') as name:
        folder = Path(name)
        (folder / 'home').mkdir(mode=0o700)
        drive = folder / 'drive'
        drive.mkdir(mode=0o700)
        (folder / 'PROGRAM.S').write_text(source)
        (folder / 'com.ld').write_bytes((PROOF / 'src/com.ld').read_bytes())
        try:
            execute('assemble', folder)
            execute('link', folder)
            binary = (folder / 'PROGRAM.COM').read_bytes()
            if not 0 < len(binary) <= 65280:
                raise RuntimeError('Linked binary must be 1–65280 bytes for a DOS .COM program.')
            result['binary'] = {'sha256': hashlib.sha256(binary).hexdigest(), 'bytes': len(binary)}
            with ARTIFACT_LOCK:
                if len(ARTIFACTS) >= 32:
                    del ARTIFACTS[next(iter(ARTIFACTS))]
                ARTIFACTS[build_id] = binary
            if compile_only:
                result.update(ok=True, diagnostics='Real 8086 DOS .COM compiled; not executed.',
                              elapsedMs=round((time.monotonic() - start) * 1000))
                return result
            (drive / 'PROGRAM.COM').write_bytes(binary)
            (drive / 'INPUT.TXT').write_bytes(input_char.encode('ascii'))
            (drive / 'RUN.BAT').write_bytes(b'@echo off\r\nPROGRAM.COM < INPUT.TXT > OUTPUT.TXT\r\nif errorlevel 1 echo FAILED > ERROR.TXT\r\necho DONE > DONE.TXT\r\nexit\r\n')
            (folder / 'dosbox.conf').write_text(CONFIG)
            execute('run', folder)
            if not (drive / 'DONE.TXT').is_file():
                raise RuntimeError('DOS batch did not reach its completion marker.')
            if (drive / 'ERROR.TXT').exists() and (drive / 'ERROR.TXT').stat().st_size:
                raise RuntimeError('DOS program returned a nonzero exit status.')
            result['output'] = (drive / 'OUTPUT.TXT').read_bytes().decode('cp437')
            result['ok'] = True
            result['diagnostics'] = 'Real DOSBox run completed. Output captured through DOS shell redirection; headless, not live video.'
        except (RuntimeError, OSError) as exc:
            result['diagnostics'] = str(exc).replace(str(folder), '<private-build>')
    result['elapsedMs'] = round((time.monotonic() - start) * 1000)
    return result


def receipt():
    result = json.loads(RECEIPT.read_text())
    scope = 'Historical Kiro bridge-policy development only; not this backend or current entitlement.'
    try:
        candidate = json.loads(UI_RECEIPT.read_text())
        required = {'engine', 'modelRequests', 'freeCreditsAfter', 'observedCreditDelta', 'authoredFiles'}
        if (isinstance(candidate, dict) and required <= candidate.keys()
                and not candidate.get('error') and isinstance(candidate['authoredFiles'], dict)
                and candidate['authoredFiles']):
            result = candidate
            scope = 'Recorded Kiro frontend authorship only; backend is assistant-authored. Credit observation is historical, not current entitlement.'
    except (FileNotFoundError, ValueError):
        pass
    result.update(historical=True, scope=scope, currentEntitlementVerified=False, backendAuthor='assistant')
    return result


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def __init__(self, address, token):
        if address[0] != '127.0.0.1':
            raise ValueError('Only 127.0.0.1 binding is supported.')
        self.token = token
        self.live_lock = threading.RLock()
        self.live = None
        self.live_id = None
        self.closing = False
        super().__init__(address, Handler)

    def server_close(self):
        with self.live_lock:
            self.closing = True
            if self.live is not None:
                self.live.dispose('server shutdown')
        super().server_close()

    def live_status(self):
        with self.live_lock:
            return {'sessionId': self.live_id,
                    'status': self.live.status() if self.live else None}


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = 'LocalWorkbench/1'

    def log_message(self, *_):
        pass  # Do not log paths, bearer tokens, source, or input.

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def reply(self, code, body, content_type='application/json'):
        data = json.dumps(body).encode() if content_type == 'application/json' else body
        self.send_response(code)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(data)

    def gate(self):
        expected = f'127.0.0.1:{self.server.server_port}'
        if self.headers.get_all('Host') != [expected]:
            self.reply(403, {'error': 'Invalid Host.'})
            return False
        origins = self.headers.get_all('Origin')
        if origins is not None and origins != [f'http://{expected}']:
            self.reply(403, {'error': 'Invalid Origin.'})
            return False
        if self.path.startswith('/api/'):
            auth = self.headers.get_all('Authorization')
            if not auth or len(auth) != 1 or not auth[0].isascii() or not hmac.compare_digest(auth[0], 'Bearer ' + self.server.token):
                self.reply(401, {'error': 'Bearer token required.'})
                return False
        return True

    def do_GET(self):
        if not self.gate():
            return
        if self.path == '/api/bootstrap':
            self.reply(200, {'source': (PROOF / 'src/PROOF.S').read_text(),
                            'status': {'runtime': emulator_configuration()[1], 'target': '8086 DOS .COM', 'liveKiro': False},
                            'receipt': receipt(), 'initialOutput': 'No build output is loaded. Build & Run executes real DOSBox headlessly.'})
        elif self.path == '/api/live/status':
            self.reply(200, self.server.live_status())
        elif self.path == '/api/live/frame':
            with self.server.live_lock:
                try:
                    if self.server.live is None:
                        raise RuntimeError('No live session.')
                    self.reply(200, self.server.live.frame(), 'image/bmp')
                except (RuntimeError, OSError) as exc:
                    self.reply(409, {'error': str(exc)})
        elif self.path == '/api/receipt':
            self.reply(200, receipt())
        elif re.fullmatch(r'/api/download/[0-9a-f]{32}', self.path):
            with ARTIFACT_LOCK:
                binary = ARTIFACTS.get(self.path.rsplit('/', 1)[-1])
            if binary is None:
                self.reply(404, {'error': 'Unknown or expired build ID.'})
            else:
                self.reply(200, binary, 'application/octet-stream')
        elif self.path in ('/', '/app.js', '/style.css', '/room.html', '/room.css', '/room.js',
                            '/project-state.js', '/room-controller.js', '/room-scene.js', '/vendor/three.module.js', '/vendor/three.core.js',
                            '/vendor/three.LICENSE.txt'):
            path, mime = {'/': ('index.html', 'text/html; charset=utf-8'), '/app.js': ('app.js', 'text/javascript; charset=utf-8'),
                          '/style.css': ('style.css', 'text/css; charset=utf-8'),
                          '/room.html': ('room.html', 'text/html; charset=utf-8'),
                          '/room.css': ('room.css', 'text/css; charset=utf-8'),
                          '/room.js': ('room.js', 'text/javascript; charset=utf-8'),
                          '/project-state.js': ('project-state.js', 'text/javascript; charset=utf-8'),
                          '/room-controller.js': ('room-controller.js', 'text/javascript; charset=utf-8'),
                          '/room-scene.js': ('room-scene.js', 'text/javascript; charset=utf-8'),
                          '/vendor/three.module.js': ('vendor/three.module.js', 'text/javascript; charset=utf-8'),
                          '/vendor/three.core.js': ('vendor/three.core.js', 'text/javascript; charset=utf-8'),
                          '/vendor/three.LICENSE.txt': ('vendor/three.LICENSE.txt', 'text/plain; charset=utf-8')}[self.path]
            try:
                base = ROOT / 'legacy' if self.path in ('/', '/app.js', '/style.css') else ROOT / 'src'
                self.reply(200, (base / path).read_bytes(), mime)
            except FileNotFoundError:
                self.reply(404, {'error': 'UI file is not available.'})
        else:
            self.reply(404, {'error': 'Unknown route.'})

    def do_POST(self):
        if not self.gate():
            return
        if self.path not in ('/api/build', '/api/compile', '/api/live/start',
                              '/api/live/key', '/api/live/pause', '/api/live/stop'):
            self.reply(404, {'error': 'Unknown route.'})
            return
        try:
            lengths = self.headers.get_all('Content-Length')
            if self.headers.get('Transfer-Encoding') or not lengths or len(lengths) != 1:
                raise ValueError('A single Content-Length is required.')
            size = int(lengths[0])
            if not 0 < size <= 200000 or self.headers.get('Content-Type') != 'application/json':
                raise ValueError('Expected bounded application/json body.')
            payload = json.loads(self.rfile.read(size))
            fields = {'/api/build': {'source', 'input'}, '/api/compile': {'source'},
                      '/api/live/start': {'source'}, '/api/live/key': {'sessionId', 'key', 'down'},
                      '/api/live/pause': {'sessionId', 'paused'}, '/api/live/stop': {'sessionId'}}
            if not isinstance(payload, dict) or set(payload) != fields[self.path]:
                raise ValueError('Unexpected request fields.')
            if 'source' in payload:
                validate(payload['source'], payload.get('input', 'A'))
            else:
                if not isinstance(payload['sessionId'], str):
                    raise ValueError('sessionId must be a string.')
                if self.path == '/api/live/pause' and not isinstance(payload['paused'], bool):
                    raise ValueError('paused must be boolean.')
                if self.path == '/api/live/key' and (not isinstance(payload['key'], str)
                                                    or not isinstance(payload['down'], bool)):
                    raise ValueError('Invalid keyboard event.')
        except (ValueError, UnicodeError) as exc:
            self.reply(400, {'error': str(exc)})
            return
        if self.path in ('/api/live/key', '/api/live/pause', '/api/live/stop'):
            with self.server.live_lock:
                if self.server.live is None or payload['sessionId'] != self.server.live_id:
                    self.reply(409, {'error': 'Unknown or stale session ID.'})
                    return
                try:
                    if self.path.endswith('/key'):
                        self.server.live.key(payload['key'], payload['down'])
                    elif self.path.endswith('/pause'):
                        self.server.live.pause(payload['paused'])
                    else:
                        self.server.live.dispose()
                    self.reply(200, dict(ok=True, **self.server.live_status()))
                except ValueError as exc:
                    self.reply(400, {'error': str(exc)})
                except (RuntimeError, OSError) as exc:
                    self.reply(409, {'error': str(exc)})
            return
        if not BUILD_LOCK.acquire(blocking=False):
            self.reply(409, {'error': 'Another build is running.'})
            return
        try:
            if self.path == '/api/live/start':
                with self.server.live_lock:
                    if self.server.closing or (self.server.live and self.server.live.status()['active']):
                        self.reply(409, {'error': 'Stop the current live session before starting another.'})
                        return
                    result = build(payload['source'], compile_only=True)
                    if not result['ok']:
                        self.reply(200, {'ok': False, 'build': result, **self.server.live_status()})
                        return
                    with ARTIFACT_LOCK:
                        binary = ARTIFACTS[result['buildId']]
                    try:
                        if self.server.live:
                            self.server.live.dispose()
                        emulator, _, library = emulator_configuration()
                        self.server.live = LiveSession(binary, emulator, library, GUARD, CONFIG)
                        self.server.live_id = secrets.token_hex(16)
                        self.reply(200, dict(ok=True, build=result, **self.server.live_status()))
                    except (RuntimeError, OSError, subprocess.SubprocessError) as exc:
                        self.reply(500, {'ok': False, 'build': result, 'error': str(exc)})
            else:
                self.reply(200, build(payload['source'], payload.get('input', 'A'),
                                      compile_only=self.path == '/api/compile'))
        finally:
            BUILD_LOCK.release()


def main():
    if len(sys.argv) == 4 and sys.argv[1] == '--worker':
        try:
            worker(sys.argv[2], sys.argv[3])
        except Exception as exc:
            print(f'Offline worker failed: {exc}', file=sys.stderr)
            return 70
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    os.umask(0o077)
    token = secrets.token_urlsafe(32)
    with Server(('127.0.0.1', args.port), token) as server:
        # Bind first: a second startup must not replace a running server's token.
        token_path = ROOT / '.connection-token'
        temporary = ROOT / ('.token-' + secrets.token_hex(8))
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w') as stream:
            stream.write(token + '\n')
        os.replace(temporary, token_path)
        identity = token_path.lstat()
        def stop(signum, frame):
            raise KeyboardInterrupt
        signal.signal(signal.SIGTERM, stop)
        signal.signal(signal.SIGINT, stop)  # Override a launcher's inherited SIG_IGN too.
        try:
            print(f'Local workbench: http://127.0.0.1:{server.server_port}', flush=True)
            print(f'Paste the token from {token_path} into the connection field. Trusted source only; not a hostile-code sandbox.', flush=True)
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            try:
                current = token_path.lstat()
                if (current.st_dev, current.st_ino) == (identity.st_dev, identity.st_ino):
                    token_path.unlink()
            except FileNotFoundError:
                pass
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
