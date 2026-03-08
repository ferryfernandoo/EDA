OpenLane POC
=============

Purpose
-------
This folder contains a minimal proof-of-concept scaffold to run an RTL -> P&R flow using open-source tooling (OpenLane / OpenROAD / Yosys). The scripts are intentionally minimal and require Docker.

Notes
-----
- This is a POC scaffolding that attempts to orchestrate the OpenLane container to run a simple design and produce DEF/GDS/SPICE outputs.
- The OpenLane images and PDKs are large (several GB). Downloads will take time.
- The script tries to run Docker Compose and will place final outputs under `openlane-poc/results/<design-name>`.
- For real flows you should review the OpenLane and SkyWater PDK license terms.

Quick start (Linux/Mac/WSL)
---------------------------
1. Install Docker and Docker Compose.
2. From this folder run:

   ./run_poc.sh examples/full_adder.v full_adder

3. If successful, outputs will appear in `openlane-poc/results/full_adder` (DEF/GDS/LEF/SPICE, depending on flow).

If Docker isn't available the script will print instructions and a suggested manual flow.

Fast mock layout (no Docker required)
-----------------------------------
To quickly generate a small mock cell and convert it into a lightweight layout JSON used by the viewer:

1. Install Python deps (recommended in virtualenv):

   pip install -r requirements.txt

2. Generate mock GDS:

   python generate_mock_cell_gds.py my_design

   This writes `openlane-poc/results/my_design.gds`.

3. Convert to JSON layout:

   python gds_to_json.py openlane-poc/results/my_design.gds openlane-poc/results/my_design/layout.json

4. The server endpoint `/api/layout` will also call the generator and converter as a fallback and return `layout` in the response for quick testing.


Disclaimer
----------
This POC is for developmental use only and not a production-ready flow. It is expected you'll modify container commands and config to match your environment and desired PDK.
