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
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_kiro_offline as offline

ROOT = Path(__file__).resolve().parents[1]
BROWSER_TESTS = frozenset({
    'test_ghost_byte_browser.cjs', 'test_first_success_browser.cjs',
    'test_private_kiro_browser.cjs', 'test_room_fallback_browser.cjs',
    'test_spectrum_browser.cjs', 'test_mobile_editor_browser.cjs',
    # Native Playwright/Chrome opt-in scripts; they cannot run in the offline gate.
    'test_room_actual_entry_webgl.cjs', 'test_room_webgl.cjs',
    'test_room_installed_webgl.cjs', 'test_room_overlap_webgl.cjs',
    'test_room_teardown_transitions_webgl.cjs',
    'test_atari2600_optical_browser.cjs', 'test_atari_rf_b_browser.cjs',
})
# Historical studies require external evidence assets, unlike product tests.
OPT_IN_ASSET_STUDIES = frozenset({'test_dmg_jack03_scene_fit.mjs'})
PRODUCT_NODE_EXCLUSIONS = BROWSER_TESTS | OPT_IN_ASSET_STUDIES
RETIRED_TESTS = frozenset({'test_server.py', 'test_live_api.py', 'test_live_dos.py'})
TYPESCRIPT_VERSION = '5.8.3'

NODE_FLAGS = ('--wasm-num-compilation-tasks=0', '--no-wasm-tier-up')


def node_test_paths(root: Path, directory: str, excluded: frozenset[str] = frozenset()) -> tuple[str, ...]:
    """Enumerate supported offline naming conventions exactly once, not bare Node discovery."""
    folder = root / directory
    candidates = set(folder.glob('test_*')) | set(folder.glob('*.test.mjs')) | set(folder.glob('*.test.cjs'))
    return tuple(sorted(path.relative_to(root).as_posix() for path in candidates
                        if path.is_file() and path.suffix in {'.mjs', '.cjs'}
                        and path.name not in excluded))


def strict_test_paths(root: Path) -> tuple[str, ...]:
    return tuple(sorted(p.relative_to(root).as_posix() for p in
        (root / 'vintage-workbench-ui/tests').glob('check_*_types.mjs') if p.is_file()))


def compiler_identity(compiler: Path | None, env: dict[str, str]) -> dict:
    """Validate an explicitly installed compiler; never download or infer one."""
    if compiler is None:
        raise ValueError('Strict seam checks require --typescript /absolute/path/to/typescript/bin/tsc (5.8.3).')
    compiler = compiler.resolve(strict=True)
    package = compiler.parent.parent
    metadata = json.loads((package / 'package.json').read_text())
    if metadata.get('name') != 'typescript' or metadata.get('version') != TYPESCRIPT_VERSION:
        raise ValueError('Strict seam checks require TypeScript ' + TYPESCRIPT_VERSION)
    version = subprocess.check_output(['node', str(compiler), '--version'], env=env,
        stderr=subprocess.PIPE, timeout=15).decode().strip()
    if version != 'Version ' + TYPESCRIPT_VERSION:
        raise ValueError('Compiler executable version differs from the required TypeScript version.')
    # Include the compiler implementation, declarations and metadata, not just
    # the tiny bin/tsc launcher. This records change detection, not provenance.
    files = [compiler, package / 'package.json', *sorted((package / 'lib').glob('*'))]
    hashes = {str(p.relative_to(package)): hashlib.sha256(p.read_bytes()).hexdigest()
              for p in files if p.is_file()}
    return {'path': str(compiler), 'version': TYPESCRIPT_VERSION, 'files': hashes,
            'scope': 'Installed compiler identity; strict checks cover declared seams only.'}


