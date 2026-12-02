import unittest, pathlib, re, urllib.parse, xml.etree.ElementTree as ET
CSS = (pathlib.Path(__file__).parents[1] / 'src/ide-refinements.css').read_text()
HTML = (pathlib.Path(__file__).parents[1] / 'src/room.html').read_text(encoding='utf-8')
class TitleActionIcons(unittest.TestCase):
    def test_both_actions_have_valid_vector_masks(self):
        for action in ('idePrimaryAction', 'ideCommandsToggle'):
            rule = re.search(r'#'+action+r'\{--ide-action-icon:url\("([^"]+)"\)', CSS)
            self.assertIsNotNone(rule, action)
            svg=ET.fromstring(urllib.parse.unquote(rule[1].split(',',1)[1]))
            self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
    def test_icons_do_not_replace_accessible_button_labels(self):
        self.assertIn('content:""', CSS)
        self.assertNotIn('font-size:0', CSS)
        self.assertIn('mask:var(--ide-action-icon)', CSS)
        self.assertIn('-webkit-mask:var(--ide-action-icon)', CSS)
    def test_mobile_targets_and_forced_colors(self):
        self.assertRegex(CSS, r'ide-compact #ideCommandsToggle\{min-height:var\(--ide-tap,44px\)\}')
        self.assertRegex(CSS, r'ide-compact #idePrimaryAction,[^{]*ide-compact #ideCommandsToggle\{min-height:var\(--ide-tap,44px\)\}')
        self.assertIn('background:ButtonText', CSS)
    def test_existing_sidebar_icons_retained(self):
        self.assertIn('button>svg,.modern-workbench.ide-compact .ide-activity button>img{min-width:18px', CSS)
    def test_create_paintbrush_and_library_remote_activity_icons(self):
        for button, label in (('foundryToggle', 'Create'), ('libraryOpen', 'Library')):
            body = re.search(r'<button id="'+button+r'"[^>]*>(.*?)</button>', HTML, re.S)
            self.assertIsNotNone(body, button)
            svg = ET.fromstring(re.search(r'<svg\b.*?</svg>', body[1], re.S)[0])
            self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
            self.assertEqual(svg.attrib['aria-hidden'], 'true')
            self.assertTrue(list(svg), button)
            self.assertIn('<span class="ide-activity-label">'+label+'</span>', body[1])
        create = re.search(r'<button id="foundryToggle"[^>]*>(.*?)</button>', HTML, re.S)[1]
        library = re.search(r'<button id="libraryOpen"[^>]*>(.*?)</button>', HTML, re.S)[1]
        self.assertIn('<path d="M21 3l-9 9', create)
        self.assertNotIn('<rect', create)
        self.assertIn('<rect x="6.5" y="2" width="11" height="20" rx="1.5"/>', library)
        self.assertNotIn('M21 3l-9 9', library)
    def test_start_here_has_no_standalone_activity_button_or_tab(self):
        self.assertNotIn('id="creationToggle"', HTML)
        self.assertNotIn('id="creationClose"', HTML)
        self.assertNotIn('id="learningTabStart"', HTML)
        self.assertNotIn('id="startHereLesson"', HTML)
        self.assertIn('id="learningToggle"', HTML)
        # Project lessons are chosen in the existing Learning chooser and open a shared project view.
        self.assertRegex(HTML, r'<button id="learningPicker"[^>]*aria-controls="learningBrowse"')
        cards = HTML.index('id="learningProjectCards"')
        view = HTML.index('<section id="learningProjectView"')
        guide = HTML.index('id="creationGuide"')
        self.assertGreater(HTML.index('id="learningBrowse"'), HTML.index('<section id="learningPanel"'))
        self.assertLess(HTML.index('id="learningBrowse"'), cards)
        self.assertLess(cards, view)
        self.assertLess(view, HTML.index('id="learningProjectAction"'))
        self.assertLess(HTML.index('id="learningProjectAction"'), guide)
        self.assertLess(view, HTML.index('id="learningStartBack"'))
        self.assertLess(guide, HTML.index('id="creationAction"'))
