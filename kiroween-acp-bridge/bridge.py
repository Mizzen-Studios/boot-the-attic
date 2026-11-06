"""Offline-only Kiro ACP connectivity bridge. Python 3.11+, Linux, libseccomp.

The HTTP API is deliberately NOT a JSON-RPC proxy. Nothing supplied by an app
client is passed to Kiro. No prompts, authentication, tool approvals, project
paths, or model calls are implemented.
"""
from __future__ import annotations
import argparse
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import select
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

MAX_FRAME = 65536
MAX_MESSAGES = 2048
MAX_BODY = 1024
VERSION = "0.1.0"


class BridgeError(Exception):
    """Only these fixed, non-sensitive codes may cross the HTTP boundary."""
    def __init__(self, code: str, status: int = 409):
        super().__init__(code)
        self.code, self.status = code, status


def child_environment(private_root: Path) -> dict[str, str]:
    root = private_root.resolve(strict=True)
    home = root / "home"
    # Deliberately do not inherit API keys, cloud credentials, proxy settings,
    # shell startup variables, loader injection, SSH agents, or telemetry IDs.
    return {
        "HOME": str(home), "KIRO_HOME": str(home / ".kiro"),
        "KIRO_RUNTIME_DIR": str(root / "runtime"),
        "XDG_RUNTIME_DIR": str(root / "xdg-runtime"), "TMPDIR": str(root / "tmp"),
        "XDG_CONFIG_HOME": str(home / ".config"),
        "XDG_DATA_HOME": str(home / ".local/share"),
        "XDG_CACHE_HOME": str(home / ".cache"),
        "PATH": str(home / ".local/bin") + ":/usr/bin:/bin",
        "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "TERM": "dumb",
    }


def require_private_directory(path: Path) -> Path:
    resolved = path.resolve(strict=True)
    info = resolved.stat()
    if not resolved.is_dir() or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise BridgeError("private_directory_required", 500)
    return resolved


