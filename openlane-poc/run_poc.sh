#!/usr/bin/env bash
set -euo pipefail

# run_poc.sh <verilog-file> <design-name>
# Copies verilog into designs/<design-name> and attempts to run the OpenLane container via docker compose.

VERILOG_FILE="$1"
DESIGN_NAME="$2"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DESIGNS_DIR="$ROOT_DIR/designs"
RESULTS_DIR="$ROOT_DIR/results"

mkdir -p "$DESIGNS_DIR/$DESIGN_NAME"
mkdir -p "$RESULTS_DIR/$DESIGN_NAME"

cp "$VERILOG_FILE" "$DESIGNS_DIR/$DESIGN_NAME/${DESIGN_NAME}.v"

echo "Copied $VERILOG_FILE -> $DESIGNS_DIR/$DESIGN_NAME/${DESIGN_NAME}.v"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker not found. Please install Docker and rerun this script."
  exit 1
fi

echo "Starting docker-compose to run OpenLane POC..."
cd "$ROOT_DIR"

# Try to start the service (non-blocking) so we can exec into it if needed
docker compose up -d --build

echo "Container started. Attempting to run simple orchestration inside the container."

# We attempt a basic run inside the container; depending on the OpenLane image, adjust commands.
CONTAINER_NAME=openlane_poc

# Give container a few seconds to initialize
sleep 5

# Try to run an example flow - this may need to be customized per OpenLane image version
docker exec -it $CONTAINER_NAME bash -lc "if [ -d /openlane ]; then echo 'OpenLane environment detected'; else echo 'OpenLane not found in container'; fi"

echo "NOTE: This script attempts orchestration but OpenLane invocation is environment-dependent."

# After user modifies commands to suit their OpenLane, results will be in the mounted results/ directory.
# Wait briefly for results (POC assumes manual or other automated runtime will populate results)
sleep 2

# Copy anything found under results/<design> to tmp folder for server to pick up
if [ -d "$RESULTS_DIR/$DESIGN_NAME" ]; then
  echo "Listing results for $DESIGN_NAME:";
  ls -la "$RESULTS_DIR/$DESIGN_NAME" || true
else
  echo "No results yet in $RESULTS_DIR/$DESIGN_NAME"
fi

echo "POC run finished (you likely need to edit this script to invoke OpenLane/OpenROAD with your desired config)."
