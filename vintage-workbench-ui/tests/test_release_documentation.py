"""Current entry-point consistency. Not legal, runtime or browser clearance."""
import json
from pathlib import Path
import re
import subprocess
import unittest

UI = Path(__file__).resolve().parents[1]
ROOT = UI.parent

class ReleaseDocumentationTest(unittest.TestCase):
    def test_judge_guide_local_links_resolve(self):
        for name in ['JUDGE-START-HERE.md', 'RELEASE-READINESS.md', 'vintage-workbench-ui/BROWSER-ROOM.md']:
            path = ROOT / name
            for link in re.findall(r'\[[^\]]*\]\(([^)]+)\)', path.read_text()):
                if link.startswith(('http:', 'https:', '#')):
                    continue
                self.assertTrue((path.parent / link.split('#')[0]).is_file(), (name, link))

    def test_guide_is_discoverable_and_history_is_distinguished(self):
        for name in ['README.md', 'START-HERE.md', 'vintage-workbench-ui/README.md']:
            text = (ROOT / name).read_text()
            self.assertIn('JUDGE-START-HERE.md', text[:650])
            self.assertIn('## Milestone history', text)
        for name in ['JUDGE-START-HERE.md', 'RELEASE-READINESS.md']:
            self.assertIn('private', (ROOT / name).read_text().lower())

    def test_council_guide_preserves_real_evidence_boundaries(self):
        guide = (ROOT / "JUDGE-START-HERE.md").read_text()
        for phrase in ["Council integration", "Follow this byte", "View running screen",
                       "not a real model conversation", "browser Worker/CSP"]:
            self.assertIn(phrase, guide)
        self.assertNotIn("Later documentation-only changes", guide)

    def test_lesson_claims_match_actual_catalog(self):
        script = "import {LEARNING_LESSONS,LEARNING_PATHS} from './src/learning-catalog.mjs'; console.log(JSON.stringify({count:LEARNING_LESSONS.length,paths:LEARNING_PATHS.map(p=>p.lessons.length)}));"
        result = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=UI))
        self.assertEqual(result, {'count': 42, 'paths': [6] * 7})
        self.assertIn('current 42-lesson', (ROOT / 'KIRO-PROVENANCE.md').read_text())
        self.assertIn('42 challenges, six per machine', (ROOT / 'JUDGE-START-HERE.md').read_text())

    def test_recorded_aggregate_is_explicitly_historical(self):
        summary = json.loads((UI / 'artifacts/t64-fallback-integration/full/summary.json').read_text())
        guide = (ROOT / 'JUDGE-START-HERE.md').read_text()
        self.assertEqual(summary['nodeTotals']['pass'], 825)
        self.assertEqual(summary['nodeEntrypoints'], 103)
        self.assertIn(summary['testedCommit'], guide)
        for flag in summary['host']['flags']:
            self.assertIn(flag, guide)
        self.assertIn('retained results, not a new run', guide)
        self.assertIn('Default-host reliability is not established', guide)

    def test_runtime_and_state_entry_points_are_current(self):
        room = (UI / 'BROWSER-ROOM.md').read_text()
        registry = (UI / 'MACHINE-REGISTRY.md').read_text()
        self.assertIn('v86 + FreeDOS, not DOSBox or js-dos', room)
        for text in [room, registry]:
            self.assertIn('VICE', text)
            self.assertIn('T64', text)
            self.assertIn('.slvice', text)
            self.assertIn('Atari800', text)
            self.assertIn('ISO', text)
        self.assertNotIn('VICE states/disk-write export are not exposed', registry)
        self.assertNotIn('It has no Atari OS/BASIC/POKEY', room)

    def test_release_checklist_is_served_without_false_clearance(self):
        source = (ROOT / 'RELEASE-READINESS.md').read_bytes()
        self.assertEqual(source, (UI / 'src/licences/RELEASE-READINESS.md').read_bytes())
        self.assertIn('/licences/RELEASE-READINESS.md', (UI / 'src/licences.html').read_text())
        text = ' '.join(source.decode().split())
        for phrase in ['Not cleared for public', 'not a universal licence condition',
                       'Changed-file notice repair', 'include/config.h', 'Makefile.common',
                       'Original edit dates', 'not legal clearance']:
            self.assertIn(phrase, text)

if __name__ == '__main__':
    unittest.main(verbosity=2)
