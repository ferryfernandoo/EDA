@echo off
REM Quick setup script for ASML EDA Platform
REM This script installs all dependencies and prepares the environment

echo.
echo ========================================
echo   ASML EDA Platform - Quick Setup
echo ========================================
echo.

REM Check Python
echo [1/4] Checking Python installation...
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python 3 not found! Please install Python 3.8+ from python.org
    pause
    exit /b 1
)
echo ✓ Python found

REM Check Node
echo [2/4] Checking Node.js installation...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js not found! Please install Node.js 16+ from nodejs.org
    pause
    exit /b 1
)
echo ✓ Node.js found

REM Install Python dependencies
echo [3/4] Installing Python dependencies...
pip install -r openlane-poc\requirements.txt
if errorlevel 1 (
    echo ERROR: Failed to install Python dependencies
    pause
    exit /b 1
)
echo ✓ Python dependencies installed

REM Install Node dependencies
echo [4/4] Installing Node.js dependencies...
cd server-api
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install server dependencies
    cd ..
    pause
    exit /b 1
)
echo ✓ Server dependencies installed

cd ..\client
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install client dependencies
    cd ..
    pause
    exit /b 1
)
cd ..
echo ✓ Client dependencies installed

echo.
echo ========================================
echo   ✓ Setup Complete!
echo ========================================
echo.
echo Next steps:
echo   1. Open Terminal 1: cd server-api && npm run dev
echo   2. Open Terminal 2: cd client && npm run dev
echo   3. Open browser: http://localhost:5173
echo.
echo For detailed instructions, see: QUICK_START.md
echo.
pause
