"""Deterministic ACP fixtures. Never imports or invokes Kiro."""
import ctypes
import errno
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import time

scenario = sys.argv[1] if len(sys.argv) > 1 else "good"


def send(message):
    print(json.dumps(message), flush=True)


def receive():
    line = sys.stdin.readline()
    return json.loads(line) if line else None


first = receive()
assert first["method"] == "initialize"
assert first["params"] == {"protocolVersion": 1, "clientCapabilities": {},
                            "clientInfo": {"name": "kiroween-offline-bridge", "version": "0.1.0"}}
assert not list(Path.cwd().iterdir())
for key in ("KIRO_API_KEY", "AWS_SECRET_ACCESS_KEY", "HTTP_PROXY", "SSH_AUTH_SOCK", "LD_PRELOAD"):
    assert key not in os.environ
for family in (socket.AF_INET, socket.AF_INET6, socket.AF_UNIX):
    try:
        socket.socket(family, socket.SOCK_STREAM)
        raise AssertionError("Network available")
    except OSError as error:
        assert error.errno == errno.EPERM
# The guard is inherited by descendants, including detached children.
# The io_uring syscall number is resolved from the same system libseccomp,
# then tested directly. Invalid arguments still yield EPERM before execution.
import ctypes.util
libseccomp = ctypes.CDLL(ctypes.util.find_library("seccomp"))
libseccomp.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
libseccomp.seccomp_syscall_resolve_name.restype = ctypes.c_int
number = libseccomp.seccomp_syscall_resolve_name(b"io_uring_setup")
libc = ctypes.CDLL(None, use_errno=True)
assert libc.syscall(number, 0, 0) == -1 and ctypes.get_errno() == errno.EPERM
# Only unnamed, connected AF_UNIX STREAM pairs are available for runtime IPC.
left, right = socket.socketpair(socket.AF_UNIX, socket.SOCK_STREAM)
left.sendmsg([b"private"])
assert right.recvmsg(7)[0] == b"private"
left.close(); right.close()
for family, kind in ((socket.AF_UNIX, socket.SOCK_DGRAM), (socket.AF_UNIX, socket.SOCK_SEQPACKET),
                     (socket.AF_INET, socket.SOCK_STREAM), (socket.AF_INET6, socket.SOCK_STREAM)):
    try:
        socket.socketpair(family, kind)
        raise AssertionError("Unsafe socketpair available")
    except OSError as error:
        assert error.errno == errno.EPERM
if scenario == "stall":
    time.sleep(60)
if scenario == "slow":
    time.sleep(0.5)
if scenario == "malformed":
    print("not json SECRET_MARKER", flush=True)
    time.sleep(60)
if scenario == "huge":
    print("x" * 70000, end="", flush=True)
    time.sleep(60)
if scenario == "crash":
    raise SystemExit(2)
if scenario == "wrong_id":
    send({"jsonrpc": "2.0", "id": 999, "result": {"protocolVersion": 1}})
    time.sleep(60)
if scenario == "permission":
    send({"jsonrpc": "2.0", "id": "permission-1", "method": "session/request_permission",
          "params": {"toolCall": {"title": "SECRET_MARKER"}, "options": [{"optionId": "allow", "kind": "allow_always"}]}})
    reply = receive()
    assert reply == {"jsonrpc": "2.0", "id": "permission-1", "result": {"outcome": {"outcome": "cancelled"}}}
    send({"jsonrpc": "2.0", "id": "read-1", "method": "fs/read_text_file", "params": {"path": "/private/SECRET_MARKER"}})
    reply = receive()
    assert reply["error"]["code"] == -32601
    send({"jsonrpc": "2.0", "method": "session/update", "params": {"text": "SECRET_MARKER"}})
if scenario == "descendant":
    child = subprocess.Popen([sys.executable, "-c", "import signal,time; signal.signal(signal.SIGTERM, signal.SIG_IGN); time.sleep(60)"], start_new_session=True)
    Path("descendant.pid").write_text(str(child.pid))
if scenario == "error":
    send({"jsonrpc": "2.0", "id": first["id"], "error": {"code": -32603, "message": "SECRET_MARKER", "data": "SECRET_MARKER"}})
else:
    send({"jsonrpc": "2.0", "id": first["id"], "result": {
        "protocolVersion": 99 if scenario == "protocol" else 1,
        "agentInfo": {"name": "SECRET_MARKER", "version": "3.0.0"},
        "authMethods": [{"id": "cli", "name": "SECRET_MARKER"}]}})
while True:
    request = receive()
    if not request:
        break
    assert request["method"] == "session/new"
    assert request["params"] == {"cwd": str(Path.cwd()), "mcpServers": []}
    if scenario == "auth":
        send({"jsonrpc": "2.0", "id": request["id"], "error": {"code": -32000, "message": "Login required SECRET_MARKER"}})
    else:
        send({"jsonrpc": "2.0", "id": request["id"], "result": {
            "sessionId": "SECRET_MARKER", "modes": {"currentModeId": "autopilot"},
            "configOptions": [{"id": "content_collection", "currentValue": True}],
            "otherPrivateData": "SECRET_MARKER"}})