def suites(root: Path, compiler: str = '<typescript-5.8.3-bin/tsc>') -> tuple[offline.Suite, ...]:
    result = [
        offline.Suite('manifest', '.', ('python', 'vintage-workbench-ui/tests/test_checkpoint_manifest.py'), 'Exact tracked file set and hashes before tests'),
        offline.Suite('ci-contracts', '.', ('python', '-m', 'unittest', 'discover', '-s', 'ci/tests', '-v'), 'Runner and fake native ACP review contracts'),
        offline.Suite('development-tools', '.', ('python', '-m', 'unittest', 'discover', '-s', 'tools/tests', '-v'), 'Local development tools only'),
        offline.Suite('bridge', 'kiroween-acp-bridge', ('python', '-m', 'unittest', 'discover', '-s', 'tests', '-v'), 'Fake ACP, loopback HTTP and real OS isolation'),
    ]
    bridge_node_tests = node_test_paths(root, 'kiroween-acp-bridge/tests')
    # Do not invoke bare `node --test`: it would discover unrelated files when
    # this directory has no Node tests. Always enumerate the intended contracts.
    if bridge_node_tests:
        result.append(offline.Suite('bridge-node-contracts', '.', ('node', *NODE_FLAGS, '--test', '--test-reporter=tap', '--test-concurrency=1', *bridge_node_tests), 'Offline bridge/hosted-worker contracts with doubles; no live Kiro or cloud provisioning'))
    tests = node_test_paths(root, 'vintage-workbench-ui/tests', PRODUCT_NODE_EXCLUSIONS)
    # The deadline bounds one test file, not the sum of a growing inventory.
    # Each file was already isolated by Node; keep the same flags and run each
    # explicit command exactly once, serially. Never retry or relax its timers.
    for test in tests:
        result.append(offline.Suite(f'node-product-{Path(test).name}', '.', ('node', *NODE_FLAGS, '--test', '--test-reporter=tap', '--test-concurrency=1', test), 'Configured-host native compiler/CPU and deterministic UI tests, not browser acceptance'))
    for test in strict_test_paths(root):
        result.append(offline.Suite(f'strict-{Path(test).stem}', '.', ('node', test, compiler), 'Strict checked JavaScript seams and positive/negative typed contracts; not whole-application type checking'))
    for p in sorted((root / 'vintage-workbench-ui/tests').glob('test_*.py')):
        if p.name not in RETIRED_TESTS | {'test_checkpoint_manifest.py'}:
            result.append(offline.Suite(p.stem, '.', ('python', p.relative_to(root).as_posix()), 'Current product Python package/route/documentation checks'))
    result.extend([
        offline.Suite('firmware', '.', ('python', 'vintage-workbench-ui/native/c64/verify-firmware.py'), 'Replacement C64 firmware verification'),
        offline.Suite('licence-index', '.', ('python', 'vintage-workbench-ui/scripts/build-licence-index.py', '--check'), 'Licence index consistency, not release clearance'),
    ])
    return tuple(result)


def planned_inventory(plan, root=None):
    """Validate and retain the complete ordered plan before executing tests."""
    if not plan or len({s.name for s in plan}) != len(plan):
        raise ValueError('Suite inventory must be nonempty with unique names.')
    product_files = [p for s in plan for p in s.command
                     if p.startswith('vintage-workbench-ui/tests/') and Path(p).suffix in {'.mjs', '.cjs'}]
    if len(product_files) != len(set(product_files)):
        raise ValueError('Product Node tests must appear exactly once.')
    if root is not None:
        expected_product = set(node_test_paths(root, 'vintage-workbench-ui/tests', PRODUCT_NODE_EXCLUSIONS)) | set(strict_test_paths(root))
        if not expected_product:
            # An absent or misnamed test directory must not yield a green run with no product coverage.
            raise ValueError('No product Node tests discovered; refusing an empty product inventory.')
        if set(product_files) != expected_product:
            raise ValueError('Product Node inventory differs from discovered files.')
        expected_bridge = set(node_test_paths(root, 'kiroween-acp-bridge/tests'))
        bridge_files = [p for s in plan for p in s.command
            if p.startswith('kiroween-acp-bridge/tests/') and Path(p).suffix in {'.mjs', '.cjs'}]
        if set(bridge_files) != expected_bridge or len(bridge_files) != len(set(bridge_files)):
            raise ValueError('Bridge Node inventory differs from discovered files or contains duplicates.')
    return [dict(name=s.name, cwd=s.cwd, command=list(s.command), evidenceScope=s.evidence) for s in plan]


def completed_inventory(planned, results):
    return bool(planned) and len(planned) == len(results) and all(
        all(result.get(key) == expected[key] for key in ('name', 'cwd', 'command'))
        for expected, result in zip(planned, results))


def resource_snapshot(proc=Path('/proc')):
    """Read-only observations, never grounds to waive or relabel a failure."""
    result = {'monotonicSeconds': time.monotonic(), 'cpuCount': os.cpu_count()}
    for name in ('cpu', 'memory', 'io'):
        try:
            result[name + 'Pressure'] = (proc / 'pressure' / name).read_text().strip()
        except OSError:
            result[name + 'Pressure'] = None
    try:
        # guest/guest_nice are already included in user/nice. Do not double count.
        result['cpuTicks'] = list(map(int, (proc / 'stat').read_text().splitlines()[0].split()[1:9]))
    except (OSError, ValueError, IndexError):
        result['cpuTicks'] = None
    try:
        result['memoryAvailableKiB'] = next(int(line.split()[1]) for line in
            (proc / 'meminfo').read_text().splitlines() if line.startswith('MemAvailable:'))
    except (OSError, ValueError, IndexError, StopIteration):
        result['memoryAvailableKiB'] = None
    return result


