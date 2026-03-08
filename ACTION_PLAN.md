# 🚀 Action Plan - Fix "is not valid JSON" Error

## Immediate Action (3 Minutes)

### Step 1: Quick Check Prerequisites

```bash
cd C:\Users\ferry fernando\Documents\EDA\rtl-schematic-viewer
.\quick-check.bat
```

**Wait for:** ✅ All prerequisites OK!

If you see ❌, the script will tell you what's missing.

---

### Step 2: Install Missing Packages (If Needed)

If you see this error:

```
❌ Missing packages
💡 Run: pip install gdspy numpy shapely
```

Then run:

```bash
pip install gdspy numpy shapely
```

And try `quick-check.bat` again.

---

### Step 3: Start Servers

**Open Terminal 1:**
```bash
cd C:\Users\ferry fernando\Documents\EDA\rtl-schematic-viewer
cd server-api
npm run dev
```

**Wait for:**
```
RTL synthesis server running on http://localhost:3000
```

**Keep this terminal open!**

---

### Step 4: Start Client

**Open Terminal 2:**
```bash
cd C:\Users\ferry fernando\Documents\EDA\rtl-schematic-viewer
cd client
npm run dev
```

**Wait for:**
```
VITE v4.x.x ready in xxx ms
```

**Keep this terminal open!**

---

### Step 5: Open Browser

Go to: **http://localhost:5173**

You should see the welcome screen ✨

---

## Testing ASML Export (2 Minutes)

1. Click **"⚙️ Processor IDE"**
2. Drag **2 AND gates** from left panel to canvas
3. **Connect them** by dragging a line between pins
4. Click **"📦 ASML Export"** button (green)
5. Click **"📊 Generate ASML Files"**

### You Should See:

```
✅ Manufacturing Files Generated

Technology Node: 28nm
Generated Files: design.gds, mebes_mask.json, mask_data.json, dose_matrix.json

📥 GDS   │ 📥 MEBES  │ 📥 Mask   │ 📥 Dose
```

Click any button to download!

---

## If You Get Error "is not valid JSON"

### Check Backend Terminal (Terminal 1)

Look for messages starting with `[GDS]`:

```
[GDS] Starting generation for tech node: 28nm
[GDS] Verilog file written to: C:\...\tmp\design_1234567890.v
```

**Read the error carefully** - it tells you exactly what's wrong!

### Run Diagnostic

```bash
cd server-api
npm run health-check
```

This will show all dependencies status.

---

## Common Issues & Quick Fixes

### ❌ "Python not found"

```bash
# Install Python
# 1. Go to https://www.python.org/
# 2. Download Python 3.8+
# 3. CHECK "Add Python to PATH"
# 4. Click Install
# 5. Restart terminal

# Then verify:
python --version
```

### ❌ "gdspy not found"

```bash
pip install gdspy numpy shapely
python -c "import gdspy; print('OK')"
```

### ❌ "Cannot connect to localhost:3000"

Check Terminal 1:
- Is it still running?
- Does it say "RTL synthesis server running"?
- If not, run: `cd server-api && npm run dev`

### ❌ "Cannot connect to localhost:5173"

Check Terminal 2:
- Is it still running?
- Does it say "VITE v4.x.x ready"?
- If not, run: `cd client && npm run dev`

### ❌ Files not downloading

Files expire after 1 hour. Generate new files:
1. Go back to schematic
2. Click "📦 ASML Export" again
3. Click "📊 Generate ASML Files" again
4. Download should work now

---

## Advanced Diagnostics

### Check All Dependencies at Once

```bash
cd server-api
npm run health-check
```

Output will show:
- ✅ or ❌ Python
- ✅ or ❌ gdspy
- ✅ or ❌ numpy
- ✅ or ❌ shapely
- ✅ or ❌ gds_generator.py
- ✅ or ❌ Node.js

### View Backend Logs

Terminal 1 shows all backend activity. Look for:
- `[GDS]` prefix for manufacturing operations
- `[Synth]` prefix for synthesis operations

### View Browser Logs

Press F12 in browser, go to Console tab. Look for:
- `[GDSExporter]` messages
- Any red errors

---

## Success Criteria

✅ You're good when ALL of these are true:

- [ ] `quick-check.bat` shows all ✅
- [ ] Backend terminal shows "RTL synthesis server running"
- [ ] Frontend terminal shows "VITE v4.x.x ready"
- [ ] Browser shows http://localhost:5173 welcome screen
- [ ] Can drag gates in schematic editor
- [ ] Can click "📦 ASML Export" and see exporter panel
- [ ] Can click "📊 Generate ASML Files" and see success message
- [ ] Can download files

If all ✅, your ASML export is working! 🎉

---

## Final Checklist Before Contacting Support

- [ ] Ran `quick-check.bat` - all ✅?
- [ ] Python installed? `python --version`
- [ ] gdspy installed? `pip install gdspy numpy shapely`
- [ ] Backend running? Shows "RTL synthesis server running on http://localhost:3000"?
- [ ] Frontend running? Shows "VITE v4.x.x ready"?
- [ ] Browser can access http://localhost:5173?
- [ ] Can design circuit with gates?
- [ ] Check Backend terminal for [GDS] error logs?
- [ ] Read error message carefully - it has 💡 hints?

If you've checked everything above and still have issues, the error message will be very clear about what's missing.

---

## Quick Reference Commands

```bash
# Check prerequisites
.\quick-check.bat

# Check all dependencies
cd server-api && npm run health-check

# Install Python packages
pip install gdspy numpy shapely

# Start backend (Terminal 1)
cd server-api && npm run dev

# Start frontend (Terminal 2)
cd client && npm run dev

# Test Python can import packages
python -c "import gdspy; import numpy; import shapely; print('OK')"
```

---

## Expected Times

- Setup: 2-3 minutes (first time)
- Design circuit: 1-2 minutes
- Generate ASML files: 5-10 seconds
- Download files: 1-2 seconds

---

**You've got this! 🚀 Follow these steps and you'll have working ASML export in minutes!**
