"""VM-internal Kiro worker. Never run on a host or a shared container.

The deployment's reviewed VM/mount/network policy is the isolation boundary;
this module cannot establish or attest that boundary. A root-owned per-VM gate
is required, but is not a substitute for provider-side enforcement. No listener
is exposed beyond a mode-0600 Unix socket. Only `serve` and `request` are CLI
entries. The caller cannot supply paths, executable names or environment.
"""
from __future__ import annotations
import json
import math
import os
from pathlib import Path
import shutil
import select
import signal
import socket
import stat
import subprocess
import sys
import threading
import time

from bridge import BridgeError
from private_kiro import (ACP, AGENT, ERROR_GUIDANCE, MAX_OUTPUT, PrivateKiro,
                          device_details, directory, invalid_constant,
                          private_file, read_private_file, strict_object)

CLI = Path('/opt/kiro/bin/kiro-cli')
PROFILE = Path('/profile')
SOCKET_DIR = Path('/run/second-life')
SOCKET = SOCKET_DIR / 'runtime.sock'
GATE = Path('/etc/second-life/isolated-vm.json')
MAX_REQUEST = 150000
MAX_RESPONSE = 1_300_000
MAX_LIFETIME = 900
ACP_COMMAND = ['acp', '--agent-engine', 'v3', '--auth-method', 'cli']
LOGIN_COMMAND = ['login', '--license', 'free', '--use-device-flow']
REQUIRED_GATE = {
    'schema': 'second-life-isolated-vm-v1',
    'isolation': 'dedicated-provider-vm',
    'freshPerSession': True,
    'hostMounts': False,
    'hostCredentials': False,
    'metadataAccess': False,
    'inboundNetwork': False,
    'egressPolicyReviewed': True,
    'destroyOnExpiry': True,
}


def decode(data, limit):
    if not isinstance(data, bytes) or len(data) > limit:
        raise BridgeError('invalid_request', 400)
    try:
        value = json.loads(data.decode('utf-8'), object_pairs_hook=strict_object,
                           parse_constant=invalid_constant)
        if not isinstance(value, dict):
            raise ValueError()
        return value
    except (ValueError, UnicodeError, RecursionError):
        raise BridgeError('invalid_request', 400) from None


def encode(value):
    raw = json.dumps(value, ensure_ascii=True, allow_nan=False,
                     separators=(',', ':')).encode('ascii') + b'\n'
    if len(raw) > MAX_RESPONSE:
        raise BridgeError('response_limit', 502)
    return raw


class RequestDeadline:
    """Both clocks must remain before the host's deadline. Never extend it."""
    def __init__(self, expires, *, wall=time.time, clock=time.monotonic):
        now = wall()
        if type(expires) is not int or expires > (now + 45) * 1000:
            raise BridgeError('invalid_request', 400)
        self.wall, self.clock = wall, clock
        self.expires = expires / 1000
        self.monotonic_end = clock() + (self.expires - now)
        self.check()

    def remaining(self):
        return min(self.expires - self.wall(), self.monotonic_end - self.clock())

    def check(self):
        if self.remaining() <= 0:
            raise BridgeError('request_expired', 408)


class HostedACP(ACP):
    """Retain ACP validation and tool denial, add a deadline at every write."""
    def __init__(self, profile):
        self.profile = profile
        super().__init__(profile)

    def request(self, method, params, timeout=25):
        deadline = self.profile.operation_deadline
        deadline.check()
        return super().request(method, params, timeout=min(timeout, deadline.remaining()))

    def send(self, value):
        # ACP.request calls this after each credit preflight and for permission
        # denials. Check again immediately before each write, including retries.
        deadline = self.profile.operation_deadline
        deadline.check()
        encoded = (json.dumps(value) + '\n').encode()
        if len(encoded) > 200000:
            raise BridgeError('outbound_limit', 400)
        write_end = time.monotonic() + 2
        while encoded:
            deadline.check()
            if self.closed:
                raise BridgeError('cancelled', 409)
            if time.monotonic() >= write_end:
                raise BridgeError('agent_write_timeout', 504)
            if select.select([], [self.proc.stdin], [], min(.1, deadline.remaining()))[1]:
                deadline.check()
                try:
                    encoded = encoded[os.write(self.proc.stdin.fileno(), encoded):]
                except BlockingIOError:
                    pass


