@echo off
REM Start both backend and frontend servers

echo.
echo ========================================
echo   Starting ASML EDA Platform
echo ========================================
echo.

echo Starting backend server (Port 3000)...
start "Backend Server" cmd /k "cd server-api && npm run dev"

timeout /t 3 /nobreak

echo Starting frontend server (Port 5173)...
start "Frontend Client" cmd /k "cd client && npm run dev"

echo.
echo ========================================
echo   ✓ Servers Started!
echo ========================================
echo.
echo Backend:  http://localhost:3000
echo Frontend: http://localhost:5173
echo.
echo Open your browser and go to: http://localhost:5173
echo.
