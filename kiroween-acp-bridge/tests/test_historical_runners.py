"""Retired source remains inspectable but cannot replay historical live requests."""
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'kiroween-acp-bridge'))
import kiro_development_run as historical


class HistoricalRunnerTests(unittest.TestCase):
    def test_all_historical_mains_stop_before_io_or_process(self):
        paths = [ROOT / 'kiroween-acp-bridge/kiro_development_run.py']
        paths += [ROOT / f'vintage-workbench-ui/request_kiro_{name}.py'
                  for name in ('ui', 'gameboy', 'nes', 'project_state')]
        for index, path in enumerate(paths):
            with self.subTest(path=path.name):
                spec = importlib.util.spec_from_file_location(f'historical_{index}', path)
                module = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(module)
                with tempfile.TemporaryDirectory() as temp:
                    module.EVIDENCE = Path(temp) / 'must-not-exist'
                    with patch.object(subprocess, 'Popen') as spawn, \
                         patch.object(Path, 'read_text', side_effect=AssertionError('No source read')):
                        with self.assertRaisesRegex(RuntimeError, 'runner is retired'):
                            module.main()
                        spawn.assert_not_called()
                    self.assertFalse(module.EVIDENCE.exists())

    def test_direct_legacy_session_stops_before_spawn(self):
        with patch.object(subprocess, 'Popen') as spawn:
            with self.assertRaisesRegex(RuntimeError, 'runner is retired'):
                historical.DevSession('/not-accessed')
            spawn.assert_not_called()


if __name__ == '__main__':
    unittest.main()
