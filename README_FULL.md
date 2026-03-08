# RTL Schematic Viewer - Complete Application

A modern, web-based **EDA (Electronic Design Automation) tool** for visualizing and designing RTL (Register Transfer Level) logic circuits. Built with React, Three.js, and a C++ backend synthesis engine.

## Features

✅ **Modern drag-and-drop schematic editor** (React Flow)
- Drag logic gates from palette to canvas (AND, OR, NAND, NOR, XOR, FF, BUF)
- Automatic net/wire routing with multiple routing algorithms
- Interactive pan, zoom, and node manipulation

✅ **Verilog code generation**
- Export schematic to Verilog HDL
- Auto-copy to clipboard for easy sharing

✅ **Advanced routing options**
- Straight line routing
- Orthogonal (step) routing
- Curved (Bezier) routing

✅ **Synthesis to 3D visualization**
- Send schematic to backend for Yosys synthesis
- Parse JSON netlist output
- Real-time 3D visualization with Three.js
- Interactive 3D viewer with pan, zoom, rotate

✅ **Professional UI**
- Dark themed sidebar with gate palette
- Live statistics (node/net counters)
- Properties panel with synthesis results
- Responsive and modern design

## Architecture

```
┌──────────────────────────────┐
│  React Frontend (Port 5173)  │  <- Schematic editor + 3D viewer
│  - Drag-drop gates           │
│  - Verilog export            │
│  - API calls to backend       │
└──────────────┬───────────────┘
               │
               ↓ POST /api/synth
┌──────────────────────────────┐
│  Node.js API Server (3000)   │  <- REST API wrapper
│  - Parses Verilog            │
│  - Calls Yosys via CLI       │
│  - Returns JSON netlist      │
└──────────────┬───────────────┘
               │
               ↓ exec() or Docker
┌──────────────────────────────┐
│  Yosys / C++ Synth Engine    │  <- Synthesis backend
│  - read_verilog              │
│  - synth -top <module>       │
│  - write_json                │
└──────────────────────────────┘
```

## Directory Structure

```
rtl-schematic-viewer/
├── client/                    # React + TypeScript frontend
│   ├── src/
│   │   ├── App.tsx
│   │   ├── SchematicEditor.tsx  # Main editor
│   │   ├── ThreeViewer.tsx      # 3D visualization
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.mjs
├── server/                    # C++ CMake project (optional synth-engine CLI)
│   ├── src/
│   │   ├── main.cpp
│   │   └── Parser.cpp
│   ├── include/Graph.h
│   └── CMakeLists.txt
├── server-api/               # Node.js REST API wrapper
│   ├── src/index.ts
│   ├── package.json
│   └── tsconfig.json
├── examples/                 # Example Verilog designs
│   └── full_adder.v
├── README.md
└── .gitignore
```

## Getting Started

### Prerequisites
- Node.js 16+ / npm
- TypeScript
- Yosys (for synthesis; optional if using mock mode)
- Windows/Linux/macOS

### 1. Install & Run Frontend (React)
```bash
cd client
npm install
npm run dev
```
Opens at `http://localhost:5173/`

### 2. Install & Run API Server (Node.js)
```bash
cd server-api
npm install
npm run dev
```
Listens on `http://localhost:3000/`

### 3. (Optional) Install Yosys
To enable real synthesis instead of mock responses:
```bash
# On Windows: download from https://github.com/YosysHQ/oss-cad-suite-build
# Or use Docker: yosys/yosys
```

## Usage

1. **Drag gates** from left sidebar to the canvas
2. **Connect pins** by dragging from output to input (creates nets)
3. **Switch routing** style (straight/orthogonal/curved) in left sidebar
4. **Export Verilog** → Click "Export Verilog" button (copies to clipboard)
5. **Synthesize & Visualize** → Click "Synthesize & 3D" button
   - Backend synthesizes Verilog using Yosys
   - Returns JSON netlist
   - Displays 3D schematic in right panel

## 3D Viewer Controls

- **Mouse Drag**: Rotate view
- **Mouse Wheel**: Zoom in/out
- **Right-click Drag**: Pan
- **Double-click**: Reset view

## API Endpoints

### POST `/api/synth`
**Request:**
```json
{
  "verilog": "module top(...); ... endmodule"
}
```

**Response:**
```json
{
  "success": true,
  "nodes": [
    { "id": "U1", "type": "AND", "x": 0, "y": 0, "z": 0 },
    { "id": "U2", "type": "OR", "x": 2, "y": 0, "z": 0 }
  ],
  "nets": [
    { "id": "net0", "points": [[0,0,0], [1,0,0], [2,0,0]] }
  ],
  "raw": { /* Yosys JSON */ }
}
```

## Verilog Export Example

**Schematic:**
- Gates: AND (U1), OR (U2)
- Nets: U1.Y → U2.A

**Generated Verilog:**
```verilog
module top(
  input clk,
  input rst,
  input wire_U1_0,
  input wire_U2_0,
  output wire_U2_1
);
  wire wire_U1_0, wire_U2_0, wire_U2_1;
  
  // Gate instances
  and and_0 (.A(in), .B(in), .Y(out));
  or or_1 (.A(in), .B(in), .Y(out));
endmodule
```

## Next Steps / Future Enhancements

- [ ] Add port/pin editor UI
- [ ] Implement full Verilog port mapping (A/B/Y pins)
- [ ] Support for hierarchical modules (instances)
- [ ] Timing analysis visualization
- [ ] Design rule check (DRC) integration
- [ ] Layout/placement visualization (physical design)
- [ ] Waveform viewer (simulation integration)
- [ ] Multi-file project support
- [ ] Docker integration for Yosys

## Troubleshooting

**"Cannot POST /api/synth"**
- Ensure API server is running on port 3000: `cd server-api && npm run dev`

**"Yosys not found"**
- Install Yosys or use Docker: `docker pull yosys/yosys`
- Backend will fall back to mock response if Yosys unavailable

**"Synthesis returns 0 nodes"**
- Check Verilog syntax in editor
- Ensure `module top(...)` is present
- Check API server logs for errors

## License

MIT

## Contacts & Support

For issues, feature requests, or contributions, please create an issue or pull request.

---

**Happy designing!** 🚀

Built with ❤️ using React, Three.js, and Yosys.
