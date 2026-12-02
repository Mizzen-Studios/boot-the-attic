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
    def test_create_paintbrush_and_library_controller_activity_icons(self):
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
        # The two glyphs are different shapes; Library no longer reuses the brush or the old remote.
        self.assertNotEqual(re.search(r'<svg\b.*?</svg>', create, re.S)[0], re.search(r'<svg\b.*?</svg>', library, re.S)[0])
        self.assertNotIn('<rect', create)
        self.assertNotIn('<rect', library)
    def test_start_here_has_no_standalone_activity_button_or_tab(self):
        self.assertNotIn('id="creationToggle"', HTML)
        self.assertNotIn('id="creationClose"', HTML)
        self.assertNotIn('id="learningTabStart"', HTML)
        self.assertNotIn('id="startHereLesson"', HTML)
        self.assertIn('id="learningToggle"', HTML)
        # Project lessons are chosen in the one native lesson select and open a shared project view. The picker button,
        # browse dialog, project cards and Back button no longer exist.
        for gone in ('learningPicker', 'learningBrowse', 'learningBrowseClose', 'learningProjectCards', 'learningLessonCards', 'learningStartBack'):
            self.assertNotIn('id="'+gone+'"', HTML, gone)
        self.assertEqual(HTML.count('id="learningSelect"'), 1)
        select = re.search(r'<select id="learningSelect"[^>]*>', HTML)
        self.assertIsNotNone(select)
        self.assertIn('aria-label="Lesson"', select[0])
        self.assertIn('aria-describedby="learningPathSummary"', select[0])
        view = HTML.index('<section id="learningProjectView"')
        guide = HTML.index('id="creationGuide"')
        self.assertGreater(HTML.index('id="learningSelect"'), HTML.index('<section id="learningPanel"'))
        self.assertLess(HTML.index('id="learningSelect"'), view)
        self.assertLess(view, HTML.index('id="learningProjectAction"'))
        self.assertLess(HTML.index('id="learningProjectAction"'), guide)
        self.assertLess(guide, HTML.index('id="creationAction"'))
