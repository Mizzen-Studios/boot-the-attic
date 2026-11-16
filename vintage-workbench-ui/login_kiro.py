#!/usr/bin/env python3
"""Choose a Kiro login provider in a real terminal, inside the private profile.

Authentication only: no model prompt, usage command or accounting-gate bypass.
The official CLI owns provider selection and the device authorization flow.
"""
from __future__ import annotations
import argparse
import json
import os
from pathlib import Path
import re
import selectors
import signal
import subprocess
import sys
import termios
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'kiroween-acp-bridge'))
from private_kiro import Profile, terminate, strict_object, invalid_constant

LOGIN_TIMEOUT = 600
IDENTITY_TIMEOUT = 15
IDENTITY_LIMIT = 8192
SAFE_TERMS = {'dumb', 'xterm', 'xterm-256color', 'screen', 'screen-256color',
              'tmux', 'tmux-256color', 'linux', 'vt100', 'rxvt-unicode-256color'}


class LoginError(Exception):
    """Only fixed, user-safe messages belong here."""


def parse_identity(raw):
    """Accept only observed identity shapes; never forward arbitrary CLI data."""
    if not isinstance(raw, bytes) or len(raw) > IDENTITY_LIMIT:
        raise LoginError('Account identity output was invalid or too large.')
    try:
        data = json.loads(raw.decode('utf-8'), object_pairs_hook=strict_object,
                          parse_constant=invalid_constant)
    except (ValueError, UnicodeError, RecursionError):
        raise LoginError('Account identity output was invalid.') from None
    if not isinstance(data, dict):
        raise LoginError('Account identity output was invalid.')
    kind, email = data.get('accountType'), data.get('email')
    if kind == 'SocialGoogle' and data.get('provider') == 'Google':
        provider = 'Google (SocialGoogle)'
    elif kind == 'BuilderId' and 'provider' not in data:
        provider = 'AWS Builder ID'
    else:
        raise LoginError('This CLI account identity format is not supported by this helper.')
    if (not isinstance(email, str) or not 3 <= len(email) <= 254
            or not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+", email)
            or email.count('@') != 1):
        raise LoginError('Account identity output did not contain a safe email address.')
    return {'provider': provider, 'email': email}


def read_identity_output(proc, *, clock=time.monotonic):
    """Drain at most LIMIT+1 bytes and wait only within the same fixed deadline."""
    deadline = clock() + IDENTITY_TIMEOUT
    data = bytearray()
    with selectors.DefaultSelector() as selector:
        selector.register(proc.stdout, selectors.EVENT_READ)
        while True:
            remaining = deadline - clock()
            if remaining <= 0:
                raise LoginError('Account identity check timed out.')
            for key, _ in selector.select(min(remaining, .1)):
                chunk = os.read(key.fileobj.fileno(), min(4096, IDENTITY_LIMIT + 1 - len(data)))
                if chunk:
                    data.extend(chunk)
                    if len(data) > IDENTITY_LIMIT:
                        raise LoginError('Account identity output was too large.')
                else:
                    try:
                        code = proc.wait(timeout=max(.001, deadline - clock()))
                    except subprocess.TimeoutExpired:
                        raise LoginError('Account identity check timed out.') from None
                    if code != 0:
                        raise LoginError('The CLI could not confirm the saved account identity.')
                    return bytes(data)


def terminal_environment(profile):
    env = profile.environment()
    # Only TERM is considered from the caller. No display, bus, credentials or
    # broader home access is added to the production Profile isolation.
    term = os.environ.get('TERM', 'dumb')
    env['TERM'] = term if term in SAFE_TERMS else 'dumb'
    return env


def capture_terminal_settings(stream):
    try:
        fd = stream.fileno()
        return fd, termios.tcgetattr(fd)
    except (OSError, ValueError, termios.error):
        raise LoginError('The terminal settings could not be saved. Login was not started.') from None


def restore_terminal_settings(saved):
    try:
        termios.tcsetattr(saved[0], termios.TCSANOW, saved[1])
    except (OSError, ValueError, termios.error):
        raise LoginError('The terminal settings could not be restored. Run reset in this terminal before continuing.') from None


