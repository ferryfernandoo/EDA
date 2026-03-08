# 🚀 Quick Start Guide - ASML Manufacturing Export

## ✅ Prerequisites

Make sure you have these installed:
- **Node.js 16+** (check: `node --version`)
- **npm 8+** (check: `npm --version`)  
- **Python 3.8+** (for GDS generation) (check: `python --version`)
- **gdspy, numpy, shapely** (check: `pip list | grep gdspy`)

## 📋 Setup (One-Time)

### 1. Install Python Dependencies
```bash
pip install gdspy numpy shapely
```

### 2. Install Node Dependencies
```bash
# Server
cd server-api
npm install

# Client  
cd ../client
npm install
```

## 🎯 Running the Application

### Terminal 1: Start Backend Server
```bash
cd server-api
npm run dev
```

You should see:
```
============================================================
✓ RTL Synthesis Server Running
============================================================

API Base URL: http://localhost:3000

Available Endpoints:
  • Health Check:     GET  /health
  • Synthesis:        POST /api/synth
  • P&R Layout:       POST /api/layout
  • GDS Generation:   POST /api/generate-gds (ASML Manufacturing)
  • File Download:    GET  /api/download/:filename
  • Format Info:      GET  /api/gds-formats

Frontend should connect to: http://localhost:3000
============================================================
```

### Terminal 2: Start Frontend Server
```bash
cd client
npm run dev
```

You should see:
```
  VITE v4.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173
  ➜  press h to show help
```

## 🌐 Access the Application

Open your browser and go to: **http://localhost:5173**

## 📊 Testing ASML Export

### Step 1: Create a Simple Circuit
1. Drag **AND**, **OR**, **NOT** gates onto canvas
2. Connect them together (drag from output to input)
3. You should see gates and connections appear

### Step 2: Export to ASML
1. Click **"📦 ASML Export"** button (top toolbar)
2. You should see backend status (✅ Online or ❌ Offline)
3. Select a **Technology Node** (28nm recommended)
4. Click **"📊 Generate ASML Files"**

### Step 3: Expected Output
You should see:
```
✓ Success! Manufacturing files generated

Files Available:
  • design.gds (GDS Layout) - 50-100 KB
  • mebes_mask.json (E-Beam Mask) - 2-5 KB
  • mask_data.json (Mask Data) - 2-5 KB
  • dose_matrix.json (Dose Matrix) - 1-2 KB
```

## 🔍 Troubleshooting

### ❌ "Backend server might not be running"

Check if port 3000 is available:
```bash
# Windows
netstat -ano | findstr :3000

# Mac/Linux
lsof -i :3000
```

If port 3000 is in use:
```bash
# Kill the process (Windows)
taskkill /PID <PID> /F

# Then restart
cd server-api && npm run dev
```

### ❌ "404 Not Found"

1. Make sure **both** servers are running (check both terminals)
2. Check browser console (F12 → Console tab)
3. Look for which endpoint is failing
4. Verify URL is correct in apiClient.ts

### ❌ "Python not found" or "gdspy not installed"

```bash
# Install Python (Windows)
# Download from https://www.python.org/

# Then install packages
pip install gdspy numpy shapely

# Verify
python -c "import gdspy; print('✓ gdspy installed')"
```

### ❌ Frontend won't connect to backend

1. Check if backend is running on port 3000
2. Look at Vite proxy config in `client/vite.config.mjs`
3. Restart frontend dev server: `npm run dev`
4. Browser console (F12) should show successful API calls

## 💡 Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+S` | Save design |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Delete` | Delete selected |
| `Ctrl+E` | Export Verilog |
| `Ctrl+G` | Export GDS |

## 📝 Project Structure

```
rtl-schematic-viewer/
├── client/                    # React frontend (port 5173/5174)
│   ├── src/
│   │   ├── components/       # React components
│   │   ├── context/          # State management
│   │   ├── hooks/            # Custom hooks
│   │   ├── types/            # TypeScript types
│   │   ├── utils/            # Utilities
│   │   │   ├── apiClient.ts  # API communication
│   │   │   ├── logger.ts     # Logging
│   │   │   └── ...
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── vite.config.mjs       # Vite config with proxy
│   ├── package.json
│   └── tsconfig.json
│
├── server-api/               # Express backend (port 3000)
│   ├── src/
│   │   ├── index.ts          # Main server
│   │   └── health-check.ts   # Diagnostics
│   ├── package.json
│   └── tsconfig.json
│
└── openlane-poc/             # Python GDS generator
    ├── gds_generator.py      # GDS creation
    └── requirements.txt
```

## 🔧 Configuration

### Backend (server-api/src/index.ts)
- **PORT**: 3000
- **CORS**: Enabled for localhost
- **Max file size**: 50MB

### Frontend (client/vite.config.mjs)
- **Dev Port**: 5173 (or next available)
- **Proxy**: `/api/*` → `http://localhost:3000`
- **Build target**: ES2020

## 📊 Available Endpoints

### Health & Status
```
GET /health
```

### Synthesis
```
POST /api/synth
Body: { verilog: "..." }
```

### GDS Generation (ASML Manufacturing)
```
POST /api/generate-gds
Body: {
  verilog: "...",
  techNode: "28nm" | "14nm" | "7nm" | "5nm" | "65nm"
}

Response: {
  success: true,
  gds: "/api/download/...",
  mebes: "/api/download/...",
  maskData: "/api/download/...",
  doseMatrix: "/api/download/..."
}
```

### Download Files
```
GET /api/download/:filename?token=<token>
```

### Format Information
```
GET /api/gds-formats
```

## 📞 Support

If you encounter issues:

1. **Check backend logs** (Terminal 1)
2. **Check browser console** (F12)
3. **Verify Python** is installed: `python -c "import gdspy"`
4. **Verify ports** are not in use: `netstat -ano | findstr :3000`
5. **Restart both servers** (kill and restart)

## ✨ Features

✅ Visual schematic editor with drag-and-drop
✅ Real-time design validation (DRC)
✅ Automatic Verilog generation
✅ ASML-compatible manufacturing files
✅ Multiple technology nodes (5nm-65nm)
✅ MEBES mask generation
✅ Dose matrix optimization
✅ Save/load designs
✅ Full undo/redo support
✅ Production logging

---

**Last Updated**: January 12, 2026  
**Version**: 1.0.0
