#!/usr/bin/env python3
"""
Convert a GDS file into a lightweight JSON format with polygons grouped by layer.
Output example structure:
{
  "layers": [
    {"layer": 1, "polygons": [ [[x,y], [x,y], ...], ... ]},
    ...
  ]
}

This keeps geometry simple for quick WebGL extrusion.
"""
import sys
import os
import json
import gdspy

if len(sys.argv) < 3:
    print("Usage: gds_to_json.py input.gds output.json [scale]")
    sys.exit(2)

in_gds = sys.argv[1]
out_json = sys.argv[2]
scale = float(sys.argv[3]) if len(sys.argv) >= 4 else 1.0

lib = gdspy.GdsLibrary(infile=in_gds)
# Merge all cells
polygons_by_layer = {}
for cell_name in lib.cell_dict:
    cell = lib.cell_dict[cell_name]
    for polygon, layer in cell.get_polygons(by_spec=True):
        # gdspy returns (poly, (layer, datatype))
        shp, spec = polygon, layer
        lay = spec[0]
        if lay not in polygons_by_layer:
            polygons_by_layer[lay] = []
        # Scale and convert to simple list
        coords = [[float(round(p[0]*scale, 6)), float(round(p[1]*scale, 6))] for p in shp.tolist()]
        polygons_by_layer[lay].append(coords)

out = {"layers": []}
for lay, polys in sorted(polygons_by_layer.items()):
    out["layers"].append({"layer": lay, "polygons": polys})

with open(out_json, 'w') as f:
    json.dump(out, f)

print(f"Wrote layout JSON to {out_json}")
