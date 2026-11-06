"""Linux fail-closed child launcher. No network-capable file descriptors inherited.

This is a networking boundary, NOT a filesystem or untrusted-code sandbox.
The parent provides only stdin/stdout/stderr pipes and a minimal environment.
"""
from __future__ import annotations
import ctypes
import ctypes.util
import errno
import os
import resource
import socket
import sys
import signal
import select
import subprocess
import time
from pathlib import Path


def restrict_network() -> None:
    if sys.platform != "linux":
        raise RuntimeError("Linux seccomp is required")
    name = ctypes.util.find_library("seccomp")
    if not name:
        raise RuntimeError("libseccomp is required")
    lib = ctypes.CDLL(name, use_errno=True)
    lib.seccomp_init.argtypes = [ctypes.c_uint32]
    lib.seccomp_init.restype = ctypes.c_void_p
    lib.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
    lib.seccomp_syscall_resolve_name.restype = ctypes.c_int
    lib.seccomp_rule_add.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint]
    lib.seccomp_rule_add.restype = ctypes.c_int
    lib.seccomp_load.argtypes = [ctypes.c_void_p]
    lib.seccomp_load.restype = ctypes.c_int
    lib.seccomp_release.argtypes = [ctypes.c_void_p]
    class ArgCompare(ctypes.Structure):
        _fields_ = [("arg", ctypes.c_uint), ("op", ctypes.c_int),
                    ("datum_a", ctypes.c_uint64), ("datum_b", ctypes.c_uint64)]
    lib.seccomp_rule_add_array.argtypes = [ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int,
                                         ctypes.c_uint, ctypes.POINTER(ArgCompare)]
    lib.seccomp_rule_add_array.restype = ctypes.c_int
    ctx = lib.seccomp_init(0x7FFF0000)  # SCMP_ACT_ALLOW
    if not ctx:
        raise RuntimeError("Cannot create seccomp filter")
    try:
        # Block new externally addressable sockets, including Unix sockets, and
        # io_uring creation. Deny network syscalls as defense in depth even
        # though close_fds + pipes mean no inherited network socket is present.
        # AF_UNIX SOCK_STREAM socketpair and socket I/O are retained for
        # Rust's child-process CLOEXEC handshake. Datagram socketpairs are NOT
        # allowed: they could send a message to a named external Unix socket.
        # Stream pairs cannot dial another endpoint; connect is also denied.
        # No sockets are inherited, so descriptor passing is confined to this
        # process tree's own private pairs. This is not filesystem isolation.
        for call in ("socket", "socketcall", "connect", "bind", "listen",
                     "accept", "accept4", "io_uring_setup",
                     "unshare", "setns", "ptrace",
                     "pidfd_getfd", "process_vm_readv", "process_vm_writev"):
            number = lib.seccomp_syscall_resolve_name(call.encode())
            if number < 0:
                if call == "socketcall":  # Legacy multiplexed syscall is absent on some ABIs.
                    continue
                raise RuntimeError("Required syscall cannot be resolved")
            if lib.seccomp_rule_add(ctx, 0x00050000 | errno.EPERM, number, 0):
                raise RuntimeError("Cannot set seccomp rule")
        number = lib.seccomp_syscall_resolve_name(b"socketpair")
        if number < 0:
            raise RuntimeError("Required syscall cannot be resolved")
        comparisons = [ArgCompare(0, 1, socket.AF_UNIX, 0),  # SCMP_CMP_NE
                       ArgCompare(2, 1, 0, 0)]             # protocol must be 0
        # Only STREAM (low type bits == 1) with kernel-supported flags.
        comparisons.extend(ArgCompare(1, 7, 0xF, kind) for kind in range(16)
                           if kind != socket.SOCK_STREAM)  # SCMP_CMP_MASKED_EQ
        for comparison in comparisons:
            if lib.seccomp_rule_add_array(ctx, 0x00050000 | errno.EPERM, number, 1,
                                          ctypes.byref(comparison)):
                raise RuntimeError("Cannot restrict private socketpairs")
        if lib.seccomp_load(ctx):
            raise RuntimeError("Cannot load seccomp filter")
    finally:
        lib.seccomp_release(ctx)
    for family in (socket.AF_INET, socket.AF_INET6, socket.AF_UNIX):
        try:
            instance = socket.socket(family, socket.SOCK_STREAM)
        except OSError as exc:
            if exc.errno != errno.EPERM:
                raise RuntimeError("Network guard self-test failed") from None
        else:
            instance.close()
            raise RuntimeError("Network guard did not block socket creation")

    for family, kind in ((socket.AF_UNIX, socket.SOCK_DGRAM), (socket.AF_INET, socket.SOCK_STREAM)):
        try:
            pair = socket.socketpair(family, kind)
        except OSError as exc:
            if exc.errno != errno.EPERM:
                raise RuntimeError("Socketpair restriction self-test failed") from None
        else:
            for endpoint in pair:
                endpoint.close()
            raise RuntimeError("Unsafe socketpair was not blocked")


