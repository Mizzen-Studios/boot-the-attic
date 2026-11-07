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
    def test_all_current_node_tests_are_included_or_explicitly_excluded(self):
        suite = next(s for s in dev.suites(dev.ROOT) if s.name == 'node-product')
        expected = {str(p.relative_to(dev.ROOT)) for p in (dev.ROOT / 'vintage-workbench-ui/tests').glob('test_*') if p.suffix in {'.cjs', '.mjs'}}
        included = {p for p in suite.command if p.startswith('vintage-workbench-ui/')}
        excluded = {f'vintage-workbench-ui/tests/{p}' for p in dev.BROWSER_TESTS}
        self.assertEqual(included | excluded, expected)
        self.assertFalse(included & excluded)
        self.assertIn('--test-concurrency=1', suite.command)
        for flag in dev.NODE_FLAGS:
            self.assertIn(flag, suite.command)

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
        subprocess.run(['git', '-C', str(root), 'add', 'source.txt'], check=True)
        subprocess.run(['git', '-C', str(root), 'commit', '--quiet', '-m', 'fixture'], check=True)

    def run_fixture(self, code, expected, dirty=False):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory)
            root = parent / 'repo'
            root.mkdir()
            self.fixture(root)
            if dirty:
                (root / 'source.txt').write_text('changed source\n')
            output = parent / 'result'
            suite = dev.offline.Suite('fixture', '.', ('python', '-c', code), 'Synthetic test')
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
