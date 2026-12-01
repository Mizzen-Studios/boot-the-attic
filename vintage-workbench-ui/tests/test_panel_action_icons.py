import pathlib,re,unittest,urllib.parse,xml.etree.ElementTree as ET
CSS=(pathlib.Path(__file__).parents[1]/'src/ide-refinements.css').read_text()
IDS=('ideSave','stopBtn','pauseBtn','ideUndo','ideRedo','ideIndent','ideOutdent','ideNewFile','ideRenameFile','ideDeleteFile')
SVG_IDS=('ideNewFile',)  # Explorer icon buttons that ship an inline SVG; a mask would draw a second icon.
MASK_IDS=tuple(id for id in IDS if id not in SVG_IDS)
HTML=(pathlib.Path(__file__).parents[1]/'src/room.html').read_text()
class PanelIcons(unittest.TestCase):
 def test_inline_svg_buttons_have_no_mask_duplicate(self):
  for id in SVG_IDS:
   m=re.search(r'<button id="'+id+r'"[^>]*>(.*?)</button>',HTML,re.S)
   self.assertIsNotNone(m,id)
   self.assertEqual(m[1].count('<svg'),1,id)
   self.assertNotIn('#'+id+'::before',CSS,id)
   self.assertNotIn('#'+id+'{--ide-panel-icon',CSS,id)
   self.assertIn('.modern-workbench.ide-compact #'+id,CSS)
 def test_valid_distinct_vectors(self):
  masks=[]
  for id in MASK_IDS:
   m=re.search(r'#'+id+r'\{--ide-panel-icon:url\("([^"]+)"\)',CSS)
   self.assertIsNotNone(m,id)
   masks.append(m[1])
   self.assertEqual(ET.fromstring(urllib.parse.unquote(m[1].split(',',1)[1])).attrib['viewBox'],'0 0 24 24')
  self.assertEqual(len(set(masks)),len(MASK_IDS))
 def test_each_action_has_decorative_icon_and_mobile_target(self):
  for id in IDS:
   self.assertIn('.modern-workbench.ide-compact #'+id,CSS)
  for id in MASK_IDS:
   self.assertIn('.modern-workbench #'+id+'::before',CSS)
  self.assertIn('content:""',CSS)
  self.assertNotIn('font-size:0',CSS)
  for id in MASK_IDS:
   rules=re.findall(r'[^{}]*#'+id+r'::before[^{}]*\{([^{}]*)\}',CSS)
   self.assertTrue(rules,id)
   for rule in rules:self.assertNotIn('display:none',rule)
 def test_dynamic_labels_are_unaffected(self):
  self.assertIn('-webkit-mask:var(--ide-panel-icon)',CSS)
  self.assertIn('mask:var(--ide-panel-icon)',CSS)
  self.assertIn('background:ButtonText',CSS)
if __name__=='__main__':unittest.main()
