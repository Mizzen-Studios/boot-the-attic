"""Private Linux Kiro adapter. One server/profile/OS owner, never a tenant proxy.

The offline bridge remains unchanged. This online adapter uses bubblewrap for
filesystem and PID isolation, fixed CLI commands, a tool-less custom agent, and
a free-only gate before each explicit prompt. It never imports another login.
"""
from __future__ import annotations
import fcntl
import json
import os
from pathlib import Path
import re
import selectors
import signal
import stat
import subprocess
import threading
import time
from urllib.parse import urlsplit

from bridge import BridgeError
from workbench_policy import free_credit_gate

AGENT = {
    'name': 'second-life-text',
    'description': 'Text-only help for a browser-local vintage workbench',
    'prompt': 'Answer using text only. Use only text supplied in this conversation. Do not use tools, inspect files, execute commands, or access the web. Propose code as text; never apply changes.',
    'tools': [], 'excludedTools': ['*'], 'mcpServers': {},
    'includeMcpJson': False, 'includePowers': False, 'resources': [], 'hooks': [],
    'permissions': {'rules': [{'capability': 'all', 'match': ['*'], 'effect': 'deny'}]},
}
MAX_PROMPT = 24000
MAX_OUTPUT = 100000
SAFE_CONFIG = {'autopilot': 'off', 'memoryReflection': 'off', 'contentCollection': 'disabled'}

# Fixed local guidance only. Never send raw CLI errors, paths, URLs or account data.
ERROR_GUIDANCE = {
    'kiro_authentication_required': 'Kiro requires sign-in in this private profile. Disconnect, then use Sign in on the private setup page; do not paste account credentials into chat.',
    'kiro_request_rejected': 'Kiro rejected this request. Check the official CLI account and service status. No automatic retry was made.',
    'free_credit_gate_denied': 'Free-only usage could not be verified or the reserve is too low. Check your Kiro account usage. No paid fallback or upgrade was attempted.',
    'free_usage_capability_not_advertised': 'This Kiro runtime did not advertise the required free-usage check. Its authentication options do not establish whether you are signed in. Sending stays blocked; check runtime compatibility without bypassing the free-only gate.',
    'agent_disconnected': 'The Kiro process stopped before completing the request. Check the installed runtime, saved login and permitted network access. No automatic retry was made.',
    'agent_timeout': 'Kiro did not finish within the time limit. A sent request may have consumed free credits. Do not automatically resend it.',
    'safe_session_config_not_advertised': 'This Kiro session does not advertise the required safety controls. Use a compatible official CLI; do not relax the controls.',
    'safe_session_config_not_verified': 'Kiro safety controls were missing or changed. The session was stopped before further work.',
    'text_only_agent_not_verified': 'The required text-only agent was not confirmed. The session was stopped; no tool access was approved.',
    'invalid_agent_protocol': 'Kiro returned an invalid or ambiguous protocol message. The session was stopped without retrying.',
    'unexpected_agent_data': 'Kiro sent pending protocol data between requests. The session was stopped before sending another request; reconnect only after inspecting the runtime compatibility.',
    'unexpected_agent_text': 'Kiro sent answer text outside the active prompt. The session was stopped to avoid mixing responses.',
    'empty_response': 'Kiro completed without a text answer. The attempt was not repeated and may have used free credits.',
    'cleanup_unconfirmed_stop_server': 'Private worker cleanup could not be confirmed. Stop the private server before restarting; reconnecting is blocked.',
    'private_bridge_error': 'The private Kiro connection failed. Stop the private server and inspect its local setup. No automatic retry was made.',
}


def error_guidance(code):
    return ERROR_GUIDANCE.get(code, 'The private Kiro request was blocked. No automatic retry was made.')


def strict_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('Duplicate JSON key')
        result[key] = value
    return result


def invalid_constant(_):
    raise ValueError('Non-finite JSON number')