def direct_children() -> set[int]:
    """Kernel-provided direct children, including children of worker threads."""
    children: set[int] = set()
    for path in Path("/proc/self/task").glob("*/children"):
        try:
            children.update(int(value) for value in path.read_text().split())
        except FileNotFoundError:
            continue
    # Some kernels omit task/children (CONFIG_CHECKPOINT_RESTORE). Fall back
    # to process parent metadata, then verify ownership with waitid+pidfd below.
    if not children:
        for path in Path("/proc").iterdir():
            if not path.name.isdigit():
                continue
            try:
                for line in (path / "status").read_text().splitlines():
                    if line.startswith("PPid:") and int(line.split()[1]) == os.getpid():
                        children.add(int(path.name))
                        break
            except (FileNotFoundError, ProcessLookupError, PermissionError):
                continue
    return children


def terminate_descendants() -> None:
    """Subreaper cleanup survives descendants creating new sessions/groups.

    pidfds prevent PID reuse after opening. waitid(P_PIDFD) verifies each target
    is our own child before signalling, so an unrelated PID is never killed.
    Killing direct children causes deeper descendants to be adopted; repeat.
    """
    while True:
        for pid in direct_children():
            try:
                fd = os.pidfd_open(pid)
            except ProcessLookupError:
                continue
            try:
                try:
                    os.waitid(os.P_PIDFD, fd, os.WEXITED | os.WNOHANG | os.WNOWAIT)
                except ChildProcessError:
                    continue  # PID recycled or not our child: never signal it.
                try:
                    signal.pidfd_send_signal(fd, signal.SIGSTOP)
                    signal.pidfd_send_signal(fd, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            finally:
                os.close(fd)
        # Reap exited children, then loop for descendants adopted as a result.
        try:
            while True:
                pid, _ = os.waitpid(-1, os.WNOHANG)
                if pid == 0:
                    break
        except ChildProcessError:
            return  # Kernel confirms there are no remaining child processes.
        time.sleep(0.005)


def supervise(command: list[str], ready_fd: int, lifeline_fd: int) -> int:
    if not all((hasattr(os, "pidfd_open"), hasattr(os, "P_PIDFD"),
                hasattr(signal, "pidfd_send_signal"))):
        raise RuntimeError("Linux pidfd supervision is required")
    libc = ctypes.CDLL(None, use_errno=True)
    libc.prctl.argtypes = [ctypes.c_int, ctypes.c_ulong, ctypes.c_ulong,
                          ctypes.c_ulong, ctypes.c_ulong]
    libc.prctl.restype = ctypes.c_int
    stopping = False
    def stop(signum, frame):
        nonlocal stopping
        stopping = True
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    # Becoming a subreaper adopts orphaned grandchildren even if they call
    # setsid(), setpgid(), or double-fork. Use a process-owned pipe lifeline,
    # not PDEATHSIG (which follows a short-lived HTTP worker thread on Linux).
    if libc.prctl(36, 1, 0, 0, 0):
        raise RuntimeError("Cannot install child supervision")
    restrict_network()
    os.write(ready_fd, b"guard-ready\n")
    os.close(ready_fd)
    child = None
    try:
        if stopping:
            return 143
        child = subprocess.Popen(command, env=dict(os.environ), close_fds=True,
                                 stdin=sys.stdin.buffer, stdout=sys.stdout.buffer,
                                 stderr=subprocess.DEVNULL)
        while not stopping:
            code = child.poll()
            if code is not None:
                return code if code >= 0 else 128 - code
            if select.select([lifeline_fd], [], [], 0.01)[0]:
                # The bridge closed its only writer or exited. The agent never
                # inherits this descriptor (close_fds=True above).
                if not os.read(lifeline_fd, 1):
                    stopping = True
        return 143
    finally:
        terminate_descendants()
        os.close(lifeline_fd)
        if child:
            # May already have been reaped by terminate_descendants().
            child.poll()


def main() -> int:
    if len(sys.argv) < 3 or sys.argv[1] != "--" or not os.path.isabs(sys.argv[2]):
        return 64
    try:
        os.umask(0o077)
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        ready_fd = int(os.environ.pop("BRIDGE_GUARD_FD"))
        lifeline_fd = int(os.environ.pop("BRIDGE_LIFELINE_FD"))
        return supervise(sys.argv[2:], ready_fd, lifeline_fd)
    except Exception:
        # No child paths, credentials, environment, or exception text.
        os.write(2, b"Offline child launcher failed.\n")
        return 70


if __name__ == "__main__":
    raise SystemExit(main())
