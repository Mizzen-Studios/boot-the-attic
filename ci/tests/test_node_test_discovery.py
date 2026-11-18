"""Behavioral contracts for mixed Node test naming; no browser or network."""
from __future__ import annotations

import importlib.util
from pathlib import Path
import sys
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location(
    'discovery_gate', Path(__file__).resolve().parents[1] / 'run_dev_checks.py')
assert SPEC is not None and SPEC.loader is not None
gate = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = gate
SPEC.loader.exec_module(gate)


class NodeDiscoveryContract(unittest.TestCase):
    def test_mixed_names_are_executed_exactly_once_with_explicit_exclusions(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for folder in ('vintage-workbench-ui/tests', 'kiroween-acp-bridge/tests'):
                tests = root / folder
                tests.mkdir(parents=True)
                for name in ('test_existing.mjs', 'test_both.test.mjs', 'new.test.cjs',
                             'new.test.mjs', 'browser_fixture.cjs', 'helper.mjs',
                             'unsupported.test.js', 'test_notes.txt'):
                    (tests / name).write_text('// fixture')
                (tests / 'fake.test.mjs').mkdir()
                (tests / 'nested').mkdir()
                (tests / 'nested/hidden.test.mjs').write_text('// fixture')
            product = root / 'vintage-workbench-ui/tests'
            for browser in gate.BROWSER_TESTS:
                (product / browser).write_text('// excluded browser acceptance fixture')
            plan = gate.suites(root)
            inventory = gate.planned_inventory(plan, root)
            self.assertTrue(inventory)
            for folder in ('vintage-workbench-ui/tests', 'kiroween-acp-bridge/tests'):
                actual = [arg for suite in plan for arg in suite.command if arg.startswith(folder + '/')]
                # Python suites are separate from this Node discovery contract.
                actual = [arg for arg in actual if Path(arg).suffix in {'.cjs', '.mjs'}]
                expected = [f'{folder}/{name}' for name in
                            ('new.test.cjs', 'new.test.mjs', 'test_both.test.mjs', 'test_existing.mjs')]
                self.assertEqual(actual, expected)
                self.assertEqual(len(actual), len(set(actual)))

    def test_inventory_rejects_omitted_suffix_named_core_test(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for folder in ('vintage-workbench-ui/tests', 'kiroween-acp-bridge/tests'):
                path = root / folder / 'core.test.mjs'
                path.parent.mkdir(parents=True)
                path.write_text('// fixture')
            plan = gate.suites(root)
            for prefix in ('node-product-', 'bridge-node-contracts'):
                with self.subTest(prefix=prefix), self.assertRaisesRegex(ValueError, 'inventory differs'):
                    gate.planned_inventory(tuple(s for s in plan if not s.name.startswith(prefix)), root)


if __name__ == '__main__':
    unittest.main()
