# Quick Start Guide - ASML GDS Generation

## Prerequisites

Make sure you have:
- **Node.js 16+** installed
- **Python 3.8+** installed
- **npm** or **yarn** package manager

## Step 1: Install Python Dependencies

Open PowerShell/Terminal in the project root and run:

```bash
pip install -r openlane-poc/requirements.txt
```

This installs:
- `gdspy` - GDS II file generation
- `numpy` - Numerical computations
- `shapely` - Geometry operations

## Step 2: Install Node Dependencies

### For Backend API Server:
```bash
cd server-api
npm install
```

### For Frontend Client:
```bash
cd client
npm install
```

## Step 3: Start the Backend Server

In a **new terminal**, run:

```bash
cd server-api
npm run dev
```

You should see:
```
RTL synthesis server running on http://localhost:3000
ASML GDS generation endpoint: POST http://localhost:3000/api/generate-gds
```

**Keep this terminal open!**

## Step 4: Start the Frontend Client

In a **new terminal**, run:

```bash
cd client
npm run dev
```

This will start Vite dev server (usually on `http://localhost:5173`)

## Step 5: Use ASML Export Feature

1. **Open the app** - Go to http://localhost:5173
2. **Click "Processor IDE"** - Opens schematic editor
3. **Design your circuit** - Drag logic gates onto canvas and connect them
4. **Click "📦 ASML Export"** button in toolbar
5. **Select Technology Node** (5nm, 7nm, 14nm, 28nm, or 65nm)
6. **Click "📊 Generate ASML Files"**
7. **Download the files:**
   - `design.gds` - GDS II layout file for ASML tools
   - `mebes_mask.json` - E-beam lithography mask data
   - `mask_data.json` - Optical/EUV mask definitions
   - `dose_matrix.json` - ASML tool dose optimization data

## Troubleshooting

### "Error: GDS generation failed"

**Problem:** Python script not running or missing dependencies

**Solution:**
```bash
# Verify Python is installed
python --version

# Reinstall dependencies
pip install --upgrade gdspy numpy shapely

# Check if script exists
dir openlane-poc\gds_generator.py
```

### "Error: ECONNREFUSED localhost:3000"

**Problem:** Backend server is not running

**Solution:**
1. Open a new terminal
2. Navigate to `server-api` folder
3. Run `npm run dev`
4. Keep this terminal open while using the app

### "Module not found: gdspy"

**Problem:** Python dependencies not installed

**Solution:**
```bash
pip install gdspy==1.5.4 numpy shapely
```

### Files not downloading

**Problem:** Download links might be expired (>1 hour)

**Solution:** Regenerate the files again

## Development Notes

- **Frontend**: React + TypeScript + Vite + ReactFlow
- **Backend**: Node.js + Express + TypeScript
- **Python GDS Generator**: gdspy-based manufacturing file generation
- **Supported Tech Nodes**: 5nm (EUV), 7nm (EUV), 14nm (193i), 28nm (193i), 65nm (Optical)
- **Output Files**: GDS II, MEBES, Mask Data, Dose Matrix (all ASML-compatible)

## File Structure

```
rtl-schematic-viewer/
├── client/                    # React frontend
│   ├── src/
│   │   ├── App.tsx           # Main app shell
│   │   ├── SchematicEditor.tsx # Logic gate design
│   │   ├── GDSExporter.tsx    # ASML export UI
│   │   └── ...
│   └── package.json
├── server-api/               # Node.js backend
│   ├── src/
│   │   └── index.ts          # API endpoints
│   └── package.json
├── openlane-poc/
│   ├── gds_generator.py      # GDS generation script
│   └── requirements.txt
└── QUICK_START.md            # This file
```

## API Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/generate-gds` | Generate manufacturing files from Verilog |
| GET | `/api/gds-formats` | List supported export formats |
| GET | `/api/download/:filename` | Download generated file (with token) |
| POST | `/api/synth` | Synthesis (legacy, uses mock data) |

## Next Steps

After generating GDS files:

1. **Download the files** - Save them to your local machine
2. **Prepare for manufacturing** - Use ASML tools to process the GDS/MEBES files
3. **Design for manufacturing** - Follow ASML DRC/LVS rules for your tech node
4. **Optimize dose** - Use dose_matrix.json with ASML lithography tools

## Support Files

- [ASML Implementation Guide](ASML_IMPLEMENTATION.md)
- [Manufacturing Workflow](MANUFACTURING_WORKFLOW.md)
- [Full Documentation](README_FULL.md)
