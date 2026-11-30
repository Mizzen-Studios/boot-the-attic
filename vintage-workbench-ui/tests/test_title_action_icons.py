import unittest, pathlib, re, urllib.parse, xml.etree.ElementTree as ET
CSS = (pathlib.Path(__file__).parents[1] / 'src/ide-refinements.css').read_text()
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
if __name__=='__main__':unittest.main()
