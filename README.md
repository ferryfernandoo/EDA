# RTL Schematic Viewer (MVP)

Minimal scaffold for a web-based RTL Schematic Viewer with a high-performance C++ engine.

## High-level
- Frontend: React + TypeScript (Vite) with Monaco Editor and a graph viewer (Cytoscape/D3)
- Backend: C++ library + small CLI/service to parse Yosys JSON and produce a graph model

## What's included
- `client/`: React + TypeScript skeleton (no node_modules)
- `server/`: C++ (CMake) skeleton with a small JSON parser CLI (`synth-engine`)

## Build (quick)
### Server (Windows - PowerShell)
```powershell
mkdir build; cd build
cmake .. -S .. -B .
cmake --build . --config Release
```
Then run:
```powershell
.\synth-engine --json path\to\yosy.json
```

### Client (dev)
```bash
cd client
npm install
npm run dev
```

## Next steps
- Implement REST endpoint or gRPC in C++ (optional)
- Wire frontend to backend: editor -> run synth -> visualize
- Add tests and sample designs

---

If you want, I can now implement the C++ parser logic and add a small example Verilog + Yosys JSON sample or add a REST wrapper that runs Yosys in Docker and returns JSON to the frontend.