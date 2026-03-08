@echo off
REM Quick diagnostic and test script

echo.
echo ╔════════════════════════════════════════════════════╗
echo ║  ASML EDA - Quick Diagnostic                       ║
echo ╚════════════════════════════════════════════════════╝
echo.

echo [1/3] Checking Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python NOT found
    echo 💡 Install from https://www.python.org/
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('python --version') do set PYVER=%%i
echo ✅ %PYVER%

echo.
echo [2/3] Checking Python packages...
python -c "import gdspy; import numpy; import shapely; print('OK')" >nul 2>&1
if errorlevel 1 (
    echo ❌ Missing packages
    echo 💡 Run: pip install gdspy numpy shapely
    pause
    exit /b 1
)
echo ✅ gdspy, numpy, shapely installed

echo.
echo [3/3] Checking Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Node.js NOT found
    echo 💡 Install from https://nodejs.org/
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do set NODEVER=%%i
echo ✅ %NODEVER%

echo.
echo ╔════════════════════════════════════════════════════╗
echo ║  ✅ All prerequisites OK!                         ║
echo ╠════════════════════════════════════════════════════╣
echo ║  Next steps:                                       ║
echo ║  1. Terminal 1: cd server-api && npm run dev      ║
echo ║  2. Terminal 2: cd client && npm run dev          ║
echo ║  3. Open: http://localhost:5173                   ║
echo ╚════════════════════════════════════════════════════╝
echo.
pause
