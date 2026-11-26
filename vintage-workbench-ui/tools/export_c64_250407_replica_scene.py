"""Create the C64 Rev B educational scene from the digest-pinned replica.

Use KiCad 9's Python for pcbnew, NumPy and Pillow:
  python export_c64_250407_replica_scene.py pinned.kicad_pcb contours.json \
      wg-power.json wg-filter.json output-src output-report.json
The photograph is not copied and variant evidence overrides selected bodies.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
import pcbnew as pcb

SOURCE_SHA="77a929c5f9506e355429bd419ba7c7db1057dd6a577b0631bda4fe4b49c10ed7"
SOURCE_URL="https://github.com/bwack/C64-250407-Replica-KiCad/tree/9bf17bb868248b12fb12210d66be3a37ec4ab832"
LICENSE="CERN-OHL-1.2"
SOURCE_IMG=(4460,2332)
IMAGE_SIZE=(2300,1203)
# Existing runtime plate's outline in the exhibit photograph, NOT a CAD edge.
OUTLINE=[(.037,.046),(.945,.046),(.965,.083),(.965,.847),(.9,.868),(.035,.862)]
FIT=[((24.5872,71.75),(228,296)),((24.5872,223.75),(226,1931)),
     ((398.6,223.75),(4225,1918)),((196.6,71.75),(2093,302))]
# Keep the learned interaction geometry at these installed/photo-confirmed
# regions. Two shield meshes and two contact rows cover the listed placements.
EXISTING = {
    "U7":"cpu","U19":"vic","U18":"sid","U1":"cia","U2":"cia",
    **{f"U{i}":"ram" for i in (9,10,11,12,21,22,23,24)},
    **{f"U{i}":"rom" for i in (3,4,5)},"M1":"shield","CN6":"shield",
    "CN2":"observed-contacts","CN3":"observed-contacts",
}
# Replica pad geometry does not establish part body profile. Categories below
# are read from the footprint library name; size comes from pad span in CAD.
FAMILIES={
    "CAPACITOR_RADIAL":"disc","CAP_AXIAL":"axial","CAP_ELYT_RADIAL":"can",
    "CAP_P":"disc","CAP_POLY":"red-film","BRIDGE_RECTIFIER":"block","CHOKE":"ceramic",
    "CRYSTAL":"crystal","EDGE_CON":"edge","EXPANSION_PORT":"connector",
    "FERRITE_BEAD":"ferrite","FUSE":"fuse","INDUCTOR":"axial",
    "JOYPORT":"connector","JUMPER_WIRE":"link","KEYBOARD_CON":"header",
    "LARGE_ELECTROLYTIC_AXIAL":"large-cap","LED_CON":"header","MODULATOR_PORT":"shield",
    "POTMETER":"adjuster","POWER_CON":"connector","POWER_SWITCH":"switch",
    "Q_NPN":"transistor","RECTIFIER":"diode","RESISTOR":"resistor","RP_ARRAY":"sip",
    "SERIAL_CON":"connector","SolderJumper":"link","TO-220":"regulator",
    "VREG_TO":"regulator","ZENER":"diode","AV_CON":"connector",
}
HEIGHT={"dip":3.3,"disc":5,"axial":3,"ferrite":2.6,"resistor":2.4,"can":7.2,
        "red-film":5,"block":4.8,"ceramic":10,"crystal":3.6,"connector":11.3,
        "fuse":6.3,"large-cap":13,"header":7,"shield":13,"link":.55,"adjuster":4,
        "switch":8.5,"transistor":4.9,"diode":3,"sip":3.8,"regulator":5}
MATERIALS={f:f for f in HEIGHT}
MATERIALS.update({"ceramic":"cream","red-film":"red","disc":"orange","ferrite":"dark",
                  "diode":"dark","transistor":"dark","block":"dark","dip":"dark","can":"dark",
                  "resistor":"sand","sip":"dark","connector":"dark","switch":"dark",
                  "header":"cream","adjuster":"cream","large-cap":"silver","fuse":"glass",
                  "crystal":"silver","regulator":"dark","link":"silver","axial":"sand"})


def transform(pairs):
    rows=[];target=[]
    for (x,y),(u,v) in pairs:
        rows.extend([[x,y,1,0,0,0,-x*u,-y*u],[0,0,0,x,y,1,-x*v,-y*v]])
        target.extend([u,v])
    return np.r_[np.linalg.solve(rows,target),1].reshape((3,3))


def project(m,xy):
    arr=np.asarray(xy).reshape((-1,2))
    q=np.c_[arr,np.ones(len(arr))]@m.T
    return q[:,:2]/q[:,2:]


def extract_packages(board, matrix, optical, filter_optical):
    data=[]
    omissions=[]
    route_frames=optical["parts"]
    opt={p["ref"]:p for p in route_frames}
    # F1's reference dimensions come from both visible clip outlines and the
    # exposed glass axis, not a guess about hidden cartridge-fuse length.
    glass=filter_optical["visibleAxials"]["F1 visible glass section"]
    fuse_clip_points=sum([value["boundaryPx"] for key,value in filter_optical["polygons"].items()
                         if key.startswith("F1 ")],[])
    for f in sorted(board.GetFootprints(),key=lambda f:(str(f.GetReference()),f.GetPosition().x,f.GetPosition().y)):
        ref,val,n=str(f.GetReference()),str(f.GetValue()),str(f.GetFPID().GetLibItemName())
        if n.startswith("MountingHole_"):
            omissions.append([ref,n])
            continue
        if n.startswith("DIP"):
            family="dip"
            pins=int(n[3:])
        else:
            match=next((s for s in FAMILIES if n.startswith(s)),None)
            if match is None:
                raise ValueError(f"Unknown package library family: {ref} {n}")
            family=FAMILIES[match]
            pins=0
        corners=f.GetBoundingBox(False,False)
        a,b,w,h=corners.GetX()/1e6,corners.GetY()/1e6,corners.GetWidth()/1e6,corners.GetHeight()/1e6
        center=np.array([a+w/2,b+h/2])
        sx,sy=w,h
        major_axis=np.array([1.,0.]) if w>=h else np.array([0.,1.])
        along=major_axis if family in {"red-film","disc","axial","resistor","ferrite","diode","sip","large-cap","fuse","dip"} else np.array([1.,0.])
        across=np.array([-along[1],along[0]])
        ln,wd=(sx,sy) if along[0] else (sy,sx)
        tint=MATERIALS.get(family,"dark")
        origin="replica"
        if family in {"resistor","ferrite","diode","axial"}:
            ln*=.67
            wd*=.81
        if family=="disc":
            ln*=.82;wd=max(wd*.70,1.8)
        if family=="can":
            ln=wd=max(4,min(9.4,(w+h)*.44))
        if family=="transistor":
            ln=max(ln,5);wd=max(wd,3.7)
        if family=="crystal":
            ln*=.86;wd=max(wd,3.55)
        if ref in opt:
            part=opt[ref]
            a0,a1=np.array(part["bodyAxisMm"])
            center=(a0+a1)/2
            along=(a1-a0)/np.linalg.norm(a1-a0)
            across=np.array([-along[1],along[0]])
            ln,wd=part["jacketLengthMm"],part["projectedDiameterMm"]
            val=f'{part["capacitanceUf"]}uF/{part["voltageV"]}V'
            tint="dark" if ref=="C19" else "silver"
            origin="WG-optical-XY"
        if ref in ("C20","C21"):
            part=filter_optical["visibleAxials"][f"{ref} red body"]
            a0,a1=np.array(part["axisMm"])
            center=(a0+a1)/2
            along=(a1-a0)/np.linalg.norm(a1-a0)
            across=np.array([-along[1],along[0]])
            ln,wd=part["visibleAxisMm"],part["projectedWidthMm"]
            origin="WG-optical-XY"
        bounds=None
        if ref in ("L4","CR4","F1"):
            names=("F1 ",) if ref=="F1" else (ref+" ",)
            pts=sum([value["boundaryPx"] for key,value in filter_optical["polygons"].items()
                     if key.startswith(names)],[])
            v=np.array(pts)
            bounds=np.r_[v.min(axis=0),v.max(axis=0)]
            origin="WG-optical-XY"
        # Paint observed bodies on the same calibrated donor image frame as the
        # plate. Package transforms are intentionally approximate projections.
        if bounds is not None:
            a,b,c,d=bounds
            xy=((a+c)/2,(b+d)/2)
            p=np.array([xy,(c,xy[1]),(xy[0],d)])
        else:
            centerline=[center,center+along*ln/2,center+across*wd/2]
            p=project(matrix,centerline)
        norm=p/np.array(SOURCE_IMG)
        e1,e2=norm[1:]-norm[0]
        data.append([ref,val,family,tint,origin, norm[0].round(6).tolist(),
                     e1.round(6).tolist(),e2.round(6).tolist(),HEIGHT.get(family,0),
                     pins,EXISTING.get(ref,"")])
    if len(data)!=215 or len(omissions)!=12 or len({p[0] for p in data})!=215:
        raise ValueError("Unexpected named/mechanical placement totals")
    return data,omissions


def create_layer(polygons,matrix):
    image=Image.new("L",IMAGE_SIZE,0)
    d=ImageDraw.Draw(image)
    scale=np.array(IMAGE_SIZE)/np.array(SOURCE_IMG)
    def map_ring(r):
        q=project(matrix,np.asarray(r)/1e6)*scale
        return [tuple(p) for p in q.tolist()]
    for p in polygons:
        d.polygon(map_ring(p[0]),fill=255)
        for r in p[1:]:
            d.polygon(map_ring(r),fill=0)
    return image


def build_surfaces(contours,m,out):
    panels={}
    support=Image.new("L",IMAGE_SIZE,0)
    d=ImageDraw.Draw(support)
    d.polygon([(u*IMAGE_SIZE[0],v*IMAGE_SIZE[1]) for u,v in OUTLINE],fill=255)
    support=np.asarray(support)>0
    for face in ("front","back"):
        copper=np.asarray(create_layer(contours["surfaces"][face+"Copper"],m))>0
        mask=np.asarray(create_layer(contours["surfaces"][face+"Mask"],m))>0
        # Dark mask/copper, and bright exposed metallurgy. Two small verified
        # front-face contact areas are still drawn by their original meshes.
        raster=np.zeros((IMAGE_SIZE[1],IMAGE_SIZE[0],4),dtype=np.uint8)
        raster[copper&mask&support]=(63,123,88,255)
        raster[copper&~mask&support]=(183,153,86,255)
        if face=="front":
            for u0,v0,u1,v1 in [(.081,.045,.204,.082),(.291,.046,.351,.092)]:
                raster[int(v0*IMAGE_SIZE[1]):int(v1*IMAGE_SIZE[1])+1,
                       int(u0*IMAGE_SIZE[0]):int(u1*IMAGE_SIZE[0])+1]=0
        path=out/f"c64-250407-replica-{face}.png"
        Image.fromarray(raster).save(path,optimize=True)
        panels[face]={"copperPolygons":len(contours["surfaces"][face+"Copper"]),
                      "opaqueTexels":int(np.count_nonzero(raster[:,:,3]))}
    return panels


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ["board","contours","power_optics","filter_optics","src","report"]:
        p.add_argument(name,type=Path)
    a=p.parse_args()
    if hashlib.sha256(a.board.read_bytes()).hexdigest()!=SOURCE_SHA:
        raise ValueError("Requires pinned 250407 Rev B replica CAD")
    contours=json.loads(a.contours.read_text())
    board=pcb.LoadBoard(str(a.board))
    if contours.get("sourceSha256")!=SOURCE_SHA or board.GetCopperLayerCount()!=2:
        raise ValueError("Requires pinned contour export including both copper layers")
    optical=json.loads(a.power_optics.read_text()); filter_optical=json.loads(a.filter_optics.read_text())
    if not all(d.get("specimen","").startswith("WG A 47284") for d in (optical,filter_optical)):
        raise ValueError("Cannot apply another donor's fitted overrides")
    h=transform(FIT)
    parts,mounts=extract_packages(board,h,optical,filter_optical)
    dst=a.src/"teardown-pcb"
    dst.mkdir(parents=True,exist_ok=True)
    faces=build_surfaces(contours,h,dst)
    assets=[]
    for name in ("front","back"):
        f=dst/f"c64-250407-replica-{name}.png"
        assets.append({"file":f.name,"sha256":hashlib.sha256(f.read_bytes()).hexdigest(),"bytes":f.stat().st_size})
    (a.src/"room-c64-replica-data.mjs").write_text(
        f"// Modified {SOURCE_URL}; {LICENSE}. See teardown-pcb/C64-REPLICA-NOTICE.md.\n"
        "// Generated WG-calibrated approximation; not original factory artwork.\n"
        "export const c64ReplicaPlacements="+json.dumps(parts,separators=(",",":"),ensure_ascii=False)+";\n")
    counts=contours["counts"]
    report={"source":{"url":SOURCE_URL,"sha256":SOURCE_SHA,"licence":LICENSE},
            "counts":counts,"renderedOrRepresented":len(parts),"mechanicalFootprintsNotPacked":len(mounts),
            "visibleReplicaComponents":sum(not p[-1] for p in parts),
            "retainedOriginalOrExistingPlacements":[p[0] for p in parts if p[-1]],
            "opticalXYOverrides":[p[0] for p in parts if p[4]!="replica"],
            "bothFaceRasterSize":IMAGE_SIZE,"faceRasterReport":faces,"assets":assets,
            "scope":"Rev B replica-derived two-face artwork projected onto WG original/exhibit datum. Component heights, body profiles and unphotographed variants are generic display models. Original-contact and short cassette-copper observations have priority in their regions."}
    a.report.write_text(json.dumps(report,indent=2)+"\n")


if __name__=="__main__":
    main()
