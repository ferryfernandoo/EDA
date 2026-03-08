#!/usr/bin/env python3
"""
Generate a small mock 'standard cell' GDS file for fast visual PoC.
Creates polygons on a few layers representing diffusion, poly, metal1, via.
"""
import os
import sys
import gdspy

OUT_DIR = os.path.join(os.path.dirname(__file__), 'results')
if not os.path.exists(OUT_DIR):
    os.makedirs(OUT_DIR, exist_ok=True)

if len(sys.argv) >= 2:
    design_name = sys.argv[1]
else:
    design_name = 'mock_cell'

gds_lib = gdspy.GdsLibrary()
cell = gdspy.Cell(design_name)

# Layer mapping (layer, datatype)
L_DIFF = (1, 0)
L_POLY = (2, 0)
L_MET1 = (3, 0)
L_VIA = (4, 0)

# Draw diffusion region (large rectangle)
cell.add(gdspy.Rectangle((0, 0), (10, 6), layer=L_DIFF[0], datatype=L_DIFF[1]))

# Draw poly gate fingers (vertical narrow polys)
for i, x in enumerate([2.2, 4.8, 7.4]):
    cell.add(gdspy.Rectangle((x, 0.5), (x+0.4, 5.5), layer=L_POLY[0], datatype=L_POLY[1]))

# Draw source/drain diffusion implants (on sides)
cell.add(gdspy.Rectangle((0.1, 0.6), (1.2, 2.8), layer=L_DIFF[0], datatype=L_DIFF[1]))
cell.add(gdspy.Rectangle((8.8, 3.2), (9.9, 5.4), layer=L_DIFF[0], datatype=L_DIFF[1]))

# Contacts (vias) as small squares
cell.add(gdspy.Rectangle((3.0, 1.2), (3.4, 1.6), layer=L_VIA[0], datatype=L_VIA[1]))
cell.add(gdspy.Rectangle((6.0, 4.2), (6.4, 4.6), layer=L_VIA[0], datatype=L_VIA[1]))

# Metal1 routes
cell.add(gdspy.Rectangle((0, 5.8), (10, 6.4), layer=L_MET1[0], datatype=L_MET1[1]))
cell.add(gdspy.Rectangle((0, -0.6), (10, 0.0), layer=L_MET1[0], datatype=L_MET1[1]))

gds_lib.add(cell)

out_gds = os.path.join(OUT_DIR, f"{design_name}.gds")
print(f"Writing mock GDS to: {out_gds}")
gds_lib.write_gds(out_gds)
print("Done")
