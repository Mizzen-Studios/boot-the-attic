"""Run from the study directory: python verify_nes_cpu07_rear_window.py original.jpg"""
import io
import json
from pathlib import Path
import struct
import sys
from unittest import TestCase, main

from PIL import Image, ImageDraw
import export_nes_cpu07_rear_window as e

photo_path = Path(sys.argv.pop(1))
phase = photo_path.read_bytes()


class Study(TestCase):
    def test_digest(self):
        with self.assertRaisesRegex(ValueError, 'pinned'):
            e.make(phase[:-1] + bytes([phase[-1] ^ 1]))

    def test_false_trace(self):
        rgb = e.read_pinned(phase)
        # A line seven pixels below simple path E lands in the dark gap.
        with self.assertRaisesRegex(ValueError, 'ridge'):
            e.measure(rgb, [(704,53),(843,51)])

    def test_regenerate(self):
        ev, contours = e.make(phase)
        self.assertEqual(len(ev['routes']),8)
        self.assertEqual(len(contours['surfaces']['backCopper']),8)
        for expected, val in [('nes-cpu07-rear-window.json', ev), ('contours.json', contours)]:
            self.assertEqual(json.loads(json.dumps(val)),json.loads(Path(expected).read_text()))
        self.assertEqual(sum(s['sampleCount'] for r in ev['routes'].values()
                             for s in r['segmentSamples']),3676)

    def test_mesh_metadata(self):
        glb = Path('nes-cpu07-rear-window.glb').read_bytes()
        magic, ver, length, jsonsize, tag = struct.unpack('<4s4I',glb[:20])
        self.assertEqual((magic,ver,length,tag),(b'glTF',2,len(glb),0x4e4f534a))
        obj = json.loads(glb[20:20+jsonsize])
        self.assertEqual(obj['extras']['sourceSha256'],e.SOURCE_SHA)
        self.assertEqual({mesh['name'] for mesh in obj['meshes']},{'body','backCopper'})
        self.assertRegex(obj['extras']['modelScope'], 'not a full board')


if __name__ == '__main__':
    left,top,right,bottom=e.X0-35,e.Y0-30,e.X0+1190,e.Y0+170
    with Image.open(io.BytesIO(phase)) as im:
        base = im.crop((left,top,right,bottom)).convert('RGBA')
    over=Image.new('RGBA',base.size); dr=ImageDraw.Draw(over)
    for k, route in e.PATHS.items():
        pts=[(x+35,y+30) for x,y in route]
        dr.line(pts,fill='#ffab4058',width=3,joint='curve')
        for x,y in (pts[0],pts[-1]):
            dr.ellipse((x-7,y-7,x+7,y+7),outline='#ffab40ff',width=2)
            dr.text((x+7,y+1),k,fill='white',stroke_width=2,stroke_fill='black')
    Image.alpha_composite(base,over).save('nes-cpu07-rear-window-overlay.png')
    main()
