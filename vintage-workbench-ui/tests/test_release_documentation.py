"""Current entry-point consistency. Not legal, runtime or browser clearance."""
import json
from pathlib import Path
import functools
import re
import subprocess
import unittest

UI = Path(__file__).resolve().parents[1]
ROOT = UI.parent

# Independent expectations for the current catalog. Written out here, not derived from the docs or the catalog.
CURRENT_LESSON_COUNT = 47
CURRENT_PATHS = [('gameboy', 'Game Boy', 6), ('dos', 'DOS PC', 9), ('nes', 'NES', 6), ('c64', 'Commodore 64', 6),
                 ('atari', 'Atari 800', 6), ('atari2600', 'Atari 2600', 7), ('spectrum', 'ZX Spectrum', 7)]
CURRENT_GOALS = {
    'move': ('Move a character', {'gameboy': 'ghost-position', 'dos': 'dos-position', 'nes': 'nes-position', 'c64': 'c64-position',
                                   'atari': 'atari-position', 'atari2600': 'atari2600-position', 'spectrum': 'spectrum-cell'}),
    'limit': ('Stop at a wall', {'gameboy': 'gameboy-boundary', 'dos': 'dos-boundary', 'nes': 'nes-boundary', 'c64': 'c64-boundary',
                                 'atari': 'atari-boundary', 'atari2600': 'atari2600-boundary', 'spectrum': 'spectrum-boundary'}),
    'colour': ('Change a colour', {'gameboy': 'gameboy-palette', 'dos': 'dos-colour', 'nes': 'nes-palette', 'c64': 'c64-background',
                                   'atari': 'atari-colour', 'atari2600': 'atari2600-colour', 'spectrum': 'spectrum-attributes'}),
}
# Lessons added after the historical 42-lesson catalog.
NEW_LESSONS = ['dos-position', 'dos-colour', 'dos-boundary', 'atari2600-boundary', 'spectrum-boundary']

CATALOG_SCRIPT = ' '.join([
    "import {LEARNING_LESSONS,LEARNING_PATHS,LEARNING_GOALS,lessonById,goalGaps} from './src/learning-catalog.mjs';",
    "const pick = id => { const l = lessonById(id); return {id, title:l.title, level:l.level, minutes:l.minutes, concept:l.concept,",
    "introduction:l.introduction, challenge:l.challenge, observe:l.observe, stretch:l.stretch}; };",
    "console.log(JSON.stringify({count:LEARNING_LESSONS.length, uniqueIds:new Set(LEARNING_LESSONS.map(l=>l.id)).size,",
    "titles:Object.fromEntries(LEARNING_LESSONS.map(l=>[l.id,l.title])),",
    "paths:LEARNING_PATHS.map(p=>({machineId:p.machineId, title:p.title, lessons:p.lessons.map(pick)})),",
    "goals:LEARNING_GOALS.map(g=>({id:g.id, label:g.label, lessons:g.lessons, notes:g.notes, gaps:goalGaps(g.id)})),",
    "dedicated:LEARNING_LESSONS.filter(l=>l.dedicatedSample===true).map(l=>l.id)}));",
])

def normalize(text):
    return ' '.join(text.split())

@functools.lru_cache(maxsize=None)
def _catalog_json():
    return subprocess.check_output(['node', '--input-type=module', '-e', CATALOG_SCRIPT], cwd=UI)

