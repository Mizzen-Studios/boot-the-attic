"""Real process-lifecycle regressions; no services, credentials or network."""
from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    'cleanup_runner', Path(__file__).resolve().parents[1] / 'run_kiro_offline.py')
assert SPEC is not None and SPEC.loader is not None
runner = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = runner
SPEC.loader.exec_module(runner)


def is_running(pid: int) -> bool:
    """Orphan zombies have stopped executing even before init reaps them."""
    try:
        state = Path(f'/proc/{pid}/stat').read_text().rsplit(')', 1)[1].split()[0]
        return state not in {'Z', 'X'}
    except (FileNotFoundError, ProcessLookupError):
        # Linux procfs can report ESRCH if the process exits after open.
        return False


class ProcessCleanupContract(unittest.TestCase):
    def test_proc_stat_process_exits_after_open(self) -> None:
        with patch.object(Path, 'read_text', side_effect=ProcessLookupError):
            self.assertFalse(is_running(123))

    def test_suite_descendants_stop_on_success_failure_and_timeout(self) -> None:
        for exit_code, expected in ((0, 'passed'), (7, 'failed'), (None, 'timeout')):
            with self.subTest(exit_code=exit_code), tempfile.TemporaryDirectory() as directory:
                folder = Path(directory)
                pid_file = folder / 'child.pid'
                child = 'import time; time.sleep(60)'
                ending = 'time.sleep(60)' if exit_code is None else f'raise SystemExit({exit_code})'
                script = (
                    'import subprocess, sys, time; from pathlib import Path; '
                    f'child = subprocess.Popen([sys.executable, "-c", {child!r}]); '
                    f'Path({str(pid_file)!r}).write_text(str(child.pid)); {ending}'
                )
                suite = runner.Suite('fixture', '.', ('python', '-c', script), 'process fixture')
                child_pid: int | None = None
                unrelated = subprocess.Popen(
                    [sys.executable, '-c', 'import time; time.sleep(60)'],
                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL, start_new_session=True)
                try:
                    with patch.object(runner, 'ROOT', folder):
                        result = runner.run_suite(suite, folder, runner.child_environment(folder), 1)
                    child_pid = int(pid_file.read_text())
                    self.assertEqual(result['status'], expected)
                    deadline = time.monotonic() + 1
                    while is_running(child_pid) and time.monotonic() < deadline:
                        time.sleep(0.01)
                    self.assertFalse(is_running(child_pid), 'suite returned with a live descendant')
                    self.assertIsNone(unrelated.poll(), 'cleanup killed an unrelated session')
                finally:
                    unrelated.kill()
                    unrelated.wait()
                    if child_pid is None and pid_file.exists():
                        child_pid = int(pid_file.read_text())
                    if child_pid is not None:
                        try:
                            os.kill(child_pid, signal.SIGKILL)
                        except ProcessLookupError:
                            pass

    def test_interrupt_propagates_after_stopping_real_process_group(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            pid_file = folder / 'child.pid'
            script = (
                'import subprocess, sys, time; from pathlib import Path; '
                'child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"]); '
                f'Path({str(pid_file)!r}).write_text(str(child.pid)); time.sleep(60)'
            )
            suite = runner.Suite('fixture', '.', ('python', '-c', script), 'interrupt fixture')
            real_wait = subprocess.Popen.wait
            suite_pid: int | None = None

            def interrupt_once(process: subprocess.Popen[bytes], timeout: float | None = None) -> int:
                nonlocal suite_pid
                if suite_pid is None:
                    suite_pid = process.pid
                    deadline = time.monotonic() + 2
                    while not pid_file.exists() and time.monotonic() < deadline:
                        time.sleep(0.01)
                    raise KeyboardInterrupt('fixture interrupt')
                return real_wait(process, timeout=timeout)

            try:
                with patch.object(runner, 'ROOT', folder), \
                     patch.object(subprocess.Popen, 'wait', interrupt_once), \
                     self.assertRaisesRegex(KeyboardInterrupt, 'fixture interrupt'):
                    runner.run_suite(suite, folder, runner.child_environment(folder), 3)
                self.assertIsNotNone(suite_pid)
                assert suite_pid is not None
                self.assertFalse(is_running(suite_pid))
                child_pid = int(pid_file.read_text())
                deadline = time.monotonic() + 1
                while is_running(child_pid) and time.monotonic() < deadline:
                    time.sleep(0.01)
                self.assertFalse(is_running(child_pid))
            finally:
                if suite_pid is not None:
                    try:
                        os.killpg(suite_pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass


if __name__ == '__main__':
    unittest.main()
