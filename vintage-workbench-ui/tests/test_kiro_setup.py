#!/usr/bin/env python3
"""Passive setup checks against disposable fixtures; no native Kiro invocation."""
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location('kiro_setup', Path(__file__).resolve().parents[1] / 'check_kiro_setup.py')
setup = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(setup)


class SetupTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='second-life-passive-test-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.cli = self.root / 'fake-cli'
        self.cli.write_text('#!/bin/sh\nexit 99\n')
        self.cli.chmod(0o700)
        self.profile = self.root / 'new-profile'

    def report(self, **kwargs):
        return setup.inspect_setup(self.cli, self.profile, bwrap=self.cli, platform='linux', version=(3, 11), **kwargs)

    def dedicated(self):
        self.profile.mkdir(mode=0o700)
        marker = self.profile / '.second-life-profile'
        marker.write_bytes(setup.MARKER)
        marker.chmod(0o600)
        return marker

    def test_metadata_pass_does_not_run_programs_or_create_profile(self):
        with patch('subprocess.Popen', side_effect=AssertionError('No process allowed')), patch('socket.socket', side_effect=AssertionError('No network allowed')):
            report = self.report()
        self.assertEqual(report['staticChecks'], 'passed')
        self.assertFalse(report['liveChecksPerformed'])
        self.assertFalse(self.profile.exists())
        self.assertIn('not a working-service verdict', report['limits'])
        self.assertEqual(set(self.root.iterdir()), {self.cli})

    def test_missing_cli(self):
        self.cli.unlink()
        self.assertEqual(self.report()['staticChecks'], 'blocked')

    def test_non_executable_cli(self):
        self.cli.chmod(0o600)
        self.assertEqual(self.report()['checks'][2]['status'], 'blocked')

    def test_relative_cli_rejected(self):
        self.assertFalse(setup.executable(Path('kiro-cli')))

    def test_cli_symlink_metadata_matches_service_behavior(self):
        alias = self.root / 'alias'
        alias.symlink_to(self.cli)
        self.assertTrue(setup.executable(alias))

    def test_non_linux_skips_profile_read(self):
        with patch.object(setup, 'profile_check', side_effect=AssertionError('Do not open profile')):
            report = setup.inspect_setup(self.cli, self.profile, bwrap=self.cli, platform='darwin', version=(3, 11))
        self.assertEqual(report['staticChecks'], 'blocked')
        self.assertEqual(report['checks'][-1]['status'], 'blocked')

    def test_old_python_blocked(self):
        report = setup.inspect_setup(self.cli, self.profile, bwrap=self.cli, platform='linux', version=(3, 10))
        self.assertEqual(report['checks'][1]['status'], 'blocked')

    def test_profile_inside_repository_blocked(self):
        self.assertFalse(setup.profile_check(self.profile, repository=self.root)[0])
        self.assertFalse(self.profile.exists())

    def test_profile_needs_existing_parent(self):
        self.assertFalse(setup.profile_check(self.root / 'missing' / 'profile')[0])
        self.assertFalse((self.root / 'missing').exists())

    def test_relative_and_traversal_paths_blocked(self):
        self.assertFalse(setup.profile_check(Path('new-profile'))[0])
        self.assertFalse(setup.profile_check(self.root / 'parent' / '..' / 'profile')[0])

    def test_ordinary_existing_home_is_not_adopted(self):
        self.profile.mkdir(mode=0o700)
        private = self.profile / 'do-not-read-credentials'
        private.write_text('fixture only')
        self.assertFalse(setup.profile_check(self.profile)[0])
        self.assertEqual(set(self.profile.iterdir()), {private})

    def test_dedicated_profile_only_reads_marker(self):
        marker = self.dedicated()
        private = self.profile / 'do-not-read-credentials'
        private.write_text('fixture only')
        before = {str(p): (p.read_bytes(), p.stat().st_mode) for p in self.profile.iterdir()}
        real_open = os.open
        def marker_only(path, *args, **kwargs):
            self.assertEqual(Path(path), marker)
            return real_open(path, *args, **kwargs)
        with patch.object(setup.os, 'open', side_effect=marker_only):
            self.assertTrue(setup.profile_check(self.profile)[0])
        self.assertEqual(before, {str(p): (p.read_bytes(), p.stat().st_mode) for p in self.profile.iterdir()})

    def test_shared_directory_blocked(self):
        self.dedicated()
        self.profile.chmod(0o755)
        self.assertFalse(setup.profile_check(self.profile)[0])

    def test_invalid_or_shared_marker_blocked(self):
        marker = self.dedicated()
        marker.write_bytes(b'not the expected marker')
        self.assertFalse(setup.profile_check(self.profile)[0])
        marker.write_bytes(setup.MARKER)
        marker.chmod(0o644)
        self.assertFalse(setup.profile_check(self.profile)[0])

    def test_symbolic_link_profile_components_blocked(self):
        alias = self.root / 'alias'
        alias.symlink_to(self.root, target_is_directory=True)
        self.assertFalse(setup.profile_check(alias / 'new-profile')[0])
        self.assertFalse(setup.profile_check(alias)[0])

    def test_symbolic_hard_link_and_fifo_markers_blocked(self):
        marker = self.dedicated()
        original = self.root / 'marker-copy'
        marker.rename(original)
        marker.symlink_to(original)
        self.assertFalse(setup.profile_check(self.profile)[0])
        marker.unlink()
        os.link(original, marker)
        self.assertFalse(setup.profile_check(self.profile)[0])
        marker.unlink()
        os.mkfifo(marker, 0o600)
        self.assertFalse(setup.profile_check(self.profile)[0])

    def test_json_cli_report_exit_codes_and_no_creates(self):
        from contextlib import redirect_stdout
        from io import StringIO
        output = StringIO()
        with redirect_stdout(output), patch.object(setup, 'inspect_setup', return_value=self.report()):
            result = setup.main(['--cli', str(self.cli), '--profile-root', str(self.profile), '--json'])
        self.assertEqual(result, 0)
        self.assertEqual(json.loads(output.getvalue())['staticChecks'], 'passed')
        with redirect_stdout(StringIO()), patch.object(setup, 'inspect_setup', return_value={**self.report(), 'staticChecks': 'blocked'}):
            self.assertEqual(setup.main(['--cli', str(self.cli), '--profile-root', str(self.profile)]), 1)
        self.assertFalse(self.profile.exists())


if __name__ == '__main__':
    unittest.main()
