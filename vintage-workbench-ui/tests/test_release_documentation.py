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
        for name in ['JUDGE-START-HERE.md', 'RELEASE-READINESS.md', 'vintage-workbench-ui/BROWSER-ROOM.md', 'START-HERE.md', 'docs/JUDGE-EVIDENCE-APPENDIX.md']:
            path = ROOT / name
            for link in re.findall(r'\[[^\]]*\]\(([^)]+)\)', path.read_text(encoding="utf-8")):
                if link.startswith(('http:', 'https:', '#')):
                    continue
                self.assertTrue((path.parent / link.split('#')[0]).is_file(), (name, link))

    def test_current_preview_headers_match_the_evidence_appendix(self):
        appendix = (ROOT / 'docs/JUDGE-EVIDENCE-APPENDIX.md').read_text(encoding="utf-8")
        revision = re.search(r'Deployed browser source: `([0-9a-f]{40})`', appendix)
        preview = re.search(r'The preview requires Vercel login: (https://[^\s]+)', appendix)
        self.assertIsNotNone(revision)
        self.assertIsNotNone(preview)
        for name in ['README.md', 'JUDGE-START-HERE.md', 'START-HERE.md']:
            with self.subTest(name=name):
                document = (ROOT / name).read_text(encoding="utf-8")
                intro = re.split(r"^##\s", document, maxsplit=1, flags=re.MULTILINE)[0]
                headers = [line for line in intro.splitlines()
                           if line.startswith("**Private review checkpoint") and "** [Protected preview]" in line]
                self.assertEqual(len(headers), 1, "Expected one current preview header before the first section")
                header = headers[0]
                self.assertIn(f'runtime {revision.group(1)[:7]}.', header)
                self.assertIn(f'[Protected preview]({preview.group(1)})', header)

    def test_guide_is_discoverable_and_history_is_distinguished(self):
        for name in ['README.md', 'START-HERE.md', 'vintage-workbench-ui/README.md']:
            text = (ROOT / name).read_text(encoding="utf-8")
            self.assertIn('JUDGE-START-HERE.md', text.split('## Milestone history')[0])
            if name != 'START-HERE.md':
                self.assertIn('## Milestone history', text)
            else:
                self.assertIn('docs/JUDGE-EVIDENCE-APPENDIX.md', text)
        for name in ['JUDGE-START-HERE.md', 'RELEASE-READINESS.md']:
            self.assertIn('private', (ROOT / name).read_text(encoding="utf-8").lower())

    def test_council_guide_preserves_real_evidence_boundaries(self):
        guide = (ROOT / "JUDGE-START-HERE.md").read_text(encoding="utf-8")
        appendix = (ROOT / 'docs/JUDGE-EVIDENCE-APPENDIX.md').read_text(encoding="utf-8")
        self.assertIn('docs/JUDGE-EVIDENCE-APPENDIX.md', guide)
        for phrase in ['Files never restore verified proof', 'Kiro proposed source, not those test results',
                       'Seven lanes are not seven complete emulators', 'Hosted 3D/mobile acceptance remains open']:
            self.assertIn(phrase, guide)
        for phrase in ['not full repository or hosted CI', 'source-only critique, not execution',
                       'not physical NES hardware', 'not demonstrated learning transfer',
                       'Kiro did not run tests or integrate code']:
            self.assertIn(phrase, appendix)

    def test_lesson_claims_match_actual_catalog(self):
        script = "import {LEARNING_LESSONS,LEARNING_PATHS} from './src/learning-catalog.mjs'; console.log(JSON.stringify({count:LEARNING_LESSONS.length,paths:LEARNING_PATHS.map(p=>p.lessons.length)}));"
        result = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=UI))
        self.assertEqual(result, {'count': 42, 'paths': [6] * 7})
        self.assertIn('current 42-lesson', (ROOT / 'KIRO-PROVENANCE.md').read_text(encoding="utf-8"))
        courses = ' '.join((UI / 'LEARNING-COURSES.md').read_text(encoding="utf-8").split())
        self.assertIn('42 optional local challenges: six for each of the seven machines', courses)

    def test_recorded_aggregate_is_explicitly_historical(self):
        summary = json.loads((UI / 'artifacts/t64-fallback-integration/full/summary.json').read_text(encoding="utf-8"))
        history = (UI / 'T64-FALLBACK-INTEGRATION.md').read_text(encoding="utf-8")
        guide = (ROOT / 'docs/JUDGE-EVIDENCE-APPENDIX.md').read_text(encoding="utf-8")
        self.assertEqual(summary['nodeTotals']['pass'], 825)
        self.assertEqual(summary['nodeEntrypoints'], 103)
        self.assertIn(summary['testedCommit'], history)
        for flag in summary['host']['flags']:
            self.assertIn(flag, history)
        self.assertIn('frozen combined source/test candidate', history)
        self.assertIn('Earlier default-host crash reports remain unresolved', history)
        self.assertIn('not a full default-host acceptance claim', history)
        self.assertIn('Those figures belong to that commit', guide)

    def test_runtime_and_state_entry_points_are_current(self):
        room = (UI / 'BROWSER-ROOM.md').read_text(encoding="utf-8")
        registry = (UI / 'MACHINE-REGISTRY.md').read_text(encoding="utf-8")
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
        self.assertIn('/licences/RELEASE-READINESS.md', (UI / 'src/licences.html').read_text(encoding="utf-8"))
        text = ' '.join(source.decode().split())
        for phrase in ['Not cleared for public', 'not a universal licence condition',
                       'Changed-file notice repair', 'include/config.h', 'Makefile.common',
                       'Original edit dates', 'not legal clearance']:
            self.assertIn(phrase, text)

if __name__ == '__main__':
    unittest.main(verbosity=2)
