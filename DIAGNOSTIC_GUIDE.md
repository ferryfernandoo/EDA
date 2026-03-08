# 🔧 Diagnostic Guide - Fix "is not valid JSON" Error

## Error You're Getting

```
❌ Error: SyntaxError: Unexpected token '<', "<!DOCTYPE "... is not valid JSON
```

This means the backend is returning **HTML error page** instead of JSON.

---

## ✅ Step 1: Run Diagnostic

In your project folder, open PowerShell and run:

```bash
cd server-api
npm run health-check
```

This will show you exactly what's missing!

---

## 📋 What This Checks

✓ Python installed?
✓ gdspy installed?
✓ numpy installed?
✓ shapely installed?
✓ gds_generator.py exists?
✓ Node.js installed?

---

## 🔴 If Python is Missing

**Install Python:**
1. Go to https://www.python.org/
2. Download Python 3.8+
3. **IMPORTANT:** Check "Add Python to PATH"
4. Click Install
5. Close and restart all terminals

**Verify:**
```bash
python --version
```

---

## 🔴 If gdspy/numpy/shapely is Missing

Run this command:

```bash
pip install gdspy numpy shapely
```

Or if that fails:

```bash
pip install --upgrade pip
pip install gdspy==1.5.4 numpy shapely
```

**Verify:**
```bash
python -c "import gdspy; print('OK')"
python -c "import numpy; print('OK')"
python -c "import shapely; print('OK')"
```

---

## 🟡 If Backend is Not Running

The error happens when backend server is not running!

**Terminal 1 - Start Backend:**
```bash
cd server-api
npm run dev
```

Wait for this message:
```
RTL synthesis server running on http://localhost:3000
ASML GDS generation endpoint: POST http://localhost:3000/api/generate-gds
```

**KEEP THIS TERMINAL OPEN!**

---

## 🟡 If Client is Not Running

**Terminal 2 - Start Client:**
```bash
cd client
npm run dev
```

Wait for:
```
VITE v4.x.x ready in xxx ms
```

---

## 🔍 Step-by-Step Testing

### 1️⃣ Verify Python Works

```bash
python --version
python -c "import gdspy; import numpy; import shapely; print('All OK!')"
```

**Expected:** All OK!

### 2️⃣ Check Backend Health

```bash
cd server-api
npm run health-check
```

**Expected:** All dependencies OK!

### 3️⃣ Start Backend

```bash
cd server-api
npm run dev
```

**Expected:**
```
RTL synthesis server running on http://localhost:3000
```

### 4️⃣ Test API Directly

Open new PowerShell and test:

```bash
$body = @{
    verilog = "module top(input clk); endmodule"
    techNode = "28nm"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:3000/api/generate-gds" `
  -Method Post `
  -Headers @{"Content-Type"="application/json"} `
  -Body $body
```

**Expected:** You'll see JSON response with success or clear error

### 5️⃣ Start Frontend

In another terminal:

```bash
cd client
npm run dev
```

### 6️⃣ Test in Browser

1. Go to http://localhost:5173
2. Click "Processor IDE"
3. Drag 2 AND gates
4. Connect them
5. Click "📦 ASML Export"
6. Click "📊 Generate"

---

## 🎯 Common Fixes

| Error | Fix |
|-------|-----|
| Python not found | Install from python.org, add to PATH, restart terminal |
| ModuleNotFoundError: gdspy | Run `pip install gdspy numpy shapely` |
| Cannot connect to localhost:3000 | Backend not running, do `cd server-api && npm run dev` |
| Cannot connect to localhost:5173 | Frontend not running, do `cd client && npm run dev` |
| "is not valid JSON" | Backend returned HTML error, check backend terminal |
| Script not found | Make sure `openlane-poc/gds_generator.py` exists |

---

## 📖 Detailed Error Messages

### Error: "Python not installed"

```
You need Python 3.8+
Install from: https://www.python.org/
```

**Solution:**
1. Download Python from python.org
2. During install, **check "Add Python to PATH"**
3. Click Install
4. Restart all terminals
5. Verify: `python --version`

---

### Error: "gdspy not installed"

```
Run: pip install gdspy numpy shapely
```

**Solution:**
```bash
pip install gdspy numpy shapely
```

Or if using Python 3 explicitly:
```bash
pip3 install gdspy numpy shapely
```

---

### Error: "Cannot connect to localhost:3000"

```
Backend server not running!
```

**Solution:**
```bash
cd server-api
npm run dev
```

Keep this terminal open while using the app.

---

### Error: "is not valid JSON"

```
Backend returned HTML error page (usually 500 or 404)
```

**Solutions:**
1. Check backend terminal for `[GDS]` error logs
2. Run health-check: `npm run health-check`
3. Check Python is installed: `python --version`
4. Check gdspy is installed: `pip install gdspy`
5. Restart backend: Kill and re-run `npm run dev`

---

## 🆘 Still Having Issues?

1. **Read backend terminal carefully** - Look for `[GDS]` prefix messages
2. **Check browser console** (F12) - Look for `[GDSExporter]` logs
3. **Run health-check** - Shows all dependencies
4. **Verify all 3 things running:**
   - ✅ Backend server (Terminal 1)
   - ✅ Frontend server (Terminal 2)
   - ✅ Browser at http://localhost:5173

---

## 🎯 Success Indicators

When everything is working:

```
Backend Terminal 1:
[GDS] Starting generation for tech node: 28nm
[GDS] Verilog file written to: C:\...\tmp\design_1234567890.v
[GDS] Python script ran successfully
[GDS] ✓ Found: design.gds
[GDS] ✓ Found: mebes_mask.json
[GDS] ✓ Found: mask_data.json
[GDS] ✓ Found: dose_matrix.json

Browser:
✅ Manufacturing Files Generated
📥 GDS | 📥 MEBES | 📥 Mask | 📥 Dose
```

---

## 📞 Quick Checklist

Before reaching out for help:

- [ ] Ran `npm run health-check` - All OK?
- [ ] Python installed? `python --version`
- [ ] gdspy installed? `pip install gdspy numpy shapely`
- [ ] Backend running? `cd server-api && npm run dev`
- [ ] Frontend running? `cd client && npm run dev`
- [ ] Backend terminal shows `[GDS]` logs?
- [ ] Browser console shows `[GDSExporter]` logs?
- [ ] Opened http://localhost:5173?

If all above ✅, your issue is likely networking or Python version related.

---

**Need more help? Check backend terminal logs with [GDS] prefix!** 🔍
