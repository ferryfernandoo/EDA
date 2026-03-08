# Complete Setup & Installation Guide

## System Requirements

Before starting, ensure you have:

- ✅ **Windows 10/11** (or Linux/Mac with equivalent tools)
- ✅ **Python 3.8+** - Download from https://www.python.org/downloads/
- ✅ **Node.js 16+** - Download from https://nodejs.org/
- ✅ **npm** (comes with Node.js)

## Installation Steps

### Method 1: Automated Setup (Recommended)

#### Step 1: Run Setup Script

Navigate to the project folder in PowerShell/Command Prompt and run:

```bash
cd c:\Users\ferry fernando\Documents\EDA\rtl-schematic-viewer
.\setup.bat
```

This will:
- ✓ Check Python installation
- ✓ Check Node.js installation  
- ✓ Install Python packages (gdspy, numpy, shapely)
- ✓ Install backend Node packages
- ✓ Install frontend Node packages

**Expected output:**
```
========================================
  ASML EDA Platform - Quick Setup
========================================

[1/4] Checking Python installation...
✓ Python found
[2/4] Checking Node.js installation...
✓ Node.js found
[3/4] Installing Python dependencies...
✓ Python dependencies installed
[4/4] Installing Node.js dependencies...
✓ Server dependencies installed
✓ Client dependencies installed

========================================
  ✓ Setup Complete!
========================================
```

#### Step 2: Start Servers

Run this script to start both backend and frontend:

```bash
.\start_all.bat
```

This will:
- Open backend server in Terminal 1 (Port 3000)
- Open frontend server in Terminal 2 (Port 5173)
- Display startup messages

**Expected output in Terminal 1 (Backend):**
```
RTL synthesis server running on http://localhost:3000
ASML GDS generation endpoint: POST http://localhost:3000/api/generate-gds
```

**Expected output in Terminal 2 (Frontend):**
```
VITE v4.x.x  ready in xxx ms

➜  Local:   http://localhost:5173/
➜  Network: use --host to expose
```

#### Step 3: Open Application

Open your web browser and go to:
```
http://localhost:5173
```

You should see the Deepernova EDA welcome screen! ✨

---

### Method 2: Manual Setup (If Automated Setup Fails)

#### Install Python Packages

Open PowerShell and run:

```bash
pip install gdspy numpy shapely
```

#### Install Backend Dependencies

```bash
cd server-api
npm install
```

#### Install Frontend Dependencies

```bash
cd client
npm install
cd ..
```

#### Start Backend Server

Open **Terminal 1** and run:

```bash
cd server-api
npm run dev
```

Wait for message: `RTL synthesis server running on http://localhost:3000`

#### Start Frontend Server

Open **Terminal 2** and run:

```bash
cd client
npm run dev
```

Wait for message: `VITE v4.x.x  ready in xxx ms`

#### Open Application

Open browser to: `http://localhost:5173`

---

## Using ASML Export Feature

Once the application is running:

### 1. Launch Processor IDE

Click "⚙️ Processor IDE" on welcome screen

### 2. Design Your Circuit

Drag components from left panel:
- **Logic Gates:** AND, OR, XOR, NOT, NAND, NOR, BUF, FF
- **Passive Components:** Resistor (R), Inductor (L), Capacitor (C)

### 3. Connect Components

Drag lines between component pins to create connections

### 4. Export to ASML

Click **"📦 ASML Export"** button in toolbar

The GDSExporter panel will appear on the right side

### 5. Select Technology Node

Choose from dropdown:
- 5nm (EUV) - Most advanced
- 7nm (EUV) - Advanced
- 14nm (193i) - Mainstream
- 28nm (193i) - Mature
- 65nm (Optical) - Cost-effective

### 6. Generate Files

Click **"📊 Generate ASML Files"** button

You'll see a progress bar: `⏳ Generating Manufacturing Files...`

### 7. Download Files

Once complete, you'll see success message with 4 download buttons:

```
✅ Manufacturing Files Generated

Technology Node: 28nm
Generated Files: design.gds, mebes_mask.json, mask_data.json, dose_matrix.json

📥 GDS    │ 📥 MEBES  │ 📥 Mask   │ 📥 Dose
```

Click each button to download:
- **GDS** - Layout file for ASML tools
- **MEBES** - E-beam lithography mask
- **Mask** - Optical/EUV mask definitions
- **Dose** - Tool dose optimization

---

## File Structure After Installation