class ActivityRailIcons(unittest.TestCase):
    HTML = (pathlib.Path(__file__).parents[1] / 'src/room.html').read_text()
    def button(self, ident):
        found = re.search(r'<button id="'+ident+r'"[^>]*>(.*?)</button>', self.HTML, re.S)
        self.assertIsNotNone(found, ident)
        return found[0], ET.fromstring('<r>'+found[1].replace('&','&amp;')+'</r>')
    def test_library_is_a_handheld_remote_with_directional_pad_and_buttons(self):
        tag, root = self.button('libraryOpen')
        svg = root.find('svg')
        self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
        shapes = [child.tag for child in svg]
        # One remote body, a cross-shaped directional pad, and round buttons.
        self.assertEqual(shapes.count('rect'), 1)
        self.assertEqual(shapes.count('circle'), 2)
        pad = [child.attrib['d'] for child in svg if child.tag == 'path']
        self.assertTrue(any(re.search(r'v\d[^M]*M[\d. ]+h\d', d) for d in pad), 'directional cross')
        body = svg.find('rect').attrib
        self.assertLess(float(body['width']), float(body['height']), 'upright handheld body')
        # The old cartridge-shelf glyph (two stacked rects and a slanted spine) is gone.
        self.assertNotIn('M15 4l5-1 3 16-5 1-3-16Z', self.HTML)
    def test_create_is_a_paintbrush_with_a_distinct_brush_head(self):
        tag, root = self.button('foundryToggle')
        svg = root.find('svg')
        self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
        paths = svg.findall('path')
        self.assertEqual(len(svg), 1)
        d = paths[0].attrib['d']
        subpaths = [part for part in re.split(r'(?=M)', d) if part]
        # Handle, ferrule and a curved bristle head, not the old sprite-grid glyph.
        self.assertEqual(len(subpaths), 3)
        self.assertTrue(any('c' in part.lower() for part in subpaths), 'curved brush head')
        self.assertIsNone(svg.find('rect'))
        self.assertNotIn('M9 3v18M15 3v18M3 9h18M3 15h18', self.HTML)
    def test_new_icons_are_decorative_and_buttons_keep_names(self):
        for ident, label, title in (('libraryOpen', 'Library', 'Game Library'), ('foundryToggle', 'Create', 'Create: sprites and worlds')):
            tag, root = self.button(ident)
            svg = root.find('svg')
            self.assertEqual(svg.attrib['aria-hidden'], 'true')
            self.assertEqual(svg.attrib['focusable'], 'false')
            self.assertEqual(root.find("span[@class='ide-activity-label']").text, label)
            self.assertIn('title="'+title+'"', tag)
            self.assertIn('aria-controls=', tag)
            self.assertIn('aria-expanded="false"', tag)
    def test_start_here_has_no_separate_rail_entry_and_divider_class_moves_to_create(self):
        self.assertNotIn('id="creationToggle"', self.HTML)
        self.assertNotIn('>Start here</span>', self.HTML)
        tag, _ = self.button('foundryToggle')
        self.assertIn('ide-activity-first-extra', tag)
        self.assertEqual(self.HTML.count('ide-activity-first-extra'), 1)
        rail = self.HTML.split('<nav class="ide-activity"')[1].split('</nav>')[0]
        order = [m[1] for m in re.finditer(r'<button id="(\w+)"', rail)]
        self.assertEqual(order[:4], ['ideFilesToggle', 'ideFindToggle', 'ideScmToggle', 'ideRunToggle'])
        self.assertEqual(order[4:8], ['foundryToggle', 'libraryOpen', 'learningToggle', 'remixToggle'])
    def test_sibling_icons_stay_single_sharp_line_glyphs(self):
        for ident in ('ideFilesToggle', 'learningToggle'):
            tag, root = self.button(ident)
            self.assertEqual(root.find('svg').attrib['viewBox'], '0 0 24 24')
if __name__=='__main__':unittest.main()