def catalog_snapshot():
    return json.loads(_catalog_json())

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

    def test_lesson_counts_and_paths_match_actual_catalog(self):
        catalog = catalog_snapshot()
        self.assertEqual(sum(count for _, _, count in CURRENT_PATHS), CURRENT_LESSON_COUNT)
        self.assertEqual(catalog['count'], CURRENT_LESSON_COUNT)
        self.assertEqual(catalog['uniqueIds'], CURRENT_LESSON_COUNT)
        self.assertEqual([(p['machineId'], p['title'], len(p['lessons'])) for p in catalog['paths']], CURRENT_PATHS)
        self.assertEqual(catalog['dedicated'], ['dos-position', 'dos-colour', 'dos-boundary', 'spectrum-boundary'])

    def test_portable_goals_cover_all_seven_machines_without_auth(self):
        catalog = catalog_snapshot()
        self.assertEqual([(g['id'], g['label']) for g in catalog['goals']],
                         [(goal_id, label) for goal_id, (label, _) in CURRENT_GOALS.items()])
        for goal in catalog['goals']:
            with self.subTest(goal=goal['id']):
                self.assertEqual(goal['lessons'], CURRENT_GOALS[goal['id']][1])
                self.assertEqual(sorted(goal['lessons']), sorted(machine for machine, _, _ in CURRENT_PATHS))
                self.assertEqual(goal['gaps'], [])
        source = (UI / 'src/learning-catalog.mjs').read_text(encoding="utf-8")
        self.assertIn('No account, model, telemetry or remote assets', source)
        self.assertIsNone(re.search(r'^\s*import\s', source, re.MULTILINE), 'Catalog must not import modules')
        self.assertIsNone(re.search(r'\b(?:fetch|require|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB)\s*\(', source),
                          'Catalog must not call network, storage or module-loading APIs')

    def test_course_guide_matches_catalog_order_and_new_lessons(self):
        catalog = catalog_snapshot()
        raw = (UI / 'LEARNING-COURSES.md').read_text(encoding="utf-8")
        courses = normalize(raw)
        sections = {m.group(1).strip(): m.group(2) for m in re.finditer(r'^## ([^\n]+)\n(.*?)(?=^## |\Z)', raw, re.MULTILINE | re.DOTALL)}
        summary = ', '.join(f'{title} {count}' for _, title, count in CURRENT_PATHS)
        self.assertIn(f'{CURRENT_LESSON_COUNT} optional local challenges: {summary}.', courses)
        self.assertNotIn('42 optional local challenges', courses)
        for path in catalog['paths']:
            with self.subTest(path=path['machineId']):
                headings = re.findall(r'^### (\d+)\. (.+)$', sections[path['title']], re.MULTILINE)
                self.assertEqual(headings, [(str(i), lesson['title']) for i, lesson in enumerate(path['lessons'], 1)])
        for path in catalog['paths']:
            section = normalize(sections[path['title']])
            for lesson in path['lessons']:
                if lesson['id'] not in NEW_LESSONS:
                    continue
                with self.subTest(lesson=lesson['id']):
                    self.assertIn(normalize(f"{lesson['level']} \u00b7 about {lesson['minutes']} minutes \u00b7 {lesson['concept']}"), section)
                    for expected in [lesson['introduction'], f"**Try it:** {lesson['challenge']}",
                                     f"**Compare:** {lesson['observe']}", f"**Keep exploring:** {lesson['stretch']}"]:
                        self.assertIn(normalize(expected), section)
        self.assertEqual(sorted(l['id'] for p in catalog['paths'] for l in p['lessons'] if l['id'] in NEW_LESSONS), sorted(NEW_LESSONS))

    def test_course_guide_goal_table_matches_catalog_goals(self):
        catalog = catalog_snapshot()
        raw = (UI / 'LEARNING-COURSES.md').read_text(encoding="utf-8")
        match = re.search(r'^## Portable goals\n(.*?)(?=^## |\Z)', raw, re.MULTILINE | re.DOTALL)
        self.assertIsNotNone(match)
        section = normalize(match.group(1))
        rows = {line.split('|')[1].strip(): line for line in match.group(1).splitlines() if line.startswith('| ') and '---' not in line}
        header = [cell.strip() for cell in next(l for l in match.group(1).splitlines() if l.startswith('| Goal')).strip('|').split('|')]
        self.assertEqual(header, ['Goal'] + [title for _, title, _ in CURRENT_PATHS])
        for goal in catalog['goals']:
            with self.subTest(goal=goal['id']):
                cells = [cell.strip() for cell in rows[goal['label']].strip().strip('|').split('|')]
                self.assertEqual(cells, [goal['label']] + [catalog['titles'][goal['lessons'][machine]] for machine, _, _ in CURRENT_PATHS])
                for note in goal['notes'].values():
                    self.assertIn(normalize(note), section)
        self.assertIn('Every goal currently covers all seven machines', section)
        self.assertIn('needs no account, sign-in or Kiro connection', section)

    def test_current_docs_state_counts_and_keep_historical_42_records_historical(self):
        summary = ', '.join(f'{title} {count}' for _, title, count in CURRENT_PATHS)
        courses = normalize((UI / 'LEARNING-COURSES.md').read_text(encoding="utf-8"))
        workbench = normalize((UI / 'LEARNING-WORKBENCH.md').read_text(encoding="utf-8"))
        studio = normalize((UI / 'LEARNING-STUDIO.md').read_text(encoding="utf-8"))
        provenance = normalize((ROOT / 'KIRO-PROVENANCE.md').read_text(encoding="utf-8"))
        for phrase in ['Recorded for the historical 42-lesson catalog', 'not regenerated for the five later lessons',
                       'records the 42-lesson catalog as it stood on that date', 'The 42-lesson expansion did not add']:
            self.assertIn(phrase, courses)
        self.assertIn(f'**{CURRENT_LESSON_COUNT} versioned hands-on challenges** ({summary})', workbench)
        self.assertIn('complete 47-challenge catalog', workbench)
        self.assertIn('for all 47 challenges', workbench)
        for stale in ['42 versioned', 'All 42 challenges', 'for all 42 challenges', 'until its six challenges']:
            self.assertNotIn(stale, workbench)
        for phrase in ['recorded at the 42-lesson expansion', 'not regenerated for the five later lessons',
                       'involves no account, sign-in or Kiro connection']:
            self.assertIn(phrase, workbench)
        self.assertIn('The 47 lessons can be browsed as cards', studio)
        self.assertNotIn('The 42 lessons', studio)
        self.assertIn('needs no account, sign-in or Kiro connection', studio)
        self.assertIn(f'current {CURRENT_LESSON_COUNT}-lesson Learning catalog ({summary})', provenance)
        self.assertNotIn('current 42-lesson', provenance)
        for phrase in ['historical 42-lesson catalog', 'five later lessons', 'not part of that historical 42-lesson record',
                       'Kiro CLI authored the portable-goal wiring plus the five new lessons and their scoped tests',
                       'scoped Kiro CLI sessions on 2 December 2026',
                       'Local test execution and review are separate from that authorship',
                       'No archived receipt for those sessions is published in this repository',
                       'no historical receipt above covers them',
                       'No live in-product Kiro feedback or hook use is claimed',
                       'Provenance of their bundled sample sources is not asserted here']:
            self.assertIn(phrase, provenance)
        self.assertNotIn('No Kiro request, response, receipt or hook run is recorded for these additions', provenance)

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
