import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('run_dev_checks', Path(__file__).resolve().parents[1] / 'run_dev_checks.py')
dev = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = dev
spec.loader.exec_module(dev)


class DevGateContract(unittest.TestCase):
    fixture_product = 'vintage-workbench-ui/tests/test_fixture.mjs'

    def test_all_current_node_tests_are_included_or_explicitly_excluded(self):
        suites = [s for s in dev.suites(dev.ROOT) if s.name.startswith('node-product-')]
        expected = {p.relative_to(dev.ROOT).as_posix() for p in (dev.ROOT / 'vintage-workbench-ui/tests').iterdir() if p.is_file() and p.suffix in {'.cjs', '.mjs'} and (p.name.startswith('test_') or p.name.endswith(('.test.cjs', '.test.mjs')))}
        files = [p for s in suites for p in s.command if p.startswith('vintage-workbench-ui/')]
        included = set(files)
        excluded = {f'vintage-workbench-ui/tests/{p}' for p in dev.PRODUCT_NODE_EXCLUSIONS}
        self.assertEqual(included | excluded, expected)
        self.assertFalse(included & excluded)
        self.assertEqual(len(files), len(included))
        self.assertEqual(files, sorted(files))
        self.assertEqual(len(suites), len(files))
        for suite in suites:
            self.assertEqual(suite.command, ('node', *dev.NODE_FLAGS, '--test', '--test-reporter=tap', '--test-concurrency=1', suite.command[-1]))

    def test_installed_jack03_is_gated_but_historical_asset_study_is_opt_in(self):
        files = {s.command[-1] for s in dev.suites(dev.ROOT) if s.name.startswith('node-product-')}
        self.assertIn('vintage-workbench-ui/tests/test_dmg_jack03_installed.mjs', files)
        self.assertNotIn('vintage-workbench-ui/tests/test_dmg_jack03_scene_fit.mjs', files)
        self.assertIn('test_dmg_jack03_scene_fit.mjs', dev.OPT_IN_ASSET_STUDIES)
        self.assertFalse(dev.OPT_IN_ASSET_STUDIES & dev.BROWSER_TESTS)

    def test_product_discovery_is_per_file_sorted_and_never_generic(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.assertFalse(any(s.name.startswith('node-product-') for s in dev.suites(root)))
            tests = root / 'vintage-workbench-ui/tests'
            tests.mkdir(parents=True)
            for name in ('test_z.mjs', 'test_a.cjs', 'test_notes.txt', 'fake_worker.mjs', 'test_ghost_byte_browser.cjs'):
                (tests / name).write_text('fixture')
            (tests / 'test_directory.mjs').mkdir()
            suites = [s for s in dev.suites(root) if s.name.startswith('node-product-')]
            self.assertEqual([s.command[-1] for s in suites], [
                'vintage-workbench-ui/tests/test_a.cjs', 'vintage-workbench-ui/tests/test_z.mjs'])
            self.assertTrue(all(len(s.command) == len(dev.NODE_FLAGS) + 5 for s in suites))

    def test_inventory_rejects_empty_duplicate_names_and_duplicate_files(self):
        suite = dev.offline.Suite('one', '.', ('node', 'vintage-workbench-ui/tests/test_a.mjs'), 'fixture')
        duplicate = dev.offline.Suite('two', suite.cwd, suite.command, suite.evidence)
        for plan in ((), (suite, suite), (suite, duplicate)):
            with self.subTest(plan=plan), self.assertRaises(ValueError):
                dev.planned_inventory(plan)

    def test_inventory_independently_rejects_omitted_discovered_node_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for folder in ('vintage-workbench-ui/tests', 'kiroween-acp-bridge/tests'):
                path = root / folder / 'test_fixture.mjs'
                path.parent.mkdir(parents=True)
                path.write_text('fixture')
            plan = dev.suites(root)
            dev.planned_inventory(plan, root)
            for prefix in ('node-product-', 'bridge-node-contracts'):
                with self.subTest(prefix=prefix), self.assertRaisesRegex(ValueError, 'inventory differs'):
                    dev.planned_inventory(tuple(s for s in plan if not s.name.startswith(prefix)), root)

    def test_completion_rejects_missing_duplicate_reordered_or_changed_commands(self):
        plan = dev.planned_inventory(tuple(dev.offline.Suite(name, '.', ('python', name), 'fixture') for name in ('one', 'two')))
        self.assertTrue(dev.completed_inventory(plan, plan))
        for results in ([], plan[:1], [plan[0], plan[0]], plan[::-1], [plan[0], dict(plan[1], command=['python', 'other'])]):
            with self.subTest(results=results):
                self.assertFalse(dev.completed_inventory(plan, results))
        self.assertFalse(dev.completed_inventory([], []))

    def test_host_metrics_record_steal_and_missing_sources_honestly(self):
        before = {'cpuTicks': [10, 0, 10, 10, 0, 0, 0, 10]}
        after = {'cpuTicks': [20, 0, 20, 20, 0, 0, 0, 20]}
        self.assertEqual(dev.resource_observation(before, after)['cpuStealPercent'], 25.0)
        for a, b in (({}, {}), (after, before), (before, before)):
            self.assertIsNone(dev.resource_observation(a, b)['cpuStealPercent'])
        with tempfile.TemporaryDirectory() as directory:
            result = dev.resource_snapshot(Path(directory))
            self.assertIsNone(result['cpuTicks'])
            self.assertIsNone(result['cpuPressure'])
            self.assertIsNone(result['memoryAvailableKiB'])

    def test_all_bridge_node_contract_tests_are_explicitly_included(self):
        expected = sorted(str(p.relative_to(dev.ROOT)) for p in
                          (dev.ROOT / 'kiroween-acp-bridge/tests').iterdir()
                          if p.is_file() and p.suffix in {'.mjs', '.cjs'} and (p.name.startswith('test_') or p.name.endswith(('.test.cjs', '.test.mjs'))))
        matches = [s for s in dev.suites(dev.ROOT) if s.name == 'bridge-node-contracts']
        self.assertEqual(len(matches), 1 if expected else 0)
        if expected:
            suite = matches[0]
            self.assertEqual(suite.cwd, '.')
            self.assertEqual(suite.command,
                             ('node', *dev.NODE_FLAGS, '--test', '--test-reporter=tap',
                              '--test-concurrency=1', *expected))
            self.assertIn('no live Kiro or cloud provisioning', suite.evidence)

    def test_bridge_node_discovery_filters_files_and_is_sorted(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            tests = root / 'kiroween-acp-bridge/tests'
            tests.mkdir(parents=True)
            for name in ('test_z.mjs', 'test_a.cjs', 'test_python.py',
                         'test_notes.txt', 'fake_provider.mjs'):
                (tests / name).write_text('fixture')
            (tests / 'test_directory.mjs').mkdir()
            suite = next(s for s in dev.suites(root) if s.name == 'bridge-node-contracts')
            self.assertEqual(suite.command[-2:],
                             ('kiroween-acp-bridge/tests/test_a.cjs',
                              'kiroween-acp-bridge/tests/test_z.mjs'))
            self.assertEqual(len(suite.command), len(dev.NODE_FLAGS) + 6)

    def test_empty_bridge_directory_never_runs_generic_node_discovery(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.assertFalse(any(s.name == 'bridge-node-contracts' for s in dev.suites(root)))
            tests = root / 'kiroween-acp-bridge/tests'
            tests.mkdir(parents=True)
            (tests / 'fake_provider.mjs').write_text('throw new Error("must not run")')
            self.assertFalse(any(s.name == 'bridge-node-contracts' for s in dev.suites(root)))

    def test_bridge_node_runner_propagates_pass_failure_and_skip(self):
        cases = (
            ('test("passes", () => {});', 'passed', 0),
            ('test("fails", () => { throw new Error("fixture failure"); });', 'failed', 1),
            ('test.skip("skipped", () => {});', 'incomplete_skips', 0),
            ('test.todo("todo");', 'incomplete_skips', 0),
        )
        for body, status, exit_code in cases:
            with self.subTest(status=status), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                tests = root / 'kiroween-acp-bridge/tests'
                tests.mkdir(parents=True)
                (tests / 'test_fixture.mjs').write_text("import test from 'node:test';\n" + body)
                output = root / 'report'
                output.mkdir()
                home = root / 'home'
                home.mkdir()
                suite = next(s for s in dev.suites(root) if s.name == 'bridge-node-contracts')
                with patch.object(dev.offline, 'ROOT', root):
                    result = dev.offline.run_suite(suite, output, dev.offline.child_environment(home), 10)
                self.assertEqual(result['status'], status)
                self.assertEqual(result['exitCode'], exit_code)
                self.assertEqual(result['command'], list(suite.command))
                self.assertTrue((output / 'bridge-node-contracts.log').is_file())

    def test_all_current_python_tests_are_included_or_explicitly_excluded(self):
        expected = {str(p.relative_to(dev.ROOT)) for p in (dev.ROOT / 'vintage-workbench-ui/tests').glob('test_*.py')}
        included = {s.command[-1] for s in dev.suites(dev.ROOT) if s.command[0] == 'python' and s.command[-1].endswith('.py')}
        for p in expected:
            self.assertTrue(p in included or Path(p).name in dev.RETIRED_TESTS, p)

    def test_suites_do_not_invoke_live_services_or_install(self):
        suites = dev.suites(dev.ROOT)
        self.assertEqual(len({s.name for s in suites}), len(suites))
        for suite in suites:
            self.assertIn(suite.command[0], {'python', 'node'})
            self.assertNotIn('kiro_crew_review.py', ' '.join(suite.command))

    def test_actions_are_inert_and_minimal(self):
        text = (dev.ROOT / 'ci/templates/offline-review.yml.disabled').read_text()
        self.assertFalse((dev.ROOT / '.github/workflows').exists())
        self.assertIn('permissions:\n  contents: read', text)
        self.assertIn('persist-credentials: false', text)
        self.assertIn('timeout-minutes: 20', text)
        self.assertIn('cancel-in-progress: true', text)
        self.assertIn('python3 ci/run_dev_checks.py', text)
        for forbidden in ('pull_request_target:', 'secrets.', 'upload-artifact@', 'actions/cache@', 'sudo ', 'npm install', 'pip install'):
            self.assertNotIn(forbidden, text)

    def fixture(self, root):
        subprocess.run(['git', 'init', '--quiet', str(root)], check=True)
        subprocess.run(['git', '-C', str(root), 'config', 'user.name', 'Fixture'], check=True)
        subprocess.run(['git', '-C', str(root), 'config', 'user.email', 'fixture@example.invalid'], check=True)
        (root / 'source.txt').write_text('preserve source\n')
        product = root / self.fixture_product
        product.parent.mkdir(parents=True)
        product.write_text('// Inventory fixture; the synthetic Python command tests the runner.\n')
        subprocess.run(['git', '-C', str(root), 'add', 'source.txt', self.fixture_product], check=True)
        subprocess.run(['git', '-C', str(root), 'commit', '--quiet', '-m', 'fixture'], check=True)

    def fixture_suite(self, code):
        return dev.offline.Suite('fixture', '.', ('python', '-c', code, self.fixture_product), 'Synthetic test')

    def run_fixture(self, code, expected, dirty=False):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory)
            root = parent / 'repo'
            root.mkdir()
            self.fixture(root)
            if dirty:
                (root / 'source.txt').write_text('changed source\n')
            output = parent / 'result'
            suite = self.fixture_suite(code)
            old_root = dev.offline.ROOT
            try:
                with patch.object(dev, 'ROOT', root), patch.object(dev, 'suites', return_value=(suite,)):
                    result = dev.main(['--report-dir', str(output)])
            finally:
                dev.offline.ROOT = old_root
            self.assertEqual(result, expected)
            self.assertEqual((root / 'source.txt').read_text(), 'changed source\n' if dirty else 'preserve source\n')
            if output.exists():
                return json.loads((output / 'report.json').read_text())
            return None

    def test_real_clean_clone_passes_and_retains_exact_source(self):
        result = self.run_fixture('print("fixture passes")', 0)
        self.assertEqual(result['source'], result['sourceAtEnd'])
        self.assertEqual(result['status'], 'passed')
        self.assertFalse(result['liveKiroInferencePerformed'])
        self.assertTrue(result['inventoryComplete'])
        self.assertEqual(len(result['plannedInventorySha256']), 64)
        self.assertIn('hostResources', result['suites'][0])

    def test_keyboard_interrupt_retains_nonpassing_partial_report(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / 'repo'
            root.mkdir()
            self.fixture(root)
            output = Path(directory) / 'result'
            suite = self.fixture_suite('print("fixture")')
            with patch.object(dev, 'ROOT', root), patch.object(dev, 'suites', return_value=(suite,)), patch.object(dev.offline, 'run_suite', side_effect=KeyboardInterrupt):
                self.assertEqual(dev.main(['--report-dir', str(output)]), 1)
            report = json.loads((output / 'report.json').read_text())
            self.assertEqual(report['status'], 'interrupted')
            self.assertFalse(report['inventoryComplete'])
            self.assertEqual(len(report['plannedSuites']), 1)
            self.assertEqual(report['suites'], [])
            self.assertEqual(report['activeSuite'], 'fixture')

    def test_dirty_source_is_rejected_without_changing_files(self):
        self.assertIsNone(self.run_fixture('print("not reached")', 2, dirty=True))

    def test_failures_do_not_pass(self):
        self.assertEqual(self.run_fixture('raise SystemExit(4)', 1)['status'], 'failed')

    def test_skipped_checks_do_not_pass(self):
        self.assertEqual(self.run_fixture('print("# skipped 1")', 1)['suites'][0]['status'], 'incomplete_skips')

    def test_unexpected_source_edits_in_clone_fail_without_touching_original(self):
        result = self.run_fixture('from pathlib import Path; Path("source.txt").write_text("mutated")', 1)
        self.assertFalse(result['generatedFiles'][0]['allowedEvidenceOutput'])

    def test_generated_artifacts_are_preserved_and_hashed(self):
        result = self.run_fixture('from pathlib import Path; p=Path("vintage-workbench-ui/artifacts/new.txt"); p.parent.mkdir(parents=True); p.write_text("evidence")', 0)
        self.assertEqual(result['generatedFiles'][0]['bytes'], 8)
        self.assertEqual(len(result['generatedFiles'][0]['sha256']), 64)

    def test_committed_clone_edits_fail_against_original_commit(self):
        code = "import subprocess; from pathlib import Path; Path('source.txt').write_text('changed'); subprocess.run(['git','add','source.txt'],check=True); subprocess.run(['git','-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--quiet','-m','unexpected'],check=True)"
        result = self.run_fixture(code, 1)
        self.assertNotEqual(result['checkoutAtEnd']['commit'], result['source']['commit'])
        self.assertEqual(result['generatedFiles'][0]['path'], 'source.txt')

    def test_empty_commit_in_clone_is_not_a_pass(self):
        code = "import subprocess; subprocess.run(['git','-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','--quiet','-m','unexpected'],check=True)"
        result = self.run_fixture(code, 1)
        self.assertNotEqual(result['checkoutAtEnd']['commit'], result['source']['commit'])
        self.assertEqual(result['generatedFiles'], [])

    def test_ignored_non_artifact_outputs_fail(self):
        code = "from pathlib import Path; Path('.git/info/exclude').write_text('hidden-output.txt\\n'); Path('hidden-output.txt').write_text('unexpected')"
        result = self.run_fixture(code, 1)
        self.assertEqual(result['generatedFiles'][0]['path'], 'hidden-output.txt')
        self.assertFalse(result['generatedFiles'][0]['allowedEvidenceOutput'])

    def test_bytecode_cache_is_explicitly_permitted_and_recorded(self):
        code = "from pathlib import Path; Path('.git/info/exclude').write_text('__pycache__/\\n'); p=Path('__pycache__/fixture.pyc'); p.parent.mkdir(); p.write_bytes(b'fixture')"
        result = self.run_fixture(code, 0)
        self.assertTrue(result['generatedFiles'][0]['allowedBytecodeCache'])

    def test_list_does_not_create_parent_bytecode(self):
        import shutil
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'ci').mkdir()
            for name in ('run_dev_checks.py', 'run_kiro_offline.py'):
                shutil.copyfile(dev.ROOT / 'ci' / name, root / 'ci' / name)
            env = dict(os.environ)
            env.pop('PYTHONDONTWRITEBYTECODE', None)
            subprocess.run([sys.executable, str(root / 'ci/run_dev_checks.py'), '--list'], env=env, check=True, stdout=subprocess.DEVNULL)
            self.assertFalse(list(root.rglob('*.pyc')))

    def test_existing_report_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / 'repo'
            root.mkdir()
            self.fixture(root)
            output = Path(directory) / 'report'
            output.mkdir()
            marker = output / 'report.json'
            marker.write_text('keep')
            with patch.object(dev, 'ROOT', root):
                self.assertEqual(dev.main(['--report-dir', str(output)]), 2)
            self.assertEqual(marker.read_text(), 'keep')

    def test_report_inside_source_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.fixture(root)
            with patch.object(dev, 'ROOT', root):
                self.assertEqual(dev.main(['--report-dir', str(root / 'results')]), 2)
            self.assertFalse((root / 'results').exists())


if __name__ == '__main__':
    unittest.main()