def require_usage_capability(result):
    """Require advertised usage support without inferring account sign-in state.

    Auth descriptors are untrusted protocol data, not executable commands or
    proof of account state. Only their presence is used for fixed local advice.
    Neither the descriptor's text, URL, arguments nor environment leaves here.
    """
    if type(result.get('protocolVersion')) is not int or result['protocolVersion'] != 1:
        raise BridgeError('unsupported_protocol', 502)
    capabilities = result.get('agentCapabilities', {})
    metadata = capabilities.get('_meta', {}) if isinstance(capabilities, dict) else {}
    kiro = metadata.get('kiro', {}) if isinstance(metadata, dict) else {}
    methods = kiro.get('extensionMethods') if isinstance(kiro, dict) else None
    if (isinstance(methods, list) and len(methods) <= 512
            and all(isinstance(method, str) and 1 <= len(method) <= 256 for method in methods)
            and '_kiro/account/getUsage' in methods):
        return
    auth = result.get('authMethods', [])
    if not isinstance(auth, list) or len(auth) > 32 or any(
            not isinstance(method, dict)
            or not isinstance(method.get('id'), str) or not 1 <= len(method['id']) <= 256
            or not isinstance(method.get('name'), str) or not 1 <= len(method['name']) <= 256
            for method in auth):
        raise BridgeError('invalid_agent_protocol', 502)
    raise BridgeError('free_usage_capability_not_advertised', 502)


def read_private_file(path, limit):
    """Read bounded owner-only regular configuration, never links or FIFOs."""
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, 'r') as stream:
            info = os.fstat(stream.fileno())
            if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                    or info.st_mode & 0o077 or info.st_nlink != 1 or info.st_size > limit):
                raise ValueError('Not private regular configuration')
            value = stream.read(limit + 1)
            if len(value) > limit:
                raise ValueError('Oversized configuration')
            return value
    except (OSError, ValueError, UnicodeError):
        raise BridgeError('private_configuration_rejected', 500) from None



def verify_safety_options(options, *, require_all=False):
    """Reject unsafe or ambiguous rows, including regressions of earlier settings."""
    if not isinstance(options, list):
        raise BridgeError('safe_session_config_not_verified', 502)
    for key, value in SAFE_CONFIG.items():
        rows = [row for row in options if isinstance(row, dict) and row.get('id') == key]
        if not rows and not require_all:
            continue
        if len(rows) != 1 or rows[0].get('currentValue') != value:
            raise BridgeError('safe_session_config_not_verified', 502)


def private_file(path, data):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(data)


def directory(path):
    if path.is_symlink():
        raise BridgeError('profile_symlink_rejected', 500)
    info = path.stat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise BridgeError('owner_only_profile_required', 500)