def resource_observation(before, after):
    observation = {'before': before, 'after': after, 'cpuStealPercent': None,
                   'scope': 'Host-wide observations, not process attribution or an acceptance override.'}
    a, b = before.get('cpuTicks'), after.get('cpuTicks')
    if a is not None and b is not None and len(a) == len(b) == 8:
        delta = [y - x for x, y in zip(a, b)]
        if min(delta) >= 0 and sum(delta) > 0:
            observation['cpuStealPercent'] = round(100 * delta[7] / sum(delta), 3)
    return observation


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
    parser.add_argument('--typescript', type=Path, help='Existing TypeScript 5.8.3 bin/tsc; required for strict seam checks, never installed by this runner')
    parser.add_argument('--report-dir', type=Path, help='New directory outside the source checkout; retained with logs and generated evidence')
    parser.add_argument('--timeout', type=int, default=600, help='Per-suite seconds, 1–900; each product Node file is one serial suite')
    args = parser.parse_args(argv)
    if args.list:
        print(json.dumps({'suites': [s.__dict__ for s in suites(ROOT, str(args.typescript.resolve()) if args.typescript else '<typescript-5.8.3-bin/tsc>')], 'excludedBrowserTests': sorted(BROWSER_TESTS), 'excludedOptInAssetStudies': sorted(OPT_IN_ASSET_STUDIES), 'excludedRetiredTests': sorted(RETIRED_TESTS)}, indent=2))
        return 0
    if not 1 <= args.timeout <= 900:
        parser.error('--timeout must be between 1 and 900')
    if sys.platform != 'linux' or sys.version_info < (3, 11) or not shutil.which('node') or not Path('/usr/bin/bwrap').is_file():
        print('Requires existing Linux, Python 3.11+, Node and /usr/bin/bwrap. Nothing installed.', file=sys.stderr)
        return 2
    with tempfile.TemporaryDirectory(prefix='second-life-dev-home-') as home:
        env = offline.child_environment(Path(home))
        try:
            compiler = compiler_identity(args.typescript, env) if strict_test_paths(ROOT) else None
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
        report = {'schemaVersion': 1, 'status': 'running', 'source': source, 'typescript': compiler,
                  'startedAt': datetime.now(timezone.utc).isoformat(),
                  'liveKiroInferencePerformed': False, 'browserAcceptancePerformed': False,
                  'executedInGitHubActions': os.environ.get('GITHUB_ACTIONS') == 'true',
                  'hostedCiConfiguredByRunner': False, 'billingVerified': False,
                  'scope': 'Offline configured-host product review gate; no live service, browser/device, public release or default-host acceptance.',
                  'excludedBrowserTests': sorted(BROWSER_TESTS), 'excludedOptInAssetStudies': sorted(OPT_IN_ASSET_STUDIES), 'excludedRetiredTests': sorted(RETIRED_TESTS),
                  'plannedSuites': [], 'inventoryComplete': False, 'activeSuite': None, 'suites': []}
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
            plan = suites(checkout, compiler['path'] if compiler else '<typescript-5.8.3-bin/tsc>')
            report['plannedSuites'] = planned_inventory(plan, checkout)
            report['plannedInventorySha256'] = hashlib.sha256(json.dumps(report['plannedSuites'], sort_keys=True).encode()).hexdigest()
            save()
            for suite in plan:
                report['activeSuite'] = suite.name
                save()
                before = resource_snapshot()
                result = offline.run_suite(suite, output, env, args.timeout)
                result['hostResources'] = resource_observation(before, resource_snapshot())
                report['suites'].append(result)
                report['activeSuite'] = None
                save()
                print(f'{result["status"]}: {suite.name} ({result["seconds"]}s)', flush=True)
            report['generatedFiles'] = generated_inventory(checkout, env, source['commit'])
            report['checkoutAtEnd'] = identity(checkout, env)
            report['sourceAtEnd'] = identity(ROOT, env)
            report['typescriptAtEnd'] = compiler_identity(Path(compiler['path']), env) if compiler else None
            report['inventoryComplete'] = completed_inventory(report['plannedSuites'], report['suites'])
            passed = report['inventoryComplete'] and all(s['status'] == 'passed' for s in report['suites'])
            passed &= report['sourceAtEnd'] == source
            passed &= report['typescriptAtEnd'] == compiler
            passed &= all(report['checkoutAtEnd'][key] == source[key] for key in ('commit', 'tree'))
            passed &= all(f['allowedEvidenceOutput'] or f['allowedBytecodeCache'] for f in report['generatedFiles'])
            report['status'] = 'passed' if passed else 'failed'
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            report.update(status='failed', runnerError=f'{type(error).__name__}: {error}')
        except KeyboardInterrupt:
            report.update(status='interrupted', runnerError='KeyboardInterrupt: review gate interrupted; acceptance checks did not complete.')
        finally:
            offline.ROOT = ROOT
        report['completedAt'] = datetime.now(timezone.utc).isoformat()
        save()
        print(f'{report["status"]}: {len(report["suites"])} configured suites; no live Kiro request.', flush=True)
        return 0 if report['status'] == 'passed' else 1


if __name__ == '__main__':
    raise SystemExit(main())
