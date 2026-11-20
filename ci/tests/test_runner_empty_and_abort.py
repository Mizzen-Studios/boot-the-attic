from pathlib import Path
import json
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import run_kiro_offline as ci


class RunnerRegression(unittest.TestCase):
    def test_real_unittest_discovery_distinguishes_empty_from_nonempty(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            tests = root / 'tests'
            tests.mkdir()
            with patch.object(ci, 'ROOT', root):
                def run(name):
                    suite = ci.Suite(name, '.', ('python', '-m', 'unittest', 'discover',
                                     '-s', 'tests', '-v'), 'synthetic discovery')
                    return ci.run_suite(suite, root, ci.child_environment(root), 10)
                empty = run('empty')
                self.assertNotEqual(empty['status'], 'passed')
                (tests / 'test_one.py').write_text(
                    'import unittest\nclass One(unittest.TestCase):\n'
                    '    def test_one(self): self.assertTrue(True)\n',
                    encoding='utf-8')
                self.assertEqual(run('nonempty')['status'], 'passed')

    def test_legacy_zero_exit_with_zero_cases_is_not_a_pass(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            suite = ci.Suite('fixture', '.', ('python', '-m', 'unittest', 'discover'), 'synthetic legacy output')

            def launch(command, **kwargs):
                kwargs['stdout'].write('Ran 0 tests in 0.000s\n\nOK\n')
                process = unittest.mock.Mock(pid=12345)
                process.wait.return_value = 0
                return process

            with patch.object(ci.subprocess, 'Popen', side_effect=launch), patch.object(ci.os, 'killpg'):
                result = ci.run_suite(suite, root, {}, 10)
            self.assertEqual(result['status'], 'incomplete_no_tests')

    def test_interruption_and_unexpected_error_record_a_terminal_report(self):
        suite = ci.Suite('fixture', '.', ('python', '-c', 'pass'), 'synthetic runner')
        for error, wanted in ((KeyboardInterrupt(), 'interrupted'), (RuntimeError('fixture'), 'failed')):
            with self.subTest(wanted=wanted), tempfile.TemporaryDirectory() as temp:
                output = Path(temp) / 'report'
                with patch.object(ci.shutil, 'which', return_value='/usr/bin/node'), \
                     patch.object(Path, 'is_file', return_value=True), \
                     patch.object(ci, 'suites', return_value=(suite,)), \
                     patch.object(ci, 'source_identity', return_value={}), \
                     patch.object(ci, 'run_suite', side_effect=error):
                    self.assertNotEqual(ci.main(['--report-dir', str(output)]), 0)
                report = json.loads((output / 'report.json').read_text())
                self.assertEqual(report['status'], wanted)
                self.assertEqual(report['activeSuite'], 'fixture')
                self.assertIn('completedAt', report)