class Profile:
    """Explicit fresh profile, exclusive process lock, no existing-home import."""
    def __init__(self, root: Path, cli: Path, bwrap: Path = Path('/usr/bin/bwrap')):
        self.cli = cli.resolve(strict=True)
        self.bwrap = bwrap.resolve(strict=True)
        if not self.cli.is_file() or not os.access(self.cli, os.X_OK):
            raise BridgeError('installed_cli_required', 500)
        root = root.absolute()
        # Refuse symlink components, broad existing directories and static roots.
        if any(p.is_symlink() for p in (root, *root.parents)):
            raise BridgeError('profile_symlink_rejected', 500)
        fresh = not root.exists()
        if fresh:
            root.mkdir(mode=0o700)
        directory(root)
        marker = root / '.second-life-profile'
        if fresh:
            private_file(marker, 'second-life-private-v1\n')
        if not marker.exists():
            raise BridgeError('dedicated_profile_required', 500)
        if read_private_file(marker, 64) != 'second-life-private-v1\n':
            raise BridgeError('dedicated_profile_required', 500)
        self.root = root.resolve()
        self.lockfd = os.open(root / '.lock', os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        try:
            fcntl.flock(self.lockfd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            os.close(self.lockfd)
            raise BridgeError('profile_in_use', 409) from None
        try:
            for name in ('home', 'runtime', 'tmp', 'xdg-runtime', 'workspace'):
                path = root / name
                if not path.exists():
                    path.mkdir(mode=0o700)
                directory(path)
            agentdir = root / 'workspace/.kiro/agents'
            for path in (root / 'workspace/.kiro', agentdir):
                if not path.exists() and not path.is_symlink():
                    path.mkdir(mode=0o700)
                directory(path)
            # This profile is bridge-owned. An altered agent is a hard failure.
            agent = agentdir / 'second-life-text.json'
            encoded = json.dumps(AGENT, sort_keys=True)
            if not agent.exists():
                private_file(agent, encoded)
            if read_private_file(agent, len(encoded)) != encoded:
                raise BridgeError('agent_configuration_changed', 500)
            self.agent_path = agent
        except Exception:
            self.close()
            raise

    def environment(self):
        result = {'HOME': '/profile/home', 'KIRO_HOME': '/profile/home/.kiro',
                  'KIRO_RUNTIME_DIR': '/profile/runtime', 'TMPDIR': '/profile/tmp',
                  'XDG_RUNTIME_DIR': '/profile/xdg-runtime',
                  'XDG_CONFIG_HOME': '/profile/home/.config',
                  'XDG_DATA_HOME': '/profile/home/.local/share',
                  'XDG_CACHE_HOME': '/profile/home/.cache',
                  'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', 'TERM': 'dumb', 'NO_COLOR': '1'}
        # Allow an explicit unauthenticated managed proxy, never keys or credentials.
        for key in ('HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy'):
            if key in os.environ:
                url = urlsplit(os.environ[key])
                if url.scheme not in ('http', 'https') or not url.hostname or url.username or url.password:
                    raise BridgeError('proxy_configuration_rejected', 500)
                result[key] = os.environ[key]
        return result

    def command(self, args):
        cmd = [str(self.bwrap), '--unshare-user', '--unshare-pid', '--unshare-ipc',
               '--unshare-uts', '--die-with-parent', '--new-session', '--cap-drop', 'ALL']
        for name in ('/usr', '/bin', '/lib', '/lib64'):
            if Path(name).exists():
                cmd += ['--ro-bind', name, name]
        cmd += ['--dir', '/etc']
        for name in ('/etc/ssl', '/etc/resolv.conf', '/etc/hosts', '/etc/nsswitch.conf'):
            if Path(name).exists():
                cmd += ['--ro-bind', name, name]
        cmd += ['--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp',
                '--bind', str(self.root), '/profile',
                '--ro-bind', str(self.cli), '/kiro-cli',
                '--chdir', '/profile/workspace', '--', '/kiro-cli', *args]
        return cmd

    def spawn(self, args, *, login=False):
        # Do not inherit fds, cwd, keys, cloud credentials or the parent's login.
        for path in (self.root, *(self.root / name for name in
                     ('home', 'runtime', 'tmp', 'xdg-runtime', 'workspace', 'workspace/.kiro', 'workspace/.kiro/agents'))):
            directory(path)
        if read_private_file(self.root / '.second-life-profile', 64) != 'second-life-private-v1\n':
            raise BridgeError('dedicated_profile_required', 500)
        encoded = json.dumps(AGENT, sort_keys=True)
        if read_private_file(self.agent_path, len(encoded)) != encoded:
            raise BridgeError('agent_configuration_changed', 500)
        return subprocess.Popen(self.command(args), env=self.environment(), cwd=self.root,
            stdin=subprocess.DEVNULL if login else subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT if login else subprocess.DEVNULL,
            close_fds=True, start_new_session=True, bufsize=0, umask=0o077)

    def close(self):
        if getattr(self, 'lockfd', None) is not None:
            os.close(self.lockfd)
            self.lockfd = None


def terminate(proc):
    """Call only from the process's lifecycle owner or under its lifecycle lock."""
    if proc is None:
        return
    # A reaped process no longer owns this numeric PID/process-group ID.
    if proc.returncode is None:
        try:
            os.killpg(proc.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    try:
        proc.wait(timeout=1)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        proc.wait(timeout=2)
    for pipe in (proc.stdin, proc.stdout):
        if pipe:
            pipe.close()


def device_details(text):
    """Only the documented AWS Builder ID device site, never arbitrary CLI URLs."""
    text = re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', text)
    for raw in re.findall(r'https://[^\s<>"\x00-\x20]+', text):
        raw = raw.rstrip(').,')
        if re.fullmatch(r'https://view\.awsapps\.com/start/?#/device(?:\?user_code=[A-Z0-9]{4}-[A-Z0-9]{4})?', raw):
            code = re.search(r'\b[A-Z0-9]{4}-[A-Z0-9]{4}\b', text)
            return {'url': raw, 'code': code.group(0) if code else None}
    return None


class ACP:
    """One request at a time; narrow RPC allowlist; tool attempts fail closed."""
    def __init__(self, profile):
        self.proc = profile.spawn(['acp', '--agent-engine', 'v3', '--auth-method', 'cli'])
        self.selector = selectors.DefaultSelector()
        self.selector.register(self.proc.stdout, selectors.EVENT_READ)
        os.set_blocking(self.proc.stdin.fileno(), False)
        self.buffer = b''
        self.sequence = 0
        self.session = None
        self.safety_verified = False
        self.closed = False
        self.cleanup_complete = False
        self.denied = 0
        self.close_lock = threading.Lock()
        self.process_lock = threading.Lock()

    def send(self, value):
        encoded = (json.dumps(value) + '\n').encode()
        if len(encoded) > 200000:
            raise BridgeError('outbound_limit', 400)
        import select
        deadline = time.monotonic() + 2
        while encoded:
            if self.closed:
                raise BridgeError('cancelled', 409)
            if time.monotonic() >= deadline:
                raise BridgeError('agent_write_timeout', 504)
            if select.select([], [self.proc.stdin], [], .1)[1]:
                try:
                    encoded = encoded[os.write(self.proc.stdin.fileno(), encoded):]
                except BlockingIOError:
                    pass

    def _decode_message(self, line):
        if len(line) > 200000:
            raise BridgeError('agent_output_limit', 502)
        try:
            message = json.loads(line, object_pairs_hook=strict_object, parse_constant=invalid_constant)
        except (ValueError, RecursionError):
            raise BridgeError('invalid_agent_protocol', 502) from None
        if not isinstance(message, dict) or message.get('jsonrpc') != '2.0':
            raise BridgeError('invalid_agent_protocol', 502)
        if 'method' not in message and 'id' not in message:
            raise BridgeError('invalid_agent_protocol', 502)
        if 'method' in message and (not isinstance(message['method'], str)
                or 'result' in message or 'error' in message):
            raise BridgeError('invalid_agent_protocol', 502)
        return message

    def _notification(self, message, *, method=None, completed=False, startup_sessions=None):
        """Validate updates identically during a request and between requests.

        Returns None for an RPC response, otherwise the optional text chunk.
        Idle text is never accepted as part of the next prompt. Unknown optional
        notifications remain ignorable; requests and safety events fail closed.
        """
        if 'method' not in message:
            return None
        if 'id' in message:
            if type(message['id']) not in (int, str) or len(str(message['id'])) > 128:
                raise BridgeError('invalid_agent_protocol', 502)
            self.denied += 1
            if message['method'] == 'session/request_permission':
                self.send({'jsonrpc': '2.0', 'id': message['id'], 'result': {'outcome': {'outcome': 'cancelled'}}})
            else:
                self.send({'jsonrpc': '2.0', 'id': message['id'], 'error': {'code': -32601, 'message': 'Client capability disabled'}})
            raise BridgeError('tool_or_capability_attempt_blocked', 403)
        if message['method'] != 'session/update':
            return ''
        p = message.get('params', {})
        sid = p.get('sessionId') if isinstance(p, dict) else None
        if not isinstance(sid, str) or not 1 <= len(sid) <= 256:
            raise BridgeError('foreign_session_update', 502)
        if method == 'session/new' and self.session is None:
            # V3 may notify before session/new returns. Retain only bounded
            # identities until the response establishes the actual session.
            startup_sessions.append(sid)
            if len(startup_sessions) > 64:
                raise BridgeError('startup_update_limit', 502)
        elif sid != self.session:
            raise BridgeError('foreign_session_update', 502)
        update = p.get('update', {})
        if not isinstance(update, dict):
            raise BridgeError('invalid_agent_protocol', 502)
        kind = update.get('sessionUpdate')
        if kind in ('tool_call', 'tool_call_update'):
            self.denied += 1
            raise BridgeError('tool_attempt_blocked', 403)
        if self.safety_verified:
            if kind == 'current_mode_update' and update.get('currentModeId') != AGENT['name']:
                raise BridgeError('text_only_agent_not_verified', 502)
            if kind == 'config_option_update':
                verify_safety_options(update.get('configOptions'), require_all=True)
        if kind == 'agent_message_chunk':
            if method != 'session/prompt' or completed:
                raise BridgeError('unexpected_agent_text', 502)
            content = update.get('content', {})
            if not isinstance(content, dict) or content.get('type') != 'text' or not isinstance(content.get('text'), str):
                raise BridgeError('non_text_output_blocked', 502)
            return content['text']
        return ''

    def _drain_pending(self):
        """Consume queued notifications before sending, with strict finite bounds.

        A notification may be delivered after its neighboring RPC response or
        split across OS reads. Complete it within 250 ms, or fail closed without
        sending the next RPC. Bytes/frames also bound a continuously busy peer.
        This is not a background listener and cannot prevent new notifications
        arriving after the drain; the active request uses the same validator.
        """
        deadline = time.monotonic() + .25
        size, count = len(self.buffer), 0
        while not self.closed:
            if size > 256000:
                raise BridgeError('agent_output_limit', 502)
            if time.monotonic() >= deadline:
                raise BridgeError('unexpected_agent_data' if self.buffer else 'agent_output_limit', 502)
            while b'\n' in self.buffer:
                line, self.buffer = self.buffer.split(b'\n', 1)
                count += 1
                if count > 256:
                    raise BridgeError('agent_output_limit', 502)
                if self._notification(self._decode_message(line)) is None:
                    # No client RPC is pending here. Never attach an old reply
                    # to a fresh request, even if its ID happens to match.
                    raise BridgeError('invalid_agent_protocol', 502)
            wait = min(.05, max(0, deadline - time.monotonic())) if self.buffer else 0
            events = self.selector.select(wait)
            if not events:
                if self.buffer:
                    continue
                return
            for key, _ in events:
                part = os.read(key.fileobj.fileno(), 65536)
                if not part:
                    raise BridgeError('agent_disconnected', 503)
                size += len(part)
                self.buffer += part
        raise BridgeError('cancelled', 409)

    def request(self, method, params, timeout=25):
        if method not in ('initialize', '_kiro/account/getUsage', 'session/new', 'session/set_config_option', 'session/prompt'):
            raise BridgeError('rpc_not_allowed', 403)
        self._drain_pending()
        self.sequence += 1
        request_id = self.sequence
        self.send({'jsonrpc': '2.0', 'id': request_id, 'method': method, 'params': params})
        deadline = time.monotonic() + timeout
        text = []
        size = 0
        count = 0
        startup_sessions = []
        completed = None
        while not self.closed and time.monotonic() < deadline:
            for key, _ in self.selector.select(.1):
                part = os.read(key.fileobj.fileno(), 65536)
                if not part:
                    raise BridgeError('agent_disconnected', 503)
                self.buffer += part
                if len(self.buffer) > 256000:
                    raise BridgeError('agent_output_limit', 502)
                while b'\n' in self.buffer:
                    line, self.buffer = self.buffer.split(b'\n', 1)
                    count += 1
                    if count > 4096:
                        raise BridgeError('agent_output_limit', 502)
                    message = self._decode_message(line)
                    chunk = self._notification(message, method=method,
                                               completed=completed is not None,
                                               startup_sessions=startup_sessions)
                    if chunk is not None:
                        size += len(chunk)
                        if size > MAX_OUTPUT:
                            raise BridgeError('agent_output_limit', 502)
                        if chunk:
                            text.append(chunk)
                    else:
                        if completed is not None or type(message['id']) is not int or message['id'] != request_id or ('result' in message) == ('error' in message):
                            raise BridgeError('invalid_agent_protocol', 502)
                        if 'error' in message:
                            # Do not relay account details, arbitrary URLs or raw errors.
                            error = message['error']
                            if (not isinstance(error, dict) or type(error.get('code')) is not int
                                    or not isinstance(error.get('message'), str)):
                                raise BridgeError('invalid_agent_protocol', 502)
                            code = 'kiro_authentication_required' if error['code'] == -32000 else 'kiro_request_rejected'
                            raise BridgeError(code, 502)
                        if not isinstance(message['result'], dict):
                            raise BridgeError('invalid_agent_protocol', 502)
                        if method == 'session/new':
                            sid = message['result'].get('sessionId')
                            if not isinstance(sid, str) or not 1 <= len(sid) <= 256:
                                raise BridgeError('invalid_session', 502)
                            if any(value != sid for value in startup_sessions):
                                raise BridgeError('foreign_session_update', 502)
                            self.session = sid
                        completed = message['result']
                # Validate all complete frames from the same read before handing
                # success to the caller, especially the pre-prompt usage gate.
                if completed is not None:
                    return completed, ''.join(text)
            with self.process_lock:
                exited = self.proc.poll() is not None
            if exited:
                raise BridgeError('agent_disconnected', 503)
        raise BridgeError('cancelled' if self.closed else 'agent_timeout', 504)

    def close(self):
        with self.close_lock:
            if self.cleanup_complete:
                return
            if self.closed:
                raise BridgeError('cleanup_unconfirmed_stop_server', 503)
            self.closed = True
            with self.process_lock:
                terminate(self.proc)
            self.selector.close()
            self.cleanup_complete = True


class PrivateKiro:
    def __init__(self, profile, *, factory=ACP):
        self.profile = profile
        self.factory = factory
        self.lock = threading.RLock()
        self.operation = threading.Lock()
        self.cleanup = threading.Lock()
        self.cleaning = False
        self.transport = None
        self.login_proc = None
        self.login_thread = None
        self.login_cleanup_complete = True
        self.generation = 0
        self.closed = False
        self.state = 'disconnected'
        self.login = {'state': 'not_started'}
        self.credits = None
        self.prompts = 0
        self.max_prompts = 20
        self.last_prompt = 0
        self.request_ids = set()
        self.stage = 'not_started'
        self.last_failure = None
        self.model_request_may_have_been_sent = False

    def status(self):
        with self.lock:
            return {'state': self.state, 'login': dict(self.login), 'freeCredits': self.credits,
                    'connectionStage': self.stage,
                    'lastFailure': dict(self.last_failure) if self.last_failure else None,
                    'promptsThisLaunch': self.prompts, 'promptLimit': self.max_prompts,
                    'policy': {'scope': 'single_owner_private_profile', 'emulators': 'browser_only',
                        'paidFallback': False, 'toolApprovals': False, 'automaticEdits': False,
                        'filesystemIsolation': 'bubblewrap', 'networkIsolation': False,
                        'accountTokensInBrowser': False, 'liveCliIntegrationVerified': False, 'usageReportingMayLag': True}}

    def start_login(self):
        with self.lock:
            if self.closed or self.cleaning:
                raise BridgeError('shutting_down_or_disconnecting', 503)
            if self.transport or self.operation.locked():
                raise BridgeError('disconnect_before_login')
            if self.login_proc:
                return self.status()
            # Do not replay a just-completed flow. Explicit sign-in after a
            # disconnect/restart may switch this private profile's saved account.
            if self.login.get('state') == 'completed_not_verified':
                raise BridgeError('connect_to_verify_login')
            self.generation += 1
            generation = self.generation
            proc = self.profile.spawn(['login', '--license', 'free', '--use-device-flow'], login=True)
            self.login_proc = proc
            self.login_cleanup_complete = False
            self.login = {'state': 'starting'}
            self.login_thread = threading.Thread(target=self._watch_login, args=(proc, generation), daemon=True)
            self.login_thread.start()
            return self.status()

    def _watch_login(self, proc, generation):
        output = b''
        end = time.monotonic() + 600
        result = 'failed'
        selector = None
        try:
            selector = selectors.DefaultSelector()
            selector.register(proc.stdout, selectors.EVENT_READ)
            while time.monotonic() < end:
                with self.lock:
                    if self.generation != generation or self.closed:
                        return
                for key, _ in selector.select(.2):
                    part = os.read(key.fileobj.fileno(), 4096)
                    if part:
                        output += part
                        if len(output) > 32768:
                            raise BridgeError('login_output_limit', 502)
                        detail = device_details(output.decode(errors='replace'))
                        if detail:
                            with self.lock:
                                if self.generation == generation:
                                    self.login = {'state': 'awaiting_browser', **detail}
                if proc.poll() is not None:
                    result = 'completed_not_verified' if proc.returncode == 0 else 'failed'
                    break
            else:
                result = 'expired'
        except Exception:
            result = 'failed'
        finally:
            try:
                try:
                    terminate(proc)
                finally:
                    if selector:
                        selector.close()
            except Exception:
                # Thread exit alone does not prove the process was terminated.
                with self.lock:
                    self.cleaning = True
                    self.state = 'cleanup_unconfirmed'
                    self.login = {'state': 'cleanup_unconfirmed'}
            else:
                with self.lock:
                    self.login_cleanup_complete = True
                    if self.generation == generation:
                        self.login_proc = None
                        self.login = {'state': result}

    def _usage(self, transport):
        result, _ = transport.request('_kiro/account/getUsage', {})
        gate = free_credit_gate(result.get('data') if result.get('success') is True else None)
        if not gate.allowed:
            raise BridgeError('free_credit_gate_denied', 402)
        return gate.remaining_free_credits

    def _current(self, transport, generation):
        if self.closed or self.transport is not transport or generation != self.generation:
            raise BridgeError('cancelled', 409)

    def connect(self):
        if not self.operation.acquire(False):
            raise BridgeError('operation_in_progress')
        transport = None
        try:
            with self.lock:
                if self.closed or self.cleaning or self.login_proc:
                    raise BridgeError('login_pending_or_shutting_down')
                if self.transport:
                    return self.status()
                self.generation += 1
                generation = self.generation
                self.stage = 'starting_runtime'
                self.last_failure = None
                self.model_request_may_have_been_sent = False
                transport = self.factory(self.profile)
                self.transport = transport
                self.state = 'connecting'
            self.stage = 'initializing_protocol'
            result, _ = transport.request('initialize', {'protocolVersion': 1, 'clientCapabilities': {},
                'clientInfo': {'name': 'second-life-private', 'version': '0.1.0'}})
            require_usage_capability(result)
            self.stage = 'checking_free_usage'
            credits = self._usage(transport)
            self.stage = 'creating_session'
            result, _ = transport.request('session/new', {'cwd': '/profile/workspace', 'mcpServers': [],
                '_meta': {'kiro': {'modeId': AGENT['name']}}})
            sid = result.get('sessionId')
            if not isinstance(sid, str) or not 1 <= len(sid) <= 256:
                raise BridgeError('invalid_session', 502)
            transport.session = sid
            modes = result.get('modes', {})
            if not isinstance(modes, dict) or modes.get('currentModeId') != AGENT['name']:
                raise BridgeError('text_only_agent_not_verified', 502)
            self.stage = 'verifying_safety'
            options = result.get('configOptions', [])
            for key, value in SAFE_CONFIG.items():
                # Only request settings and values advertised by this exact session.
                rows = [r for r in options if isinstance(r, dict) and r.get('id') == key] if isinstance(options, list) else []
                choices = rows[0].get('options', []) if len(rows) == 1 else []
                if not isinstance(choices, list) or not any(isinstance(r, dict) and r.get('value') == value for r in choices):
                    raise BridgeError('safe_session_config_not_advertised', 502)
                result, _ = transport.request('session/set_config_option', {'sessionId': sid, 'configId': key, 'value': value})
                options = result.get('configOptions', [])
                observed = {r.get('id'): r.get('currentValue') for r in options if isinstance(r, dict)} if isinstance(options, list) else {}
                if observed.get(key) != value:
                    raise BridgeError('safe_session_config_not_verified', 502)
            verify_safety_options(options, require_all=True)
            transport.safety_verified = True
            with self.lock:
                self._current(transport, generation)
                self.state = 'ready'
                self.stage = 'ready'
                self.credits = credits
                self.login = {'state': 'account_verified_by_free_usage'}
            return self.status()
        except Exception as error:
            self._record_failure(error)
            if transport:
                self._fail(transport)
            raise
        finally:
            self.operation.release()

    def prompt(self, body):
        if not isinstance(body, dict) or set(body) != {'text', 'requestId', 'consent'} or body['consent'] is not True:
            raise BridgeError('explicit_text_sharing_required', 400)
        text = body['text']
        rid = body['requestId']
        if not isinstance(text, str) or not text.strip() or len(text) > MAX_PROMPT or '\x00' in text:
            raise BridgeError('invalid_prompt', 400)
        if not isinstance(rid, str) or not re.fullmatch(r'[a-f0-9-]{36}', rid):
            raise BridgeError('invalid_request_id', 400)
        if not self.operation.acquire(False):
            raise BridgeError('operation_in_progress')
        transport = None
        try:
            with self.lock:
                if self.cleaning or self.state != 'ready' or not self.transport:
                    raise BridgeError('connect_first')
                if rid in self.request_ids:
                    raise BridgeError('request_already_attempted')
                if self.prompts >= self.max_prompts or time.monotonic() - self.last_prompt < 3:
                    raise BridgeError('prompt_limit_reached', 429)
                transport = self.transport
                generation = self.generation
                self.request_ids.add(rid)
                self.state = 'checking_credits'
                self.stage = 'checking_prompt_credits'
                self.last_failure = None
                self.model_request_may_have_been_sent = False
            credits = self._usage(transport)
            with self.lock:
                self._current(transport, generation)
                self.credits = credits
                self.prompts += 1  # Count attempted requests, including timeout/failure.
                self.last_prompt = time.monotonic()
                self.state = 'responding'
                self.stage = 'requesting_answer'
                self.model_request_may_have_been_sent = True
            result, answer = transport.request('session/prompt', {'sessionId': transport.session,
                'prompt': [{'type': 'text', 'text': text}]}, timeout=120)
            if result.get('stopReason') != 'end_turn':
                raise BridgeError('incomplete_response', 502)
            if not isinstance(answer, str) or not answer.strip():
                raise BridgeError('empty_response', 502)
            self.stage = 'checking_post_response_credits'
            try:
                after = self._usage(transport)
            except Exception as error:
                self._record_failure(error)
                # The user already paid with free credits for this answer. Keep it
                # when post-flight accounting is unavailable/depleted; never retry.
                with self.lock:
                    self._current(transport, generation)
                self._fail(transport)
                return {'text': answer, 'status': self.status(),
                        'notice': 'Answer completed. Further chat is blocked because the post-response free-credit check failed. Do not resend this message.'}
            with self.lock:
                self._current(transport, generation)
                self.credits = after
                self.state = 'ready'
                self.stage = 'ready'
                self.model_request_may_have_been_sent = False
            return {'text': answer, 'status': self.status()}
        except Exception as error:
            self._record_failure(error)
            if transport:
                self._fail(transport)
            raise
        finally:
            self.operation.release()

    def _record_failure(self, error):
        with self.lock:
            code = error.code if isinstance(error, BridgeError) and error.code in ERROR_GUIDANCE else 'private_bridge_error'
            message = error_guidance(code)
            if self.model_request_may_have_been_sent:
                message += ' This attempt may have consumed free credits. Check usage before deciding whether to send it again.'
            self.last_failure = {'stage': self.stage, 'code': code, 'message': message,
                'modelRequestMayHaveBeenSent': self.model_request_may_have_been_sent}

    def _fail(self, transport):
        # Serialize against explicit disconnect so failed cleanup cannot be
        # overwritten by a concurrent success or followed by another worker.
        with self.cleanup:
            with self.lock:
                if self.transport is transport:
                    self.transport = None
                    self.state = 'disconnected_after_error'
                    self.credits = None
            try:
                transport.close()
            except Exception:
                with self.lock:
                    self.cleaning = True
                    self.state = 'cleanup_unconfirmed'
                error = BridgeError('cleanup_unconfirmed_stop_server', 503)
                self._record_failure(error)
                raise error from None

    def disconnect(self):
        with self.cleanup:
            with self.lock:
                # Cleanup failure is terminal for this server launch. Worker
                # references may already be detached, so another disconnect
                # must never turn an unconfirmed cleanup into a fresh profile.
                if self.cleaning:
                    raise BridgeError('cleanup_unconfirmed_stop_server', 503)
                self.cleaning = True
                self.generation += 1
                transport, proc, login_thread = self.transport, self.login_proc, self.login_thread
                self.transport = self.login_proc = self.login_thread = None
                self.state = 'disconnecting'
                self.credits = None
                self.login = {'state': 'not_checked_saved_login_preserved'}
            try:
                if transport:
                    transport.close()
                # The watcher observes the changed generation within its bounded
                # select wait. It alone signals/reaps login, avoiding PID reuse
                # races with concurrent cleanup. Join before releasing profile use.
                if login_thread and login_thread is not threading.current_thread():
                    login_thread.join(timeout=4)
                    if login_thread.is_alive():
                        raise BridgeError('login_cleanup_timeout', 503)
                with self.lock:
                    if not self.login_cleanup_complete:
                        raise BridgeError('login_cleanup_unconfirmed', 503)
                    self.state = 'disconnected'
                    self.stage = 'disconnected'
                    self.cleaning = False
                return self.status()
            except Exception:
                # Remain blocked if cleanup could not be confirmed.
                with self.lock:
                    self.state = 'cleanup_unconfirmed'
                raise BridgeError('cleanup_unconfirmed_stop_server', 503) from None

    def shutdown(self):
        with self.lock:
            self.closed = True
        self.disconnect()
        with self.operation:
            pass
