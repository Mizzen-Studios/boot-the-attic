#!/usr/bin/env python3
"""Run the product's offline review gate in a disposable local checkout.

No network, installation, live Kiro or GitHub API is invoked by this runner.
Trusted repository tests can use localhost and write artifacts in the retained
checkout. This is isolation from the working tree, not a security sandbox.
"""
from __future__ import annotations
import sys
sys.dont_write_bytecode = True

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_kiro_offline as offline

ROOT = Path(__file__).resolve().parents[1]
BROWSER_TESTS = frozenset({
    'test_ghost_byte_browser.cjs', 'test_first_success_browser.cjs',
    'test_private_kiro_browser.cjs', 'test_room_fallback_browser.cjs',
    'test_spectrum_browser.cjs', 'test_mobile_editor_browser.cjs',
})
RETIRED_TESTS = frozenset({'test_server.py', 'test_live_api.py', 'test_live_dos.py'})
NODE_FLAGS = ('--wasm-num-compilation-tasks=0', '--no-wasm-tier-up')


def suites(root: Path):
    result = [
        offline.Suite('manifest', '.', ('python', 'vintage-workbench-ui/tests/test_checkpoint_manifest.py'), 'Exact tracked file set and hashes before tests'),
        offline.Suite('ci-contracts', '.', ('python', '-m', 'unittest', 'discover', '-s', 'ci/tests', '-v'), 'Runner and fake native ACP review contracts'),
        offline.Suite('development-tools', '.', ('python', '-m', 'unittest', 'discover', '-s', 'tools/tests', '-v'), 'Local development tools only'),
        offline.Suite('bridge', 'kiroween-acp-bridge', ('python', '-m', 'unittest', 'discover', '-s', 'tests', '-v'), 'Fake ACP, loopback HTTP and real OS isolation'),
    ]
    bridge_node_tests = sorted(str(p.relative_to(root)) for p in (root / 'kiroween-acp-bridge/tests').glob('test_*')
                               if p.is_file() and p.suffix in {'.mjs', '.cjs'})
    # Do not invoke bare `node --test`: it would discover unrelated files when
    # this directory has no Node tests. Always enumerate the intended contracts.
    if bridge_node_tests:
        result.append(offline.Suite('bridge-node-contracts', '.', ('node', *NODE_FLAGS, '--test', '--test-reporter=tap', '--test-concurrency=1', *bridge_node_tests), 'Offline bridge/hosted-worker contracts with doubles; no live Kiro or cloud provisioning'))
    tests = sorted(str(p.relative_to(root)) for p in (root / 'vintage-workbench-ui/tests').glob('test_*')
                   if p.suffix in {'.mjs', '.cjs'} and p.name not in BROWSER_TESTS)
    result.append(offline.Suite('node-product', '.', ('node', *NODE_FLAGS, '--test', '--test-reporter=tap', '--test-concurrency=1', *tests), 'Configured-host native compiler/CPU and deterministic UI tests, not browser acceptance'))
    for p in sorted((root / 'vintage-workbench-ui/tests').glob('test_*.py')):
        if p.name not in RETIRED_TESTS | {'test_checkpoint_manifest.py'}:
            result.append(offline.Suite(p.stem, '.', ('python', str(p.relative_to(root))), 'Current product Python package/route/documentation checks'))
    result.extend([
        offline.Suite('firmware', '.', ('python', 'vintage-workbench-ui/native/c64/verify-firmware.py'), 'Replacement C64 firmware verification'),
        offline.Suite('licence-index', '.', ('python', 'vintage-workbench-ui/scripts/build-licence-index.py', '--check'), 'Licence index consistency, not release clearance'),
    ])
    return tuple(result)


def git(root, env, *args):
    return subprocess.check_output(['git', '-c', 'core.hooksPath=/dev/null', *args], cwd=root, env=env, stderr=subprocess.PIPE, timeout=90).decode().strip()


def identity(root, env):
    return {'commit': git(root, env, 'rev-parse', 'HEAD'),
            'tree': git(root, env, 'rev-parse', 'HEAD^{tree}'),
            'dirty': bool(git(root, env, 'status', '--porcelain'))}


