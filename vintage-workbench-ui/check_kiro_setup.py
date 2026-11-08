#!/usr/bin/env python3
"""Read-only local setup checks. Never launches Kiro, a sandbox or a network request."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import stat
import sys

REPOSITORY = Path(__file__).resolve().parents[1]
MARKER = b'second-life-private-v1\n'
LIMITS = (
    'These are filesystem and platform checks only, not a working-service verdict. '
    'CLI version/provenance, runtime availability, namespace isolation, profile '
    'locking/configuration, network access, login, free usage and chat are not tested. '
    'Nothing is installed, created, changed, signed in or sent.'
)


def executable(path):
    """Inspect metadata only; do not execute even a --version command."""
    try:
        return path.is_absolute() and path.resolve(strict=True).is_file() and os.access(path, os.X_OK)
    except (OSError, RuntimeError):
        return False


def profile_check(root, repository=REPOSITORY):
    if not root.is_absolute() or '..' in root.parts:
        return False, 'Choose an absolute profile path without .. components.'
    try:
        if any(path.is_symlink() for path in (root, *root.parents)):
            return False, 'Choose a profile path with no symbolic-link components.'
        if root.resolve().is_relative_to(repository.resolve()):
            return False, 'The private profile must be outside the source repository.'
        if not root.exists():
            if not root.parent.is_dir() or not os.access(root.parent, os.W_OK | os.X_OK):
                return False, 'The new profile needs an existing, writable parent directory.'
            return True, 'New profile path is eligible. This check has not created it.'
        info = root.stat()
        if (not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid()
                or info.st_mode & 0o077):
            return False, 'An existing profile must be an owner-only directory belonging to you.'
        # Read only the dedicated profile marker, never credentials, logs or chats.
        fd = os.open(root / '.second-life-profile', os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, 'rb') as stream:
            info = os.fstat(stream.fileno())
            if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                    or info.st_mode & 0o077 or info.st_nlink != 1 or info.st_size != len(MARKER)):
                return False, 'Existing directory is not a valid dedicated Second Life profile. Choose a NEW path; do not alter another Kiro home.'
            if stream.read(len(MARKER) + 1) != MARKER:
                return False, 'Existing directory has an invalid profile marker. Choose a NEW path; do not copy credentials.'
        return True, 'Dedicated profile marker is valid. Lock, internal files and saved login are not checked.'
    except (OSError, RuntimeError):
        return False, 'Cannot validate a dedicated profile here. Choose a NEW path with an existing writable parent; never an existing Kiro home.'


def inspect_setup(cli, profile, *, bwrap=Path('/usr/bin/bwrap'), platform=None, version=None):
    platform = sys.platform if platform is None else platform
    version = sys.version_info if version is None else version
    rows = []
    def check(name, passed, message):
        rows.append({'check': name, 'status': 'pass' if passed else 'blocked', 'message': message})
    linux = platform == 'linux'
    check('platform', linux, 'The private service requires Linux. The browser-only workroom does not.')
    check('python', tuple(version[:2]) >= (3, 11), 'Python 3.11 or newer is required for the private service.')
    check('cli_file', executable(cli), 'An executable file must exist at the absolute --cli path. Install the official Kiro CLI V3 yourself; its version and provenance are not verified by this check.')
    check('bubblewrap_file', executable(bwrap), 'The service requires executable /usr/bin/bwrap and working user/PID namespaces. File presence does not prove isolation works; never bypass a sandbox failure.')
    if linux and tuple(version[:2]) >= (3, 11):
        passed, message = profile_check(profile)
        check('profile_path', passed, message)
    else:
        check('profile_path', False, 'Profile validation requires Linux and Python 3.11+. No profile has been opened or created.')
    return {'schemaVersion': 1, 'staticChecks': 'passed' if all(row['status'] == 'pass' for row in rows) else 'blocked',
            'liveChecksPerformed': False, 'checks': rows, 'limits': LIMITS}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cli', type=Path, required=True, help='Absolute path to an existing official Kiro CLI V3; never executed by this check')
    parser.add_argument('--profile-root', type=Path, required=True, help='NEW absolute path outside the repository, or an existing dedicated Second Life profile')
    parser.add_argument('--json', action='store_true', help='Print structured results instead of plain text')
    args = parser.parse_args(argv)
    report = inspect_setup(args.cli, args.profile_root)
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print('SECOND LIFE · passive Kiro setup check')
        for row in report['checks']:
            print(f"{row['status'].upper()} {row['check']}: {row['message']}")
        print(report['limits'])
        print('Next: review KIRO-PRIVATE.md before starting serve_kiro.py. A pass is not live-account acceptance.')
    return 0 if report['staticChecks'] == 'passed' else 1


if __name__ == '__main__':
    raise SystemExit(main())
