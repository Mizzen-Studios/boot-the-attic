import pathlib,re,unittest,urllib.parse,xml.etree.ElementTree as ET
CSS=(pathlib.Path(__file__).parents[1]/'src/ide-refinements.css').read_text()
IDS=('ideSave','stopBtn','pauseBtn','ideUndo','ideRedo','ideIndent','ideOutdent','ideNewFile','ideRenameFile','ideDeleteFile')
class PanelIcons(unittest.TestCase):
 def test_valid_distinct_vectors(self):
  masks=[]
  for id in IDS:
   m=re.search(r'#'+id+r'\{--ide-panel-icon:url\("([^"]+)"\)',CSS)
   self.assertIsNotNone(m,id)
   masks.append(m[1])
   self.assertEqual(ET.fromstring(urllib.parse.unquote(m[1].split(',',1)[1])).attrib['viewBox'],'0 0 24 24')
  self.assertEqual(len(set(masks)),10)
 def test_each_action_has_decorative_icon_and_mobile_target(self):
  for id in IDS:
   self.assertIn('.modern-workbench #'+id+'::before',CSS)
   self.assertIn('.modern-workbench.ide-compact #'+id,CSS)
  self.assertIn('content:""',CSS)
  self.assertNotIn('font-size:0',CSS)
  for id in IDS:
   rules=re.findall(r'[^{}]*#'+id+r'::before[^{}]*\{([^{}]*)\}',CSS)
   self.assertTrue(rules,id)
   for rule in rules:self.assertNotIn('display:none',rule)
 def test_dynamic_labels_are_unaffected(self):
  self.assertIn('-webkit-mask:var(--ide-panel-icon)',CSS)
  self.assertIn('mask:var(--ide-panel-icon)',CSS)
  self.assertIn('background:ButtonText',CSS)
if __name__=='__main__':unittest.main()
