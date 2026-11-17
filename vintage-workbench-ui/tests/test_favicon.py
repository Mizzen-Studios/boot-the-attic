from pathlib import Path
import struct
import unittest
p=Path(__file__).resolve().parents[1]/'src'
class Icons(unittest.TestCase):
 def test_png(self):
  for f,sz in [('favicon-32.png',(32,32)),('apple-touch-icon.png',(180,180))]:
   b=(p/f).read_bytes();self.assertEqual(b[:8],b'\x89PNG\r\n\x1a\n');self.assertEqual(struct.unpack('>II',b[16:24]),sz)
 def test_ico(self):
  b=(p/'favicon.ico').read_bytes();self.assertEqual(struct.unpack('<HHH',b[:6]),(0,1,3));self.assertEqual({(b[6+j*16],b[7+j*16]) for j in range(3)},{(16,16),(32,32),(48,48)})
 def test_both_pages(self):
  for f in ['index.html','room.html']:
   s=(p/f).read_text();self.assertEqual(s.count('rel="icon"'),3);self.assertIn('rel="apple-touch-icon"',s)
   for target in ['favicon.ico','favicon-32.png','favicon.svg','apple-touch-icon.png']:self.assertIn('/'+target+'?v=2',s);self.assertTrue((p/target).is_file())
if __name__=='__main__':unittest.main()
