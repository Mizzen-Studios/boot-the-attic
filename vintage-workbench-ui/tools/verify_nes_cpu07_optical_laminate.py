"""python verify_nes_cpu07_optical_laminate.py front.jpg rear.jpg registration.json evidence.json"""
import argparse
import io
import json
from pathlib import Path
import unittest

import numpy as np
from PIL import Image

import export_nes_cpu07_optical_laminate as mapper


class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.front,cls.rear,cls.reg=[p.read_bytes() for p in ARGS[:3]]
        cls.actual=mapper.make(cls.front,cls.rear,cls.reg)
        cls.reference=json.loads(ARGS[3].read_text())

    def test_same_output(self):
        self.assertEqual(self.actual,self.reference)

    def test_wrong_inputs_and_interior_edge(self):
        for args in ((self.rear,self.front,self.reg),
                     (self.front,self.rear,self.reg+b' ')):
            with self.assertRaisesRegex(ValueError,'pinned'):
                mapper.make(*args)
        with Image.open(io.BytesIO(self.rear)) as im:
            data=np.asarray(im.convert('RGB'),dtype=np.int16)
        # Follow a parallel line in the white space, not the true top edge.
        with self.assertRaisesRegex(ValueError,'usable visible edge'):
            mapper.trace(data,('fake_upper_inset','solder','x',(478,1220),(82,80),1))

    def test_retained_sections(self):
        sections=self.actual['sections']
        self.assertEqual(len(sections),20)
        self.assertEqual(sum(s['retainedScanlines'] for s in sections.values()),1376)
        self.assertEqual(sum(s['attemptedScanlines'] for s in sections.values()),1585)
        for section in sections.values():
            self.assertLessEqual(section['maxAcceptedThresholdSpanPx'],5)
            for line in section['chainsSolderFramePx']:
                self.assertGreaterEqual(len(line),2)
                self.assertNotEqual(line[0],line[-1])
        self.assertGreater(len(sections['front_connector_inset_upper']['chainsSolderFramePx']),1)

    def test_comparisons_and_apertures(self):
        self.assertEqual([p['sampleCount'] for p in self.actual['independentEdgeOverlapChecks']],[17,17])
        for observed,expected in zip(self.actual['independentEdgeOverlapChecks'],(11.387,1.836),strict=True):
            self.assertAlmostEqual(observed['maxSolderFrameErrorPx'],expected,places=3)
        holes=self.actual['visibleApertures']
        self.assertEqual(len(holes),9)
        self.assertEqual(sum('flange' in h['scope'] for h in holes.values()),2)
        for h in holes.values():
            for face in ('component','solder'):
                self.assertLess(h[face]['thresholdCentreDriftPx'],2)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for n in ('front','rear','registration','evidence'):
        p.add_argument(n,type=Path)
    v=p.parse_args()
    ARGS=(v.front,v.rear,v.registration,v.evidence)
    unittest.main(argv=[__file__])