def generated_inventory(checkout, env, source_commit):
    names = set(filter(None, git(checkout, env, 'diff', '--name-only', '-z', source_commit, '--').split('\0')))
    names.update(filter(None, git(checkout, env, 'ls-files', '--others', '--exclude-standard', '-z').split('\0')))
    names.update(filter(None, git(checkout, env, 'ls-files', '--others', '--ignored', '--exclude-standard', '-z').split('\0')))
    records = []
    for name in sorted(names):
        path = checkout / name
        # Python bytecode is the only permitted ignored cache class.
        cache = '__pycache__' in Path(name).parts and Path(name).suffix == '.pyc'
        record = {'path': name, 'allowedEvidenceOutput': name.startswith('vintage-workbench-ui/artifacts/'), 'allowedBytecodeCache': cache}
        if path.is_file() and not path.is_symlink():
            data = path.read_bytes()
            record.update(bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
        else:
            record['status'] = 'missing-or-nonregular'
            record['allowedEvidenceOutput'] = False
            record['allowedBytecodeCache'] = False
        records.append(record)
    return records


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--list', action='store_true')
    parser.add_argument('--report-dir', type=Path, help='New directory outside the source checkout; retained with logs and generated evidence')
    parser.add_argument('--timeout', type=int, default=600, help='Per-suite seconds, 1–900')
    args = parser.parse_args(argv)
    if args.list:
        print(json.dumps({'suites': [s.__dict__ for s in suites(ROOT)], 'excludedBrowserTests': sorted(BROWSER_TESTS), 'excludedRetiredTests': sorted(RETIRED_TESTS)}, indent=2))
        return 0
    if not 1 <= args.timeout <= 900:
        parser.error('--timeout must be between 1 and 900')
    if sys.platform != 'linux' or sys.version_info < (3, 11) or not shutil.which('node') or not Path('/usr/bin/bwrap').is_file():
        print('Requires existing Linux, Python 3.11+, Node and /usr/bin/bwrap. Nothing installed.', file=sys.stderr)
        return 2
    with tempfile.TemporaryDirectory(prefix='second-life-dev-home-') as home:
        env = offline.child_environment(Path(home))
        try:
            source = identity(ROOT, env)
            if source['dirty']:
                raise ValueError('Commit or separately preserve working changes first; this gate verifies a clean commit.')
            output = args.report_dir.absolute() if args.report_dir else Path(tempfile.mkdtemp(prefix='second-life-dev-checks-'))
            if output.resolve().is_relative_to(ROOT.resolve()):
                raise ValueError('Report directory must be outside the source checkout.')
            if args.report_dir:
                output.mkdir(mode=0o700)
            os.chmod(output, 0o700)
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            print(f'Cannot start review gate: {error}', file=sys.stderr)
            return 2
        report = {'schemaVersion': 1, 'status': 'running', 'source': source,
                  'startedAt': datetime.now(timezone.utc).isoformat(),
                  'liveKiroInferencePerformed': False, 'browserAcceptancePerformed': False,
                  'executedInGitHubActions': os.environ.get('GITHUB_ACTIONS') == 'true',
                  'hostedCiConfiguredByRunner': False, 'billingVerified': False,
                  'scope': 'Offline configured-host product review gate; no live service, browser/device, public release or default-host acceptance.',
                  'excludedBrowserTests': sorted(BROWSER_TESTS), 'excludedRetiredTests': sorted(RETIRED_TESTS), 'suites': []}
        def save():
            (output / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        save()
        print(f'Local report and disposable checkout: {output}', flush=True)
        try:
            checkout = output / 'checkout'
            git(ROOT, env, 'clone', '--no-hardlinks', '--no-checkout', '--quiet', str(ROOT), str(checkout))
            git(checkout, env, 'checkout', '--quiet', '--detach', source['commit'])
            if identity(checkout, env) != source:
                raise ValueError('Disposable checkout identity differs from source.')
            offline.ROOT = checkout
            env.update(WORKSPACE_TEST_NASM='1', GAMEBOY_TEST_ROM=str(checkout / 'vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb'), PYTHONPATH=str(checkout / 'vintage-workbench-ui'))
            for suite in suites(checkout):
                result = offline.run_suite(suite, output, env, args.timeout)
                report['suites'].append(result)
                save()
                print(f'{result["status"]}: {suite.name} ({result["seconds"]}s)', flush=True)
            report['generatedFiles'] = generated_inventory(checkout, env, source['commit'])
            report['checkoutAtEnd'] = identity(checkout, env)
            report['sourceAtEnd'] = identity(ROOT, env)
            passed = all(s['status'] == 'passed' for s in report['suites'])
            passed &= report['sourceAtEnd'] == source
            passed &= all(report['checkoutAtEnd'][key] == source[key] for key in ('commit', 'tree'))
            passed &= all(f['allowedEvidenceOutput'] or f['allowedBytecodeCache'] for f in report['generatedFiles'])
            report['status'] = 'passed' if passed else 'failed'
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            report.update(status='failed', runnerError=f'{type(error).__name__}: {error}')
        finally:
            offline.ROOT = ROOT
        report['completedAt'] = datetime.now(timezone.utc).isoformat()
        save()
        print(f'{report["status"]}: {len(report["suites"])} configured suites; no live Kiro request.', flush=True)
        return 0 if report['status'] == 'passed' else 1


if __name__ == '__main__':
    raise SystemExit(main())