class Transport:
    """Bounded newline-delimited JSON-RPC, denied client capabilities."""
    def __init__(self, command: list[str], env: dict[str, str], cwd: Path,
                 on_exit, timeout: float = 12):
        self.timeout = timeout
        self.on_exit = on_exit
        self.condition = threading.Condition()
        self.write_lock = threading.Lock()
        self.close_lock = threading.Lock()
        self.pending: dict[int, dict[str, Any] | None] = {}
        self.sequence = 0
        self.failure: str | None = None
        self.permission_denials = 0
        self.capability_denials = 0
        self.notifications = 0
        self.guarded = False
        self.closed = False
        self.proc: subprocess.Popen | None = None
        self.reader: threading.Thread | None = None
        read_fd, write_fd = os.pipe()
        life_read, self.lifeline = os.pipe()
        os.set_inheritable(write_fd, True)
        guarded_env = dict(env, BRIDGE_GUARD_FD=str(write_fd), BRIDGE_LIFELINE_FD=str(life_read))
        try:
            self.proc = subprocess.Popen(
                [sys.executable, "-I", str(Path(__file__).with_name("offline_guard.py")), "--", *command],
                cwd=cwd, env=guarded_env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL, close_fds=True, pass_fds=(write_fd, life_read),
                start_new_session=True, bufsize=0,
            )
            os.close(write_fd)
            write_fd = -1
            if not select.select([read_fd], [], [], min(timeout, 5))[0] or os.read(read_fd, 32) != b"guard-ready\n":
                raise BridgeError("offline_guard_failed", 503)
            self.guarded = True
            os.set_blocking(self.proc.stdin.fileno(), False)
            self.reader = threading.Thread(target=self._read, name="acp-reader", daemon=True)
            self.reader.start()
        except Exception:
            self.close()
            raise
        finally:
            os.close(read_fd)
            os.close(life_read)
            if write_fd >= 0:
                os.close(write_fd)

    def _write(self, message: dict[str, Any]) -> None:
        encoded = (json.dumps(message, separators=(",", ":")) + "\n").encode()
        if len(encoded) > 4096:
            raise BridgeError("outbound_message_rejected", 500)
        with self.write_lock:
            if not self.proc or self.closed or self.proc.poll() is not None:
                raise BridgeError("agent_disconnected", 503)
            try:
                fd = self.proc.stdin.fileno()
                deadline = time.monotonic() + 1
                while encoded:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0 or not select.select([], [fd], [], remaining)[1]:
                        raise BridgeError("agent_write_timeout", 504)
                    try:
                        n = os.write(fd, encoded)
                        encoded = encoded[n:]
                    except BlockingIOError:
                        continue
            except (OSError, ValueError):
                raise BridgeError("agent_disconnected", 503) from None

    def request(self, method: str, params: dict[str, Any]) -> dict[str, Any]:
        # Independent method allowlist even behind the narrow HTTP endpoints.
        if method not in ("initialize", "session/new"):
            raise BridgeError("method_not_allowed", 403)
        with self.condition:
            if self.failure or self.closed:
                raise BridgeError(self.failure or "agent_disconnected", 503)
            self.sequence += 1
            request_id = self.sequence
            self.pending[request_id] = None
        try:
            self._write({"jsonrpc": "2.0", "id": request_id, "method": method, "params": params})
            with self.condition:
                if not self.condition.wait_for(
                    lambda: self.pending[request_id] is not None or self.failure or self.closed,
                    timeout=self.timeout,
                ):
                    raise BridgeError("agent_timeout", 504)
                if self.failure or self.closed:
                    raise BridgeError(self.failure or "agent_disconnected", 503)
                result = self.pending[request_id]
            if "error" in result:
                error = result["error"]
                # Inspect only to classify; never forward arbitrary messages/data.
                if isinstance(error, dict) and (
                    error.get("code") == -32000 or
                    re.search(r"authenticat|sign[ -]?in|log[ -]?in", str(error.get("message", "")), re.I)
                ):
                    raise BridgeError("authentication_required_or_unavailable", 401)
                raise BridgeError("agent_rejected_request", 502)
            payload = result.get("result")
            if not isinstance(payload, dict):
                raise BridgeError("invalid_agent_response", 502)
            return payload
        finally:
            with self.condition:
                self.pending.pop(request_id, None)

    def _handle(self, message: Any) -> None:
        if not isinstance(message, dict) or message.get("jsonrpc") != "2.0":
            raise BridgeError("invalid_agent_protocol", 502)
        if "method" in message:
            request_id = message.get("id")
            if "id" not in message:
                self.notifications += 1
                return  # No arbitrary text, paths, prompts, or tool output exposed.
            if type(request_id) not in (str, int) or len(str(request_id)) > 128:
                raise BridgeError("invalid_agent_protocol", 502)
            if message["method"] == "session/request_permission":
                self.permission_denials += 1
                self._write({"jsonrpc": "2.0", "id": request_id,
                             "result": {"outcome": {"outcome": "cancelled"}}})
            else:
                # No read/write filesystem, terminal, or extension capability.
                self.capability_denials += 1
                self._write({"jsonrpc": "2.0", "id": request_id,
                             "error": {"code": -32601, "message": "Capability is disabled in this offline probe"}})
            return
        if type(message.get("id")) is not int or ("result" in message) == ("error" in message):
            raise BridgeError("invalid_agent_protocol", 502)
        with self.condition:
            if message["id"] in self.pending:
                if self.pending[message["id"]] is not None:
                    raise BridgeError("duplicate_agent_response", 502)
                self.pending[message["id"]] = message
                self.condition.notify_all()

    def _read(self) -> None:
        buffer = b""
        count = 0
        failure = "agent_disconnected"
        try:
            while not self.closed:
                chunk = os.read(self.proc.stdout.fileno(), 8192)
                if not chunk:
                    break
                buffer += chunk
                while b"\n" in buffer:
                    line, buffer = buffer.split(b"\n", 1)
                    count += 1
                    if len(line) > MAX_FRAME or count > MAX_MESSAGES:
                        raise BridgeError("agent_output_limit", 502)
                    try:
                        message = json.loads(line)
                    except (ValueError, RecursionError):
                        raise BridgeError("invalid_agent_protocol", 502) from None
                    self._handle(message)
                if len(buffer) > MAX_FRAME:
                    raise BridgeError("agent_output_limit", 502)
        except BridgeError as exc:
            failure = exc.code
        except (OSError, ValueError, TypeError, RecursionError):
            failure = "invalid_agent_protocol"
        finally:
            with self.condition:
                self.failure = failure
                self.condition.notify_all()
            self.on_exit(self, failure)
            # Protocol violation or unexpected EOF must not orphan a process.
            self.close()

    def close(self) -> None:
        with self.close_lock:
            if self.closed:
                return
            self.closed = True
            if self.lifeline is not None:
                os.close(self.lifeline)
                self.lifeline = None
            with self.condition:
                self.condition.notify_all()
            if self.proc:
                # Kill the whole process group even if the group leader exited.
                try:
                    os.killpg(self.proc.pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass
                try:
                    self.proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    pass
                try:
                    os.killpg(self.proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                self.proc.wait(timeout=2)
                for pipe in (self.proc.stdin, self.proc.stdout):
                    if pipe:
                        pipe.close()

    def counts(self) -> dict[str, int]:
        return {"permissionRequestsCancelled": self.permission_denials,
                "clientCapabilitiesDenied": self.capability_denials,
                "notificationsDiscarded": self.notifications}


class Bridge:
    def __init__(self, cli: Path, private_root: Path, timeout: float = 12,
                 *, test_command: list[str] | None = None):
        self.private_root = require_private_directory(private_root)
        for name in ("home", "runtime", "tmp", "xdg-runtime"):
            directory = require_private_directory(self.private_root / name)
            if not directory.is_relative_to(self.private_root):
                raise BridgeError("private_directory_escape", 500)
        self.cli = cli.resolve(strict=True)
        if not self.cli.is_file() or not os.access(self.cli, os.X_OK):
            raise BridgeError("cli_not_executable", 500)
        self.command = test_command or [str(self.cli), "acp", "--agent-engine", "v3", "--auth-method", "cli"]
        self.timeout = timeout
        self.lock = threading.RLock()
        self.operation = threading.Lock()
        self.generation = 0
        self.shutting_down = False
        self.transport: Transport | None = None
        self.workspace: Path | None = None
        self.state = "disconnected"
        self.auth = "not_checked"
        self.last_error: str | None = None
        self.protocol: int | None = None
        self.agent_version: str | None = None
        self.auth_methods_count = 0
        self.reported_mode = "unknown"
        self.telemetry = "not_verified"
        self.counts_at_close = {"permissionRequestsCancelled": 0, "clientCapabilitiesDenied": 0, "notificationsDiscarded": 0}

    def status(self) -> dict[str, Any]:
        with self.lock:
            return {
                "bridgeVersion": VERSION, "state": self.state, "generation": self.generation,
                "shuttingDown": self.shutting_down,
                "authentication": {"status": self.auth, "onlineValidity": "not_verified",
                                   "loginImplemented": False, "signOutImplemented": False,
                                   "advertisedMethodsCount": self.auth_methods_count},
                "agent": {"protocolVersion": self.protocol, "version": self.agent_version,
                          "reportedMode": self.reported_mode,
                          "contentCollection": self.telemetry},
                "safety": {"scope": "offline_connectivity_only", "bind": "127.0.0.1",
                           "networkGuardInstalled": bool(self.transport and self.transport.guarded),
                           "processTreeSupervision": "subreaper_pidfd",
                           "agentNetwork": "blocked" if self.transport and self.transport.guarded else "not_running",
                           "promptEnabled": False, "projectAccess": "no_project_supplied",
                           "filesystemSandbox": False, "clientFileAndTerminalCapabilities": False,
                           "permissionPolicy": "cancel_all", "approvalEnabled": False,
                           "supervisedModelExecutionVerified": False, "mcpServers": 0},
                "events": self.transport.counts() if self.transport else dict(self.counts_at_close),
                "lastError": self.last_error,
            }

    def _on_exit(self, transport: Transport, failure: str) -> None:
        with self.lock:
            if self.transport is transport and self.state != "disconnected":
                self.state = "failed"
                self.last_error = failure

    def _reset_metadata(self) -> None:
        self.protocol, self.agent_version = None, None
        self.auth_methods_count = 0
        self.reported_mode, self.telemetry = "unknown", "not_verified"
        self.auth, self.last_error = "not_checked", None
        self.counts_at_close = dict.fromkeys(self.counts_at_close, 0)

    def start(self) -> dict[str, Any]:
        if not self.operation.acquire(blocking=False):
            raise BridgeError("operation_in_progress")
        transport = None
        try:
            with self.lock:
                if self.shutting_down:
                    raise BridgeError("bridge_shutting_down", 503)
                if self.state in ("initialized", "session_created"):
                    return self.status()
                if self.transport is not None:
                    raise BridgeError("disconnect_before_retry")
                self._reset_metadata()
                self.generation += 1
                generation = self.generation
                self.workspace = Path(tempfile.mkdtemp(prefix="kiro-bridge-empty-"))
                self.state = "starting"
                # No source, project, instruction file, or user-entered text here.
                transport = Transport(self.command, child_environment(self.private_root), self.workspace,
                                      self._on_exit, self.timeout)
                self.transport = transport
            result = transport.request("initialize", {
                "protocolVersion": 1, "clientCapabilities": {},
                "clientInfo": {"name": "kiroween-offline-bridge", "version": VERSION},
            })
            with self.lock:
                self._ensure_current(transport, generation)
                if type(result.get("protocolVersion")) is not int or result["protocolVersion"] != 1:
                    raise BridgeError("unsupported_protocol", 502)
                self.protocol = 1
                info = result.get("agentInfo", {})
                version = info.get("version") if isinstance(info, dict) else None
                self.agent_version = version if isinstance(version, str) and re.fullmatch(r"\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]{1,30})?", version) else None
                methods = result.get("authMethods", [])
                self.auth_methods_count = min(len(methods), 100) if isinstance(methods, list) else 0
                self.auth = "initialize_does_not_verify_login"
                self.state = "initialized"
            return self.status()
        except BridgeError as exc:
            self._fail(transport, exc)
            raise
        except Exception:
            error = BridgeError("agent_start_failed", 503)
            self._fail(transport, error)
            raise error from None
        finally:
            self.operation.release()

    def new_session(self) -> dict[str, Any]:
        if not self.operation.acquire(blocking=False):
            raise BridgeError("operation_in_progress")
        transport = None
        try:
            with self.lock:
                if self.shutting_down:
                    raise BridgeError("bridge_shutting_down", 503)
                if self.state == "session_created":
                    return self.status()
                if self.state != "initialized" or not self.transport:
                    raise BridgeError("initialize_first")
                transport = self.transport
                generation = self.generation
                workspace = self.workspace
                self.state = "creating_session"
            result = transport.request("session/new", {"cwd": str(workspace), "mcpServers": []})
            with self.lock:
                self._ensure_current(transport, generation)
                if not isinstance(result.get("sessionId"), str) or not result["sessionId"]:
                    raise BridgeError("invalid_agent_response", 502)
                # Retain only successful creation, not session identifiers or raw
                # configuration text. No session/prompt implementation exists.
                self.reported_mode = summarize_mode(result)
                self.telemetry = summarize_collection(result)
                self.auth = "offline_session_created_not_online_verified"
                self.state = "session_created"
            return self.status()
        except BridgeError as exc:
            if transport:
                self._fail(transport, exc)
            raise
        finally:
            self.operation.release()

    def _ensure_current(self, transport: Transport, generation: int) -> None:
        if self.transport is not transport or self.generation != generation:
            raise BridgeError("operation_cancelled")
        if transport.closed or transport.failure:
            raise BridgeError(transport.failure or "agent_disconnected", 503)

    def _fail(self, transport: Transport | None, error: BridgeError) -> None:
        with self.lock:
            # A cancelled old operation must never overwrite a newer state.
            if transport is not None and self.transport is not transport:
                return
            if self.shutting_down:
                return
            self.state = "failed"
            self.last_error = error.code
            if transport is None and self.workspace:
                shutil.rmtree(self.workspace, ignore_errors=True)
                self.workspace = None
            if error.code == "authentication_required_or_unavailable":
                self.auth = "required_or_unavailable"
        if transport:
            transport.close()

    def disconnect(self) -> dict[str, Any]:
        with self.lock:
            self.generation += 1
            transport, workspace = self.transport, self.workspace
            if transport:
                self.counts_at_close = transport.counts()
            self.transport, self.workspace = None, None
            self.state = "disconnected"
            self.auth = "not_checked"
            self.last_error = None
        if transport:
            transport.close()
        if workspace:
            shutil.rmtree(workspace, ignore_errors=True)
        return self.status()

    def shutdown(self) -> None:
        """Terminal state: delayed HTTP work can no longer start a child."""
        with self.lock:
            self.shutting_down = True
        self.disconnect()
        # In-flight RPC waits are unblocked by disconnect. Complete their
        # cleanup before the server owner exits.
        with self.operation:
            pass


def summarize_mode(result: dict[str, Any]) -> str:
    modes = result.get("modes", {})
    candidate = modes.get("currentModeId") if isinstance(modes, dict) else None
    # No claims that an unknown / custom mode is supervised.
    return candidate if candidate in ("autopilot", "supervised", "manual", "plan", "code") else "unknown"


def summarize_collection(result: dict[str, Any]) -> str:
    options = result.get("configOptions", [])
    if isinstance(options, list):
        for item in options:
            if not isinstance(item, dict):
                continue
            key = str(item.get("id", "")).lower()
            if "content" in key and "collect" in key:
                value = item.get("currentValue")
                if value is True or value == "enabled" or value == "true":
                    return "reported_enabled"
                if value is False or value == "disabled" or value == "false":
                    return "reported_disabled"
    return "not_verified"


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True
    block_on_close = True
    allow_reuse_address = False
    def __init__(self, bridge: Bridge, port: int = 0):
        self.bridge = bridge
        self.token = secrets.token_urlsafe(32)
        self.slots = threading.BoundedSemaphore(16)
        super().__init__(("127.0.0.1", port), Handler)
        self.expected_host = f"127.0.0.1:{self.server_port}"
        self.expected_origin = f"http://{self.expected_host}"

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        pass  # HTTP headers, credentials, request bodies, and traces never logged.


class Handler(BaseHTTPRequestHandler):
    server_version = "OfflineBridge"
    sys_version = ""
    protocol_version = "HTTP/1.0"  # One request per connection, no pipelining.

    def setup(self):
        super().setup()
        self.connection.settimeout(3)

    def log_message(self, format, *args):
        pass

    def send_error(self, code, message=None, explain=None):
        self._reply(code, {"error": "http_request_rejected"})

    def _reply(self, code: int, body: dict[str, Any]):
        data = json.dumps(body, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(data)
        self.close_connection = True

    def _authorize(self):
        for name in ("Host", "Authorization", "Content-Length", "Origin", "Content-Type"):
            if len(self.headers.get_all(name, [])) > 1:
                raise BridgeError("duplicate_header", 400)
        if self.headers.get("Host") != self.server.expected_host:
            raise BridgeError("host_not_allowed", 403)
        origin = self.headers.get("Origin")
        if origin is not None and origin != self.server.expected_origin:
            raise BridgeError("origin_not_allowed", 403)
        if self.headers.get("Sec-Fetch-Site") in ("cross-site", "same-site"):
            raise BridgeError("cross_site_not_allowed", 403)
        expected = "Bearer " + self.server.token
        supplied = self.headers.get("Authorization", "")
        if not hmac.compare_digest(supplied.encode(), expected.encode()):
            raise BridgeError("unauthorized", 401)
        if self.headers.get("Transfer-Encoding") is not None:
            raise BridgeError("transfer_encoding_not_allowed", 400)
        if self.headers.get("Expect") is not None:
            raise BridgeError("expect_not_allowed", 417)

    def do_GET(self):
        try:
            self._authorize()
            if self.path != "/v1/status":
                raise BridgeError("endpoint_not_found", 404)
            if self.headers.get("Content-Length") not in (None, "0"):
                raise BridgeError("body_not_allowed", 400)
            self._reply(200, self.server.bridge.status())
        except BridgeError as exc:
            self._reply(exc.status, {"error": exc.code})

    def do_POST(self):
        try:
            self._authorize()
            operations = {"/v1/start": self.server.bridge.start,
                          "/v1/session": self.server.bridge.new_session,
                          "/v1/disconnect": self.server.bridge.disconnect}
            if self.path not in operations:
                raise BridgeError("endpoint_not_found", 404)
            if self.headers.get("Content-Type") != "application/json":
                raise BridgeError("json_required", 415)
            length = self.headers.get("Content-Length", "")
            if not re.fullmatch(r"0|[1-9][0-9]{0,5}", length):
                raise BridgeError("content_length_required", 411)
            length = int(length)
            if length > MAX_BODY:
                raise BridgeError("request_too_large", 413)
            try:
                raw = self.rfile.read(length)
                if len(raw) != length:
                    raise BridgeError("incomplete_body", 400)
                # Strict literal: even arbitrary extra fields cannot reach Kiro.
                if raw.strip() != b"{}":
                    raise BridgeError("empty_object_required", 400)
            except (TimeoutError, socket.timeout):
                raise BridgeError("request_timeout", 408) from None
            self._reply(200, operations[self.path]())
        except BridgeError as exc:
            self._reply(exc.status, {"error": exc.code})
        except Exception:
            self._reply(500, {"error": "internal_error"})


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--private-root", type=Path, required=True,
                        help="Existing dedicated Kiro directory containing home/, runtime/, tmp/ and xdg-runtime/")
    parser.add_argument("--cli", type=Path, required=True, help="Existing official Kiro CLI executable")
    parser.add_argument("--port", type=int, default=0, help="Loopback port; 0 chooses a free port")
    args = parser.parse_args()
    bridge = Bridge(args.cli, args.private_root)
    runtime = Path(tempfile.mkdtemp(prefix="kiro-bridge-control-"))
    server = LocalServer(bridge, args.port)
    token_path = runtime / "token"
    fd = os.open(token_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as stream:
        stream.write(server.token)
    print(json.dumps({"url": server.expected_origin, "tokenFile": str(token_path),
                      "scope": "offline connectivity only; no model calls"}), flush=True)
    def stop(signum, frame):
        # shutdown() must run on another thread than serve_forever().
        threading.Thread(target=server.shutdown, daemon=True).start()
    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)
    try:
        server.serve_forever(poll_interval=0.1)
    finally:
        bridge.shutdown()
        server.server_close()
        shutil.rmtree(runtime, ignore_errors=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
