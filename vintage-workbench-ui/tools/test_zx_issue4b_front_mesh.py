"""Fixture GLB checks, run from the tool directory with the two contour JSONs."""
import json
import math
from pathlib import Path
import struct
import unittest

from build_zx_issue4b_front_mesh import emit, records, METRES_PER_PX

FIXTURES = ["zx-issue4b-ic6-copper.json","zx-issue4b-ic7-margin-copper.json"]


class FrontMeshTests(unittest.TestCase):
    def setUp(self):
        self.data = [Path(fixture).read_bytes() for fixture in FIXTURES]

    def test_exact_orientation_area_provenance_and_reproducibility(self):
        blob = emit(self.data)
        self.assertEqual(blob, emit(self.data))
        self.assertEqual(struct.unpack_from("<4sII",blob),(b"glTF",2,len(blob)))
        n, tag = struct.unpack_from("<II",blob,12)
        self.assertEqual(tag, 0x4E4F534A)
        model = json.loads(blob[20:20+n])
        self.assertEqual(len(model["nodes"]),4)
        self.assertEqual(model["extras"]["localPxPerMm"],11.3048)
        self.assertEqual(model["extras"]["photoCredit"],"Pera Putnik")
        base = 20+n+8

        def data(acc,fmt):
            a = model["accessors"][acc]
            view = model["bufferViews"][a["bufferView"]]
            return list(struct.iter_unpack(fmt,blob[
                base+view["byteOffset"]:base+view["byteOffset"]+view["byteLength"]]))
        measured = dict(records(self.data)[1])
        for node in model["nodes"]:
            self.assertFalse(node["extras"]["interactive"])
            mesh = model["meshes"][node["mesh"]]["primitives"][0]
            pos = data(mesh["attributes"]["POSITION"],"<fff")
            normals = data(mesh["attributes"]["NORMAL"],"<fff")
            ix = [p[0] for p in data(mesh["indices"],"<I")]
            self.assertTrue(all(y==0 for _,y,_ in pos))
            self.assertTrue(all(v==(0,1,0) for v in normals))
            area = 0.
            for i,j,k in zip(ix[0::3],ix[1::3],ix[2::3]):
                ax,_,az = pos[i]
                bx,_,bz = pos[j]
                cx,_,cz = pos[k]
                cross_y = (bz-az)*(cx-ax)-(bx-ax)*(cz-az)
                self.assertGreater(cross_y,0.)
                area += cross_y/2
            self.assertTrue(math.isclose(area,measured[node["name"]].area*METRES_PER_PX**2,
                                         rel_tol=.00015))

    def test_bad_donor_and_overlap_rejected(self):
        manifest = json.loads(self.data[0])
        manifest["donor"]["sha256"] = "0"*64
        with self.assertRaisesRegex(ValueError,"Wrong donor"):
            emit([json.dumps(manifest).encode()])
        manifest = json.loads(self.data[0])
        manifest["segments"][1]["ringPx"] = manifest["segments"][0]["ringPx"]
        with self.assertRaisesRegex(ValueError,"intersecting"):
            emit([json.dumps(manifest).encode()])


if __name__ == "__main__":
    unittest.main()
