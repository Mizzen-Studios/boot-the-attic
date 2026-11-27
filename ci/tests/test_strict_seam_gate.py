"""Offline strict-suite inventory and compiler prerequisites, using fake compilers."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('strict_gate', Path(__file__).resolve().parents[1] / 'run_dev_checks.py')
gate = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = gate
spec.loader.exec_module(gate)

class StrictSeamGate(unittest.TestCase):
    def compiler(self, root, version='5.8.3', reported='5.8.3'):
        (root / 'bin').mkdir();(root / 'lib').mkdir()
        (root / 'package.json').write_text(json.dumps({'name':'typescript','version':version}))
        entry=root / 'bin/tsc'
        entry.write_text(f'console.log("Version {reported}")')
        (root / 'lib/_tsc.js').write_text('// implementation')
        return entry

    def test_inventory_includes_each_strict_contract_once_and_rejects_omissions(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);tests=root/'vintage-workbench-ui/tests';tests.mkdir(parents=True)
            for name in ('check_z_types.mjs','check_a_types.mjs','helper.mjs'):(tests/name).write_text('// fixture')
            (tests/'check_directory_types.mjs').mkdir()
            plan=gate.suites(root,'/installed/tsc')
            strict=[s for s in plan if s.name.startswith('strict-')]
            self.assertEqual([s.command for s in strict],[('node',f'vintage-workbench-ui/tests/check_{name}_types.mjs','/installed/tsc') for name in ('a','z')])
            gate.planned_inventory(plan,root)
            with self.assertRaisesRegex(ValueError,'inventory differs'):
                gate.planned_inventory(tuple(s for s in plan if not s.name.startswith('strict-')),root)

    def test_empty_product_node_inventory_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);(root/'vintage-workbench-ui/tests').mkdir(parents=True)
            with self.assertRaisesRegex(ValueError,'No product Node tests'):
                gate.planned_inventory(gate.suites(root,'/installed/tsc'),root)
            (root/'vintage-workbench-ui/tests/test_one.mjs').write_text('// fixture')
            gate.planned_inventory(gate.suites(root,'/installed/tsc'),root)

    def test_native_browser_opt_in_scripts_are_excluded_but_adjacent_tests_run(self):
        browser=('test_room_actual_entry_webgl.cjs','test_room_webgl.cjs','test_room_installed_webgl.cjs',
                 'test_room_overlap_webgl.cjs','test_room_teardown_transitions_webgl.cjs',
                 'test_atari2600_optical_browser.cjs','test_atari_rf_b_browser.cjs')
        ordinary=('test_room_model.cjs','test_atari2600_core.mjs','test_atari_rf_b.mjs','room.test.mjs')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);tests=root/'vintage-workbench-ui/tests';tests.mkdir(parents=True)
            for name in browser+ordinary:(tests/name).write_text('// fixture')
            plan=gate.suites(root,'/installed/tsc')
            commands=[s.command[-1] for s in plan if s.name.startswith('node-product-')]
            self.assertEqual(commands,sorted('vintage-workbench-ui/tests/'+n for n in ordinary))
            for name in browser:
                self.assertIn(name,gate.BROWSER_TESTS)
                self.assertNotIn('vintage-workbench-ui/tests/'+name,commands)
            gate.planned_inventory(plan,root)

    def test_missing_wrong_and_misreported_compiler_fail_closed(self):
        env=gate.offline.child_environment(Path('/tmp'))
        with self.assertRaisesRegex(ValueError,'--typescript'):gate.compiler_identity(None,env)
        for version,reported in [('5.7.3','5.7.3'),('5.8.3','5.7.3')]:
            with tempfile.TemporaryDirectory() as d:
                with self.assertRaises(ValueError):gate.compiler_identity(self.compiler(Path(d),version,reported),env)
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(FileNotFoundError):gate.compiler_identity(Path(d)/'absent',env)

    def test_identity_detects_implementation_changes_and_reports_scope(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);entry=self.compiler(root);env=gate.offline.child_environment(root)
            before=gate.compiler_identity(entry,env)
            self.assertEqual(before['version'],'5.8.3')
            self.assertEqual(set(before['files']),{'bin/tsc','package.json','lib/_tsc.js'})
            (root/'lib/_tsc.js').write_text('// changed implementation')
            self.assertNotEqual(before,gate.compiler_identity(entry,env))

    def test_main_missing_compiler_stops_before_checkout_or_report(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);tests=root/'vintage-workbench-ui/tests';tests.mkdir(parents=True)
            (tests/'check_fixture_types.mjs').write_text('// fixture')
            with patch.object(gate,'ROOT',root),patch.object(gate,'git') as git:
                self.assertEqual(gate.main(['--report-dir',str(root/'report')]),2)
                git.assert_not_called()
            self.assertFalse((root/'report').exists())

if __name__=='__main__':unittest.main()