def hosted_adapter(profile):
    return PrivateKiro(profile, factory=HostedACP)


def verify_gate(path=GATE, now=None):
    """Trusted provisioning assertion, not a caller-supplied enable switch."""
    if any(p.is_symlink() for p in (path, *path.parents)):
        raise BridgeError('deployment_gate_required', 503)
    try:
        for parent in path.parents:
            info = parent.stat()
            if info.st_uid != 0 or info.st_mode & 0o022:
                raise ValueError()
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, 'rb') as stream:
            info = os.fstat(stream.fileno())
            if (not stat.S_ISREG(info.st_mode) or info.st_uid != 0
                    or info.st_mode & 0o022 or info.st_nlink != 1 or info.st_size > 4096):
                raise ValueError()
            gate = decode(stream.read(4097), 4096)
        if set(gate) != set(REQUIRED_GATE) | {'expiresAt', 'reviewId', 'vmId'}:
            raise ValueError()
        for key, expected in REQUIRED_GATE.items():
            if type(gate[key]) is not type(expected) or gate[key] != expected:
                raise ValueError()
        if any(not isinstance(gate[key], str) or not 1 <= len(gate[key]) <= 128
               or not all(c.isalnum() or c in '-_.' for c in gate[key])
               for key in ('reviewId', 'vmId')):
            raise ValueError()
        now = time.time() if now is None else now
        expires = gate['expiresAt']
        if type(expires) is not int or not now < expires <= now + MAX_LIFETIME:
            raise ValueError()
        return expires - now
    except (OSError, ValueError, BridgeError):
        raise BridgeError('deployment_gate_required', 503) from None


