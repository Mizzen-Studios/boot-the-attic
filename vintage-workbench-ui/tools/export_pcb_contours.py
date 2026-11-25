"""Export a two-layer KiCad board as offline 3D mesh input, not an OEM certification.

Run with KiCad's system Python (pcbnew 9). Polygon coordinates are integer
nanometres in the native CAD plane; circular features are tessellated by KiCad.
This exports bare laminate and copper/mask surfaces, not component packages.
"""

import argparse
import hashlib
import json
from pathlib import Path

import pcbnew as pcb  # type: ignore[import-not-found]

MAX_SOURCE_BYTES = 16_000_000
Ring = list[tuple[int, int]]
Surface = list[list[Ring]]


def polygons(poly: pcb.SHAPE_POLY_SET) -> Surface:
    def ring(chain: pcb.SHAPE_LINE_CHAIN) -> Ring:
        points = [(chain.CPoint(i).x, chain.CPoint(i).y) for i in range(chain.PointCount())]
        if points and points[0] == points[-1]:
            points.pop()
        if len(set(points)) < 3:
            raise ValueError("Degenerate polygon")
        return points

    return [[ring(poly.COutline(i)), *[ring(poly.CHole(i, j)) for j in range(poly.HoleCount(i))]]
            for i in range(poly.OutlineCount())]


def export(board: pcb.BOARD) -> dict[str, object]:
    if board.GetCopperLayerCount() != 2:
        raise ValueError("This exporter supports two copper layers only")
    settings = board.GetDesignSettings()
    error_nm = settings.m_MaxError
    thickness_nm = settings.GetBoardThickness()
    if not 0 < error_nm <= 50_000 or not 0 < thickness_nm <= 10_000_000:
        raise ValueError("Board settings exceed the supported geometry range")
    for zone in board.Zones():
        if not zone.GetIsRuleArea() and any(zone.IsOnLayer(layer) for layer in (pcb.F_Cu, pcb.B_Cu)):
            if not zone.IsFilled():
                raise ValueError("Copper zone is not filled")
    profile = pcb.SHAPE_POLY_SET()
    if not board.GetBoardPolygonOutlines(profile) or profile.OutlineCount() != 1:
        raise ValueError("Expected exactly one closed board outline")
    pads = drills = vias = tracks = 0
    holes = pcb.SHAPE_POLY_SET()
    for footprint in board.GetFootprints():
        for pad in footprint.Pads():
            pads += 1
            # KiCad HasDrilledHole() excludes noncircular routed slots.
            if pad.HasHole():
                if not pad.TransformHoleToPolygon(holes, 0, error_nm, pcb.ERROR_INSIDE):
                    raise ValueError("Could not convert a footprint drill")
                drills += 1
    for track in board.GetTracks():
        if isinstance(track, pcb.PCB_VIA):
            if track.TopLayer() != pcb.F_Cu or track.BottomLayer() != pcb.B_Cu or track.GetDrillValue() <= 0:
                raise ValueError("Only through vias with a resolved drill are supported")
            track.GetEffectiveHoleShape().TransformToPolygon(holes, error_nm, pcb.ERROR_INSIDE)
            vias += 1
        else:
            tracks += 1
    if holes.OutlineCount() != drills + vias:
        raise ValueError("Drill inventory does not match extracted shapes")
    body = pcb.SHAPE_POLY_SET(profile)
    body.BooleanSubtract(holes)
    surfaces = {"body": polygons(body)}
    for face, copper_layer, mask_layer in (
        ("front", pcb.F_Cu, pcb.F_Mask), ("back", pcb.B_Cu, pcb.B_Mask)
    ):
        copper = pcb.SHAPE_POLY_SET()
        board.ConvertBrdLayerToPolygonalContours(copper_layer, copper)
        copper.Simplify()
        copper.BooleanIntersection(body)
        openings = pcb.SHAPE_POLY_SET()
        board.ConvertBrdLayerToPolygonalContours(mask_layer, openings)
        openings.Simplify()
        mask = pcb.SHAPE_POLY_SET(body)
        mask.BooleanSubtract(openings)
        surfaces[f"{face}Copper"] = polygons(copper)
        surfaces[f"{face}Mask"] = polygons(mask)
    return {
        "schema": "pcb-contours-v1",
        "coordinateUnit": "nm",
        "curveToleranceNm": error_nm,
        "thicknessNm": thickness_nm,
        "counts": {
            "tracks": tracks, "pads": pads, "padDrills": drills, "viaDrills": vias,
            "profileCutouts": profile.HoleCount(0), "bodyOpenings": sum(len(x)-1 for x in surfaces["body"]),
        },
        "surfaces": surfaces,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--sha256", required=True, help="Expected digest of the reviewed KiCad input")
    args = parser.parse_args()
    try:
        if args.source.stat().st_size > MAX_SOURCE_BYTES:
            raise ValueError("Source exceeds the input limit")
        digest = hashlib.sha256(args.source.read_bytes()).hexdigest()
        if digest != args.sha256:
            raise ValueError("Source SHA-256 does not match")
        data = export(pcb.LoadBoard(str(args.source)))
        data["sourceSha256"] = digest
        data["kicadVersion"] = pcb.Version()
        with args.destination.open("x", encoding="utf-8") as output:
            json.dump(data, output, separators=(",", ":"))
            output.write("\n")
    except (OSError, ValueError, RuntimeError) as exc:
        parser.exit(1, f"Contour export failed: {exc}\n")


if __name__ == "__main__":
    main()