class ActivityRailIcons(unittest.TestCase):
    HTML = (pathlib.Path(__file__).parents[1] / 'src/room.html').read_text(encoding='utf-8')
    def button(self, ident):
        found = re.search(r'<button id="'+ident+r'"[^>]*>(.*?)</button>', self.HTML, re.S)
        self.assertIsNotNone(found, ident)
        return found[0], ET.fromstring('<r>'+found[1].replace('&','&amp;')+'</r>')
    def test_library_is_a_game_controller_with_directional_pad_and_buttons(self):
        tag, root = self.button('libraryOpen')
        svg = root.find('svg')
        self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
        self.assertEqual([child.tag for child in svg], ['path', 'path', 'circle', 'circle'])
        self.assertIsNone(svg.find('rect'))
        body, pad, *_ = [child.attrib['d'] for child in svg if child.tag == 'path']
        # One closed, curved controller body with grips, not the old upright remote or cartridge shelf.
        self.assertTrue(body.rstrip().endswith('Z'))
        self.assertEqual(body.count('M'), 1)
        self.assertRegex(body, r'[cC]')
        # Cross-shaped directional pad: a vertical and a horizontal stroke that meet.
        cross = re.fullmatch(r'M([\d.]+) ([\d.]+)v([\d.]+)M([\d.]+) ([\d.]+)h([\d.]+)', pad)
        self.assertIsNotNone(cross, 'directional cross')
        vx, vy, vlen, hx, hy, hlen = map(float, cross.groups())
        self.assertTrue(hx < vx < hx + hlen and vy < hy < vy + vlen, 'cross arms intersect')
        # D-pad on the left half, two action buttons on the right half, all inside the 24px box.
        self.assertLess(vx, 12)
        circles = svg.findall('circle')
        self.assertEqual(len(circles), 2)
        for circle in circles:
            self.assertGreater(float(circle.attrib['cx']), 12)
            self.assertTrue(0 < float(circle.attrib['cy']) < 24)
        self.assertNotIn('M15 4l5-1 3 16-5 1-3-16Z', self.HTML)
    def test_create_is_a_paintbrush_with_a_distinct_brush_head(self):
        tag, root = self.button('foundryToggle')
        svg = root.find('svg')
        self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
        paths = svg.findall('path')
        self.assertEqual(len(svg), 1)
        d = paths[0].attrib['d']
        subpaths = [part for part in re.split(r'(?=M)', d) if part]
        # A closed rounded handle and a closed, curved, tapered bristle head. No exact path is pinned.
        self.assertEqual(len(subpaths), 2)
        handle, head = subpaths
        self.assertTrue(handle.rstrip().endswith('Z'))
        self.assertIn('A', handle, 'rounded handle end')
        self.assertTrue(head.rstrip().endswith('Z'))
        self.assertRegex(head, r'C')
        def points(part):
            nums = [float(n) for n in re.findall(r'-?\d+(?:\.\d+)?', re.sub(r'A[^A-Za-z]*', 'A', part))]
            return list(zip(nums[0::2], nums[1::2]))
        handle_pts, head_pts = points(handle), points(head)
        for x, y in handle_pts + head_pts:
            self.assertTrue(1 <= x <= 23 and 1 <= y <= 23, (x, y))
        # Handle sits toward the top right; the head tapers to a tip toward the bottom left.
        self.assertGreater(max(x - y for x, y in handle_pts), 10)
        tip = min(head_pts, key=lambda p: p[0] - p[1])
        self.assertLess(tip[0], 8)
        self.assertGreater(tip[1], 16)
        self.assertIsNone(svg.find('rect'))
        self.assertNotIn('M21 3l-9 9M10.2 10.2l3.6 3.6', self.HTML)
        self.assertNotIn('M9 3v18M15 3v18M3 9h18M3 15h18', self.HTML)
    def test_new_icons_are_decorative_and_buttons_keep_names(self):
        for ident, label, title in (('libraryOpen', 'Library', 'Game Library'), ('foundryToggle', 'Create', 'Create: sprites and worlds'), ('learningToggle', 'Learning', 'Learning: lessons and first projects'), ('kiroToggle', 'Kiro', 'Kiro assistant')):
            tag, root = self.button(ident)
            svg = root.find('svg')
            self.assertEqual(svg.attrib['aria-hidden'], 'true')
            self.assertEqual(svg.attrib['focusable'], 'false')
            self.assertEqual(root.find("span[@class='ide-activity-label']").text, label)
            self.assertIn('title="'+title+'"', tag)
            self.assertIn('aria-controls=', tag)
            self.assertIn('aria-expanded="false"', tag)
    def test_learning_leads_the_extras_and_owns_the_divider_class(self):
        self.assertNotIn('id="creationToggle"', self.HTML)
        self.assertNotIn('>Start here</span>', self.HTML)
        self.assertEqual(self.HTML.count('ide-activity-first-extra'), 1)
        learning, _ = self.button('learningToggle')
        self.assertIn('ide-activity-first-extra', learning)
        for ident in ('foundryToggle', 'libraryOpen', 'remixToggle', 'kiroToggle'):
            tag, _ = self.button(ident)
            self.assertIn('ide-activity-extra', tag)
            self.assertNotIn('ide-activity-first-extra', tag, ident)
        rail = self.HTML.split('<nav class="ide-activity"')[1].split('</nav>')[0]
        order = [m[1] for m in re.finditer(r'<button id="(\w+)"', rail)]
        self.assertEqual(order[:4], ['ideFilesToggle', 'ideFindToggle', 'ideScmToggle', 'ideRunToggle'])
        self.assertEqual(order[4:9], ['learningToggle', 'foundryToggle', 'libraryOpen', 'remixToggle', 'kiroToggle'])
        self.assertEqual(order.index('learningToggle') + 1, order.index('foundryToggle'))
        self.assertEqual(order.index('foundryToggle') + 1, order.index('libraryOpen'))
    def test_learning_ask_kiro_uses_the_sidebar_ghost_and_chevrons_are_svg(self):
        _, rail = self.button('kiroToggle')
        _, ask = self.button('learningKiroToggle')
        rail_paths = [p.attrib['d'] for p in rail.find('svg')]
        ask_svg = ask.find('svg')
        self.assertEqual([p.attrib['d'] for p in ask_svg], rail_paths)
        self.assertEqual(ask_svg.attrib['viewBox'], '0 0 24 24')
        self.assertEqual(ask_svg.attrib['aria-hidden'], 'true')
        self.assertEqual(ask_svg.attrib['class'], 'lw-ico')
        self.assertEqual(ask.find('span').text, 'Ask Kiro')
        for ident, label in (('learningPrev', 'Previous slide'), ('learningNext', 'Next slide')):
            tag, root = self.button(ident)
            self.assertIn('aria-label="'+label+'"', tag)
            svg = root.find('svg')
            self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
            self.assertEqual(svg.attrib['aria-hidden'], 'true')
            self.assertEqual(len(svg.findall('path')), 1)
            self.assertNotIn('‹', tag)
            self.assertNotIn('›', tag)
    def test_sidebar_kiro_is_an_inline_outline_ghost(self):
        tag, root = self.button('kiroToggle')
        self.assertNotIn('<img', tag)
        self.assertNotIn('assistant-spark', tag)
        svg = root.find('svg')
        self.assertEqual(svg.attrib['viewBox'], '0 0 24 24')
        self.assertEqual([child.tag for child in svg], ['path', 'path'])
        body, eyes = [child.attrib['d'] for child in svg]
        # Domed head (arc), straight sides and a scalloped hem, closed; two short eye strokes.
        self.assertTrue(body.rstrip().endswith('Z'))
        self.assertRegex(body, r'a\d')
        self.assertEqual(eyes.count('M') + eyes.count('m'), 2)
        self.assertIn('Kiro assistant', tag)
    def test_every_rail_icon_is_the_same_unfilled_inline_outline_style(self):
        rail = self.HTML.split('<nav class="ide-activity"')[1].split('</nav>')[0]
        idents = [m[1] for m in re.finditer(r'<button id="(\w+)"', rail)]
        self.assertEqual(len(idents), 10)
        for ident in idents:
            tag, root = self.button(ident)
            self.assertIsNone(root.find('img'), ident)
            svg = root.find('svg')
            self.assertEqual(svg.attrib['viewBox'], '0 0 24 24', ident)
            self.assertEqual(svg.attrib['aria-hidden'], 'true', ident)
            self.assertEqual(svg.attrib['focusable'], 'false', ident)
            # Colour and weight come from the shared stylesheet, not per-icon attributes.
            for node in svg.iter():
                for attr in ('fill', 'stroke', 'stroke-width', 'style', 'class'):
                    self.assertNotIn(attr, node.attrib, ident)
            self.assertIsNotNone(root.find("span[@class='ide-activity-label']"), ident)
    def test_sibling_icons_stay_single_sharp_line_glyphs(self):
        for ident in ('ideFilesToggle', 'learningToggle'):
            tag, root = self.button(ident)
            self.assertEqual(root.find('svg').attrib['viewBox'], '0 0 24 24')
if __name__=='__main__':unittest.main()