class VMProfile:
    """Fresh disposable profile; never adopts an existing path or login."""
    def __init__(self, root=PROFILE):
        self.root = root
        self.closed = False
        if any(p.is_symlink() for p in (root, *root.parents)):
            raise BridgeError('profile_rejected', 503)
        root.mkdir(mode=0o700, exist_ok=False)
        try:
            for name in ('home', 'runtime', 'tmp', 'xdg-runtime', 'workspace',
                         'workspace/.kiro', 'workspace/.kiro/agents'):
                (root / name).mkdir(mode=0o700)
            self.agent_path = root / 'workspace/.kiro/agents/second-life-text.json'
            private_file(self.agent_path, json.dumps(AGENT, sort_keys=True))
        except Exception:
            shutil.rmtree(root)
            raise

    def environment(self):
        r = self.root
        return {'HOME': str(r / 'home'), 'KIRO_HOME': str(r / 'home/.kiro'),
                'KIRO_RUNTIME_DIR': str(r / 'runtime'), 'TMPDIR': str(r / 'tmp'),
                'XDG_RUNTIME_DIR': str(r / 'xdg-runtime'),
                'XDG_CONFIG_HOME': str(r / 'home/.config'),
                'XDG_DATA_HOME': str(r / 'home/.local/share'),
                'XDG_CACHE_HOME': str(r / 'home/.cache'),
                'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', 'TERM': 'dumb', 'NO_COLOR': '1'}

    def spawn(self, args, *, login=False):
        if self.closed or args != (LOGIN_COMMAND if login else ACP_COMMAND):
            raise BridgeError('command_not_allowed', 403)
        # A mutable CLI or parent directory invalidates the deployment image.
        for path in (CLI, *CLI.parents):
            info = path.lstat()
            if stat.S_ISLNK(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
                raise BridgeError('installed_cli_required', 503)
        if not CLI.is_file() or not os.access(CLI, os.X_OK):
            raise BridgeError('installed_cli_required', 503)
        for name in ('', 'home', 'runtime', 'tmp', 'xdg-runtime', 'workspace',
                     'workspace/.kiro', 'workspace/.kiro/agents'):
            directory(self.root / name)
        expected = json.dumps(AGENT, sort_keys=True)
        if read_private_file(self.agent_path, len(expected)) != expected:
            raise BridgeError('agent_configuration_changed', 503)
        if hasattr(self, 'operation_deadline'):
            self.operation_deadline.check()
        return subprocess.Popen([str(CLI), *args], env=self.environment(),
            cwd=self.root / 'workspace', stdin=subprocess.DEVNULL if login else subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT if login else subprocess.DEVNULL,
            close_fds=True, start_new_session=True, bufsize=0, umask=0o077)

    def close(self):
        self.closed = True
        shutil.rmtree(self.root)


STATES = {'disconnected', 'connecting', 'ready', 'checking_credits', 'responding',
          'disconnecting', 'disconnected_after_error', 'cleanup_unconfirmed'}
LOGIN_STATES = {'not_started', 'starting', 'awaiting_browser', 'completed_not_verified',
                'failed', 'expired', 'cleanup_unconfirmed', 'account_verified_by_free_usage',
                'not_checked_saved_login_preserved'}


def status_view(raw):
    result = {'state': raw.get('state') if raw.get('state') in STATES else 'unavailable',
              'login': {'state': 'unavailable'}, 'freeCredits': None,
              'isolation': 'dedicated-provider-vm', 'liveCliIntegrationVerified': False}
    login = raw.get('login', {})
    if isinstance(login, dict) and login.get('state') in LOGIN_STATES:
        result['login']['state'] = login['state']
        if login['state'] == 'awaiting_browser':
            # Revalidate a fixed official device URL; never export token material.
            detail = device_details(str(login.get('url', '')) + ' ' + str(login.get('code', '')))
            if detail:
                result['login'].update(detail)
    credits = raw.get('freeCredits')
    if type(credits) in (int, float) and math.isfinite(credits) and 0 <= credits <= 1e9:
        result['freeCredits'] = credits
    for key in ('promptsThisLaunch', 'promptLimit'):
        if type(raw.get(key)) is int and 0 <= raw[key] <= 1000:
            result[key] = raw[key]
    return result


def failure(error):
    code = error.code if isinstance(error, BridgeError) else 'worker_failed'
    allowed = set(ERROR_GUIDANCE) | {'invalid_request', 'worker_expired', 'response_limit',
        'deployment_gate_required', 'connect_first', 'request_already_attempted',
        'prompt_limit_reached', 'explicit_text_sharing_required', 'invalid_prompt',
        'invalid_request_id', 'operation_in_progress', 'request_expired'}
    return {'ok': False, 'error': code if code in allowed else 'worker_failed'}


class Runtime:
    def __init__(self, profile, lifetime, *, adapter_factory=hosted_adapter, clock=time.monotonic, wall=time.time):
        self.profile = profile
        self.adapter = adapter_factory(profile)
        self.clock = clock
        self.wall = wall
        self.deadline = clock() + min(lifetime, MAX_LIFETIME)
        self.closed = False
        self.cleanup_lock = threading.Lock()

    def handle(self, request):
        timer = None
        deadline = None
        try:
            if self.closed or self.clock() >= self.deadline:
                self.close()
                raise BridgeError('worker_expired', 410)
            if not isinstance(request, dict) or request.get('op') not in (
                    'status', 'login', 'connect', 'prompt', 'disconnect', 'close'):
                raise BridgeError('invalid_request', 400)
            op = request['op']
            if set(request) != ({'op', 'body', 'expiresAt'} if op == 'prompt'
                                else {'op', 'expiresAt'}):
                raise BridgeError('invalid_request', 400)
            deadline = RequestDeadline(request['expiresAt'], wall=self.wall, clock=self.clock)
            self.profile.operation_deadline = deadline
            def expire():
                try:
                    self.close()
                except Exception:
                    pass  # Closed terminally; provider must destroy the VM.
            timer = threading.Timer(deadline.remaining(), expire)
            timer.daemon = True
            timer.start()
            deadline.check()
            if op == 'close':
                self.close()
                result = {'closed': True}
            else:
                methods = {'status': self.adapter.status, 'login': self.adapter.start_login,
                           'connect': self.adapter.connect, 'disconnect': self.adapter.disconnect}
                if op != 'prompt':
                    result = {'status': status_view(methods[op]())}
                else:
                    raw = self.adapter.prompt(request['body'])
                    answer = raw.get('text')
                    if not isinstance(answer, str) or len(answer) > MAX_OUTPUT:
                        raise BridgeError('response_limit', 502)
                    result = {'text': answer, 'status': status_view(raw.get('status', {}))}
                    if 'notice' in raw:
                        result['notice'] = 'Further chat is blocked because the post-response free-credit check failed. Do not resend this message.'
            deadline.check()  # A late completion is never returned as success.
            if self.closed and op != 'close':
                raise BridgeError('request_expired', 408)
            return {'ok': True, 'result': result}
        except Exception as error:
            if (isinstance(error, BridgeError) and error.code == 'request_expired'
                    or deadline is not None and deadline.remaining() <= 0):
                try:
                    self.close()
                except Exception:
                    pass
                error = BridgeError('request_expired', 408)
            return failure(error)
        finally:
            if timer:
                timer.cancel()

    def close(self):
        with self.cleanup_lock:
            if self.closed:
                return
            self.closed = True
            # Never erase files while worker termination is unconfirmed. Provider
            # must destroy the whole VM even if this cleanup raises.
            self.adapter.shutdown()
            self.profile.close()


def receive(sock, limit):
    chunks = bytearray()
    while True:
        data = sock.recv(min(65536, limit + 1 - len(chunks)))
        if not data:
            return decode(bytes(chunks), limit)
        chunks.extend(data)
        if len(chunks) > limit:
            raise BridgeError('invalid_request', 400)


def serve():
    lifetime = verify_gate()
    profile = VMProfile()
    runtime = Runtime(profile, lifetime)
    stop = threading.Event()
    def expire():
        stop.set()
        try:
            runtime.close()
        except Exception:
            pass  # Provider destruction is mandatory, including cleanup failure.
    # Signals request lifecycle cleanup off the main thread, since it may hold
    # the adapter's operation lock while waiting for ACP.
    previous_handlers = {}
    def stop_signal(_signum, _frame):
        stop.set()
        threading.Thread(target=expire, daemon=True).start()
    for signum in (signal.SIGTERM, signal.SIGINT):
        previous_handlers[signum] = signal.signal(signum, stop_signal)
    timer = threading.Timer(lifetime, expire)
    timer.daemon = True
    timer.start()
    listener = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    bound = False
    try:
        SOCKET_DIR.mkdir(mode=0o700, exist_ok=True)
        directory(SOCKET_DIR)
        listener.bind(str(SOCKET))  # Existing socket is never silently replaced.
        bound = True
        os.chmod(SOCKET, 0o600)
        listener.listen(4)
        listener.settimeout(.25)
        while not stop.is_set() and not runtime.closed:
            try:
                conn, _ = listener.accept()
            except socket.timeout:
                continue
            with conn:
                conn.settimeout(3)
                try:
                    result = runtime.handle(receive(conn, MAX_REQUEST))
                    conn.sendall(encode(result))
                except Exception as error:
                    try:
                        conn.sendall(encode(failure(error)))
                    except OSError:
                        pass
    finally:
        timer.cancel()
        for signum, handler in previous_handlers.items():
            signal.signal(signum, handler)
        listener.close()
        if bound:
            SOCKET.unlink(missing_ok=True)
        runtime.close()


def request():
    # Includes stdin EOF, socket exchange and output preparation. A relay that
    # never closes stdin cannot leave a future executable request behind.
    def alarm_expired(_signum, _frame):
        raise BridgeError('request_expired', 408)
    previous = signal.signal(signal.SIGALRM, alarm_expired)
    signal.setitimer(signal.ITIMER_REAL, 45)
    try:
        data = sys.stdin.buffer.read(MAX_REQUEST + 1)
        body = decode(data, MAX_REQUEST)
        deadline = RequestDeadline(body.get('expiresAt'))
        signal.setitimer(signal.ITIMER_REAL, deadline.remaining())
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as conn:
            conn.settimeout(deadline.remaining())
            conn.connect(str(SOCKET))
            deadline.check()
            conn.sendall(data)
            deadline.check()
            conn.shutdown(socket.SHUT_WR)
            result = receive(conn, MAX_RESPONSE)
        deadline.check()
        sys.stdout.buffer.write(encode(result))
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)


def main():
    try:
        if sys.argv[1:] == ['serve']:
            serve()
        elif sys.argv[1:] == ['request']:
            request()
        else:
            raise BridgeError('invalid_request', 400)
    except Exception as error:
        sys.stdout.buffer.write(encode(failure(error)))
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
