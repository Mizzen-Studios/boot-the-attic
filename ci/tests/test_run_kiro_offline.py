import importlib.util
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[1] / 'run_kiro_offline.py'
spec = importlib.util.spec_from_file_location('run_kiro_offline', PATH)
ci = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = ci
spec.loader.exec_module(ci)


class RunnerContract(unittest.TestCase):
    def test_fixed_local_suites_never_invoke_kiro_or_install(self):
        suites = ci.suites()
        self.assertEqual(len(suites), 16)
        self.assertEqual(len({s.name for s in suites}), len(suites))
        for suite in suites:
            self.assertIn(suite.command[0], ('python', 'node'))
            self.assertNotIn('--no-interactive', suite.command)
            self.assertTrue((ci.ROOT / suite.cwd).is_dir())
            if suite.command[0] == 'node':
                self.assertTrue((ci.ROOT / suite.command[1]).is_file())
                self.assertNotIn('_browser.', suite.command[1])

    def test_environment_drops_credentials_and_evidence_switches(self):
        with patch.dict(os.environ, {'PATH': '/usr/bin', 'KIRO_API_KEY': 'fixture',
                        'AWS_ACCESS_KEY_ID': 'fixture', 'HTTPS_PROXY': 'fixture',
                        'NODE_OPTIONS': '--require=unwanted', 'PYTHONPATH': 'unwanted',
                        'LEARNING_WRITE_EVIDENCE': '1', 'HOME': '/unrelated'}, clear=True):
            env = ci.child_environment(Path('/tmp/isolated-ci-home'))
        self.assertEqual(env['HOME'], '/tmp/isolated-ci-home')
        self.assertEqual(env['PATH'], '/usr/bin')
        for key in ('KIRO_API_KEY', 'AWS_ACCESS_KEY_ID', 'HTTPS_PROXY', 'NODE_OPTIONS',
                    'PYTHONPATH', 'LEARNING_WRITE_EVIDENCE'):
            self.assertNotIn(key, env)

    def test_skips_are_not_a_pass(self):
        for text in ('OK (skipped=1)', '# skipped 2\n', 'ok 7 - feature # SKIP not supported',
                     'ℹ skipped 1\n', 'ℹ todo 1\n', '# todo 2\n', 'ok 2 - unfinished # TODO'):
            self.assertTrue(ci.has_skips(text))
        self.assertFalse(ci.has_skips('# skipped 0\nOK\n'))

    def test_source_identity_has_no_remote_url_or_file_list(self):
        with patch.object(ci.subprocess, 'check_output', side_effect=[b'a' * 40 + b'\n', b' M private-file\n']):
            identity = ci.source_identity({})
        self.assertEqual(identity['commit'], 'a' * 40)
        self.assertTrue(identity['workingTreeDirty'])
        self.assertNotIn('private-file', str(identity))

    def test_missing_git_identity_is_explicit(self):
        with patch.object(ci.subprocess, 'check_output', side_effect=FileNotFoundError):
            identity = ci.source_identity({})
        self.assertIsNone(identity['commit'])

    def run_fixture(self, code, timeout=3):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            suite = ci.Suite('fixture', '.', ('python', '-c', code), 'synthetic runner fixture')
            result = ci.run_suite(suite, folder, ci.child_environment(folder), timeout)
            return result, (folder / 'fixture.log').read_text()

    def test_success_output_is_logged_and_command_is_portable(self):
        result, log = self.run_fixture('print("local result")')
        self.assertEqual(result['status'], 'passed')
        self.assertEqual(result['command'][0], 'python')
        self.assertEqual(log, 'local result\n')

    def test_failed_command_is_not_a_pass(self):
        result, _ = self.run_fixture('raise SystemExit(7)')
        self.assertEqual(result['status'], 'failed')
        self.assertEqual(result['exitCode'], 7)

    def test_zero_exit_with_skips_is_incomplete(self):
        result, _ = self.run_fixture('print("OK (skipped=1)")')
        self.assertEqual(result['status'], 'incomplete_skips')

    def test_timeout_stops_the_test(self):
        result, _ = self.run_fixture('import time; time.sleep(20)', timeout=1)
        self.assertEqual(result['status'], 'timeout')

    def test_existing_report_directory_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'report.json'
            path.write_text('keep')
            with patch.object(ci.shutil, 'which', return_value='/usr/bin/node'), \
                 patch.object(Path, 'is_file', return_value=True):
                self.assertEqual(ci.main(['--report-dir', directory]), 2)
            self.assertEqual(path.read_text(), 'keep')


if __name__ == '__main__':
    unittest.main()
