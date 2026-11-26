"""Verify the JACK03 registration and rendered GLB without Blender.

Run from a working directory containing the pinned inputs and generated GLB:
python verify_jack03_leads.py
"""
from pathlib import Path
import json
import struct
import unittest

from register_dmg_jack_03_parts import construct


class LeadStudy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.inputs = (
            Path("front.jpg").read_bytes(),
            json.loads(Path("jack03-contours.json").read_text()),
            Path("strip.svg").read_bytes(),
            Path("DMG-JACK.kicad_sch").read_bytes(),
            Path("jack.xml").read_bytes(),
        )
        cls.evidence = construct(*cls.inputs)

    def test_source_guards(self):
        for index in (0, 2, 3):
            args = list(self.inputs)
            args[index] += b" "
            with self.assertRaisesRegex(ValueError, "pinned"):
                construct(*args)

    def test_changed_electrical_association_is_rejected(self):
        args = list(self.inputs)
        args[4] = args[4].replace(b'ref="C1" pin="1"', b'ref="C9" pin="1"')
        with self.assertRaisesRegex(ValueError, "copper mismatch"):
            construct(*args)

    def test_optical_and_harness_alignment(self):
        parts = self.evidence['parts']
        self.assertLessEqual(max(self.evidence['heldOutErrorPx'].values()), 12)
        self.assertEqual([lead['pin'] for lead in parts['C1']['leads']], [2, 1])
        self.assertEqual([lead['pin'] for lead in parts['C2']['leads']], [1, 2])
        self.assertEqual([lead['group'] for lead in self.evidence['harness']['terminals']],
                         ['SW', 'GND', 'R_IN', 'L_IN'])
        self.assertEqual(len({tuple(l['centerlineNm'][0]) for p in parts.values()
                              for l in p['leads']}), 10)
        self.assertEqual(json.loads(json.dumps(self.evidence)), json.loads(Path("dmg-jack-03-fitted-study-v2.json").read_text()))

    def test_exported_glb_keeps_pins_polarity_and_copper(self):
        raw = Path("jack03-visible-leads.glb").read_bytes()
        magic, version, size = struct.unpack_from('<4s2I', raw)
        self.assertEqual((magic, version, size), (b'glTF', 2, len(raw)))
        data = json.loads(raw[20:20+int.from_bytes(raw[12:16], 'little')])
        by_name = {n['name']: n for n in data['nodes']}
        self.assertIn('backCopper', by_name)
        self.assertIn('CC BY 4.0', by_name['body']['extras']['originalCopperCredit'])
        pin_nodes = [(n['extras'], n) for n in data['nodes'] if 'pin' in n.get('extras', {})]
        pinned = {(e['reference'],e['pin']): (e,n) for e,n in pin_nodes}
        self.assertEqual(len(pin_nodes), len(pinned))
        self.assertEqual(len(pinned), 14)
        for ref, part in self.evidence['parts'].items():
            for lead in part['leads']:
                extras, node = pinned[ref, lead['pin']]
                self.assertEqual(extras['sourceCopperGroup'], lead['group'])
                self.assertEqual(extras['polarity'], lead['polarity'] or "not polarized")
                self.assertIn('mesh', node)
                self.assertGreater(len(data['meshes'][node['mesh']]['primitives']), 0)


if __name__ == '__main__':
    unittest.main()