```
C:\Users\ferry fernando\Documents\EDA\rtl-schematic-viewer\
│
├─ node_modules\          (created after npm install)
├─ setup.bat              (automated setup script)
├─ start_all.bat          (start both servers)
├─ QUICK_START.md         (this file)
│
├─ client\
│  ├─ node_modules\       (frontend dependencies)
│  ├─ src\
│  │  ├─ App.tsx
│  │  ├─ SchematicEditor.tsx
│  │  ├─ GDSExporter.tsx
│  │  └─ ...
│  ├─ package.json
│  └─ vite.config.mjs
│
├─ server-api\
│  ├─ node_modules\       (backend dependencies)
│  ├─ src\
│  │  └─ index.ts
│  ├─ package.json
│  └─ tsconfig.json
│
└─ openlane-poc\
   ├─ gds_generator.py    (GDS generation engine)
   ├─ requirements.txt
   └─ ...
```

---

## Troubleshooting

### Error: "Python 3 not found"

**Solution:** Install Python from https://www.python.org/
- Make sure to check **"Add Python to PATH"** during installation
- Close and reopen terminal after installing

### Error: "Node.js not found"

**Solution:** Install Node.js from https://nodejs.org/
- Choose LTS (Long Term Support) version
- Installer will automatically add to PATH
- Restart your computer after installation

### Error: "npm: command not found"

**Solution:** npm comes with Node.js
- Reinstall Node.js
- Make sure to use LTS version
- Restart computer after installation

### Error: "No module named 'gdspy'"

**Solution:** Install Python package

```bash
pip install gdspy
```

If that fails:

```bash
pip install --upgrade pip
pip install gdspy==1.5.4 numpy shapely
```

### Error: "ECONNREFUSED localhost:3000"

**Solution:** Backend server not running

1. Open new terminal
2. Run: `cd server-api && npm run dev`
3. Wait for: `RTL synthesis server running on http://localhost:3000`
4. Try again in browser

### Error: "Cannot GET http://localhost:5173"

**Solution:** Frontend server not running

1. Open new terminal
2. Run: `cd client && npm run dev`
3. Wait for: `VITE v4.x.x  ready`
4. Go to: `http://localhost:5173`

### GDS Files Not Downloading

**Solution:** Check browser console (F12) for errors

Common causes:
- Token expired (regenerate files)
- Python script failed (check backend terminal for [GDS] logs)
- File download endpoint unavailable (restart backend)

### Slow Performance

**Solution:** Check system resources

```bash
# Close unnecessary applications
# Ensure you have 2GB+ free RAM
# Close other resource-heavy programs
```

---

## Ports Used

| Service | Port | URL |
|---------|------|-----|
| Backend API | 3000 | http://localhost:3000 |
| Frontend | 5173 | http://localhost:5173 |

Make sure these ports are available:
```bash
# Check Windows (in PowerShell)
netstat -ano | findstr :3000
netstat -ano | findstr :5173
```

---

## Keeping Servers Running

**Important:** While using the application, keep both terminal windows open!

- **Terminal 1 (Backend):** Must stay running for API calls
- **Terminal 2 (Frontend):** Must stay running for web server

If you close either terminal, the application will stop working.

---

## Updating Dependencies

If you need to update packages:

```bash
# Update Python packages
pip install --upgrade gdspy numpy shapely

# Update Node packages (backend)
cd server-api
npm update

# Update Node packages (frontend)
cd client
npm update
```

---

## Environment Setup for Different Systems

### Windows (Current Setup)
```
Python: c:\Python311\python.exe
Node: c:\Program Files\nodejs\node.exe
npm: c:\Program Files\nodejs\npm.cmd
```

### Linux/Mac
```bash
# Install Python
sudo apt-get install python3 python3-pip  # Ubuntu/Debian
brew install python3                      # macOS

# Install Node
sudo apt-get install nodejs npm           # Ubuntu/Debian
brew install node                         # macOS

# Then follow normal setup steps
```

---

## Next Steps After Setup

1. ✅ Run `setup.bat` once
2. ✅ Run `start_all.bat` to start servers
3. ✅ Open http://localhost:5173
4. ✅ Design circuits and export to ASML
5. ✅ Download manufacturing files

**Your EDA platform is ready for real semiconductor design!** 🚀

For advanced features, see:
- [ASML Manufacturing Workflow](MANUFACTURING_WORKFLOW.md)
- [Full Documentation](README_FULL.md)
- [ASML Implementation Details](ASML_IMPLEMENTATION.md)
