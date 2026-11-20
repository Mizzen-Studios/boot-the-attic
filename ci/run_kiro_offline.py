#!/usr/bin/env python3
"""Repeatable local CI for Kiro and Learning. Never invokes the Kiro CLI.

Uses already-installed Python/Node and vendored assets. Fake peers use local
pipes/loopback. This is a trusted-test runner, not a network/filesystem sandbox.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class Suite:
    name: str
    cwd: str
    command: tuple[str, ...]
    evidence: str


def suites() -> tuple[Suite, ...]:
    result = [Suite('runner-contract', '.', ('python', '-m', 'unittest', 'discover',
                    '-s', 'ci/tests', '-v'), 'offline runner unit tests'),
              Suite('development-packet', '.', ('python', '-m', 'unittest', 'discover',
                    '-s', 'tools/tests', '-p', 'test_prepare_kiro_development.py', '-v'),
                    'bounded local preparation only, no Kiro request'),
              Suite('provenance-audit', '.', ('python', '-m', 'unittest', 'discover',
                    '-s', 'tools/tests', '-p', 'test_audit_kiro_provenance.py', '-v'),
                    'deterministic provenance fixtures; no Kiro or account calls'),
              Suite('checkpoint-manifest', '.',
                    ('python', 'vintage-workbench-ui/tests/test_checkpoint_manifest.py'),
                    'all tracked-file hashes against the checkpoint manifest'),
              Suite('acp-policy-http', 'kiroween-acp-bridge',
                    ('python', '-m', 'unittest', 'discover', '-s', 'tests', '-v'),
                    'fake ACP peers, real local HTTP/pipes and OS isolation')]
    for name in ('private_kiro_ui', 'creation_kiro_integration', 'kiro_readiness_ui',
                 'kiro_proposals', 'learning_ui', 'seven_system_learning_integration'):
        result.append(Suite(name, '.', ('node', f'vintage-workbench-ui/tests/test_{name}.cjs'),
                            'deterministic UI/contract tests, not browser acceptance'))
    for name in ('kiro_proposal_runtime', 'learning_state', 'learning_native',
                 'learning_palettes', 'learning_expansion_runtime', 'learning_expansion_dos'):
        result.append(Suite(name, '.', ('node', f'vintage-workbench-ui/tests/test_{name}.mjs'),
                            'local state or production assembler/CPU tests; model replies are fixtures'))
    return tuple(result)


def child_environment(home: Path) -> dict[str, str]:
    """Do not inherit account credentials, proxies or evidence-writing switches."""
    env = {key: os.environ[key] for key in ('PATH', 'LANG', 'LC_ALL', 'TZ') if key in os.environ}
    env.update(HOME=str(home), TMPDIR=str(home), XDG_CONFIG_HOME=str(home / 'config'),
               XDG_CACHE_HOME=str(home / 'cache'), XDG_DATA_HOME=str(home / 'data'),
               PYTHONDONTWRITEBYTECODE='1', PYTHONNOUSERSITE='1', NO_COLOR='1')
    return env


def has_skips(output: str) -> bool:
    return bool(re.search(r'\bskipped=[1-9]\d*\b|^[#ℹ] (?:skipped|todo) [1-9]\d*\b|^ok \d+.*# (?:SKIP|TODO)\b',
                          output, re.MULTILINE | re.IGNORECASE))


def run_suite(suite: Suite, output_dir: Path, env: dict[str, str], timeout: int) -> dict:
    command = [sys.executable if item == 'python' else item for item in suite.command]
    start = time.monotonic()
    log_path = output_dir / f'{suite.name}.log'
    status, exit_code = 'failed', None
    with log_path.open('x', encoding='utf-8') as log:
        os.chmod(log_path, 0o600)
        try:
            process = subprocess.Popen(command, cwd=ROOT / suite.cwd, env=env,
                                       stdin=subprocess.DEVNULL, stdout=log,
                                       stderr=subprocess.STDOUT, start_new_session=True)
            try:
                exit_code = process.wait(timeout=timeout)
                status = 'passed' if exit_code == 0 else 'failed'
            except subprocess.TimeoutExpired:
                status = 'timeout'
            finally:
                # A completed suite must not leave descendants mutating the
                # checkout or evidence after the gate records its result.
                # start_new_session confines this cleanup to this suite.
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                process.wait()
        except OSError as error:
            log.write(f'Runner could not start this local test: {type(error).__name__}\n')
    if status == 'passed':
        output = log_path.read_text(encoding='utf-8', errors='replace')
        if has_skips(output):
            status = 'incomplete_skips'
        elif suite.command[:4] == ('python', '-m', 'unittest', 'discover'):
            # Some supported Python versions exit zero when no tests are found.
            # Standalone assertion scripts are not required to emit this footer.
            if not re.search(r'^Ran [1-9]\d* tests? in ', output, re.MULTILINE):
                status = 'incomplete_no_tests'
    return {'name': suite.name, 'command': list(suite.command), 'cwd': suite.cwd,
            'status': status, 'exitCode': exit_code, 'seconds': round(time.monotonic() - start, 3),
            'evidenceScope': suite.evidence, 'log': log_path.name}


def source_identity(env: dict[str, str]) -> dict:
    """Read-only checkout context; never expose remote URLs or local filenames."""
    try:
        head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, env=env,
                                       stderr=subprocess.DEVNULL, timeout=10).decode().strip()
        dirty = subprocess.check_output(['git', 'status', '--porcelain'], cwd=ROOT, env=env,
                                        stderr=subprocess.DEVNULL, timeout=10)
        if not re.fullmatch(r'[0-9a-f]{40,64}', head):
            raise ValueError('Invalid object ID')
        return {'commit': head, 'workingTreeDirty': bool(dirty),
                'note': 'Dirty checkout results are not evidence for an unchanged commit.'}
    except (OSError, ValueError, subprocess.SubprocessError):
        return {'commit': None, 'workingTreeDirty': None, 'note': 'Git identity unavailable.'}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--list', action='store_true', help='List fixed suites without running them')
    parser.add_argument('--report-dir', type=Path, help='New local directory; never overwrite an existing one')
    parser.add_argument('--timeout', type=int, default=240, help='Per-suite deadline in seconds (1–900)')
    args = parser.parse_args(argv)
    if args.list:
        for suite in suites():
            print(f'{suite.name}: {" ".join(suite.command)} (cwd: {suite.cwd})')
        return 0
    if not 1 <= args.timeout <= 900:
        parser.error('--timeout must be between 1 and 900')
    if sys.platform != 'linux' or sys.version_info < (3, 11) or not shutil.which('node'):
        print('Requires Linux, Python 3.11+ and installed Node. Nothing was installed.', file=sys.stderr)
        return 2
    if not Path('/usr/bin/bwrap').is_file():
        print('Requires existing /usr/bin/bwrap for the real isolation tests. Nothing was installed.', file=sys.stderr)
        return 2
    if args.report_dir is None:
        output_dir = Path(tempfile.mkdtemp(prefix='second-life-kiro-ci-'))
    else:
        output_dir = args.report_dir.absolute()
        try:
            output_dir.mkdir(mode=0o700)
        except OSError:
            print('Report directory must be a new writable path with an existing parent.', file=sys.stderr)
            return 2
    os.chmod(output_dir, 0o700)
    report = {'schemaVersion': 1, 'startedAt': datetime.now(timezone.utc).isoformat(),
              'status': 'running', 'liveKiroInferencePerformed': False,
              'realBrowserAcceptancePerformed': False, 'cloudCiEnabled': False,
              'billingOrCredentialsChanged': False,
              'scope': 'Scoped local Kiro/Learning CI, not a full product or live-account acceptance run.',
              'activeSuite': None, 'suites': []}
    report_path = output_dir / 'report.json'

    def save_report() -> None:
        pending = output_dir / '.report.json.tmp'
        pending.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
        os.chmod(pending, 0o600)
        pending.replace(report_path)

    save_report()
    print(f'Local report: {output_dir}', flush=True)
    try:
        with tempfile.TemporaryDirectory(prefix='second-life-ci-home-') as home:
            env = child_environment(Path(home))
            report['sourceAtStart'] = source_identity(env)
            save_report()
            for suite in suites():
                report['activeSuite'] = suite.name
                save_report()
                result = run_suite(suite, output_dir, env, args.timeout)
                report['suites'].append(result)
                report['activeSuite'] = None
                save_report()
                print(f'{result["status"]}: {suite.name} ({result["seconds"]}s)', flush=True)
            report['sourceAtEnd'] = source_identity(env)
        report['status'] = 'passed' if report['suites'] and all(
            result['status'] == 'passed' for result in report['suites']) else 'failed'
    except KeyboardInterrupt:
        report.update(status='interrupted', runnerError='KeyboardInterrupt: checks did not complete.')
    except Exception as error:
        report.update(status='failed', runnerError=type(error).__name__)
    finally:
        report['completedAt'] = datetime.now(timezone.utc).isoformat()
        save_report()
    print(f'{report["status"]}: {len(report["suites"])} configured suites. No live Kiro request.', flush=True)
    return 0 if report['status'] == 'passed' else 1


if __name__ == '__main__':
    raise SystemExit(main())