def run_login(cli, profile_root, *, stdin=None, stdout=None, stderr=None,
              profile_factory=Profile, spawn=subprocess.Popen, cleanup=terminate):
    stdin = sys.stdin if stdin is None else stdin
    stdout = sys.stdout if stdout is None else stdout
    stderr = sys.stderr if stderr is None else stderr
    # Do this before constructing Profile or touching its path. Piped input can
    # silently choose the CLI's default provider instead of the intended one.
    if not all(getattr(stream, 'isatty', lambda: False)() for stream in (stdin, stdout, stderr)):
        raise LoginError('Open a real terminal for provider selection. Piped or redirected login is refused.')
    repo = Path(__file__).resolve().parents[1]
    if Path(profile_root).resolve().is_relative_to(repo):
        raise LoginError('The private profile must be outside the source repository and static assets.')
    terminal_settings = capture_terminal_settings(stdin)
    print('Choose your intended provider in the official Kiro menu. The same email can have different accounts and credits.', file=stdout, flush=True)
    print('This signs in only. It will not send a model request or verify free credits.', file=stdout, flush=True)
    profile = None
    old_umask = os.umask(0o077)
    try:
        profile = profile_factory(Path(profile_root), Path(cli))
        proc = None
        try:
            proc = spawn(profile.command(['login', '--use-device-flow']),
                         env=terminal_environment(profile), cwd=profile.root,
                         stdin=stdin, stdout=stdout, stderr=stderr,
                         close_fds=True, start_new_session=True, umask=0o077)
            code = proc.wait(timeout=LOGIN_TIMEOUT)
        except subprocess.TimeoutExpired:
            raise LoginError('Login timed out. It was stopped without retrying. A completed or earlier login may remain saved; its identity was not checked.') from None
        finally:
            if proc is not None:
                try:
                    cleanup(proc)
                except Exception:
                    raise LoginError('Login cleanup could not be confirmed. Stop this helper before continuing. A login may remain saved.') from None
        if code != 0:
            raise LoginError('The CLI did not complete login. No identity check or model request was sent. A completed or earlier login may remain saved.')
        proc = None
        try:
            proc = spawn(profile.command(['whoami', '--format', 'json']),
                         env=profile.environment(), cwd=profile.root,
                         stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL, close_fds=True,
                         start_new_session=True, umask=0o077)
            identity = parse_identity(read_identity_output(proc))
        except LoginError as error:
            raise LoginError(f'{error} Login may be saved, but its identity was not confirmed.') from None
        except Exception:
            raise LoginError('Account identity checking could not finish. Login may be saved, but its identity was not confirmed.') from None
        finally:
            if proc is not None:
                try:
                    cleanup(proc)
                except Exception:
                    raise LoginError('Identity-check cleanup could not be confirmed. Stop this helper before continuing. Login may remain saved.') from None
        print(f"Saved account: {identity['provider']} · {identity['email']}", file=stdout, flush=True)
        print('Check that this is the account you intended. Start serve_kiro.py with this same profile when ready.', file=stdout, flush=True)
        print('Login is not a connected chat session. Runtime safety and free-account checks still apply and may block sending.', file=stdout, flush=True)
        return identity
    finally:
        try:
            if profile is not None:
                profile.close()
        finally:
            os.umask(old_umask)
            restore_terminal_settings(terminal_settings)


def interrupt_login(*_):
    raise KeyboardInterrupt


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cli', type=Path, required=True, help='Existing official Kiro CLI; this helper installs nothing')
    parser.add_argument('--profile-root', type=Path, required=True, help='Private Second Life profile outside the repository; never an existing general Kiro home')
    args = parser.parse_args(argv)
    previous = {sig: signal.signal(sig, interrupt_login) for sig in (signal.SIGTERM, signal.SIGHUP)}
    try:
        run_login(args.cli, args.profile_root)
        return 0
    except KeyboardInterrupt:
        print('Login cancelled. No automatic retry was made; an already completed login may remain saved.', file=sys.stderr)
        return 130
    except LoginError as error:
        print(str(error), file=sys.stderr)
        return 1
    except Exception:
        # Paths, raw CLI diagnostics and credential data do not belong in errors.
        print('The private login helper could not finish. Check the official CLI and private profile setup. No automatic retry was made. An earlier or completed login may remain saved.', file=sys.stderr)
        return 1
    finally:
        for sig, handler in previous.items():
            signal.signal(sig, handler)


if __name__ == '__main__':
    raise SystemExit(main())
