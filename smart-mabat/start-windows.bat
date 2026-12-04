@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed. Opening nodejs.org - install the LTS version, then run this file again.
  start "" https://nodejs.org
  pause
  exit /b 1
)
echo Node version:
node -v
if "%ADMIN_PASSWORD%"=="" set ADMIN_PASSWORD=1234
echo.
echo Store: http://localhost:3100    Admin: http://localhost:3100/admin  (password: %ADMIN_PASSWORD%)
echo Close this window to stop the server.
echo.
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3100"
node --no-warnings=ExperimentalWarning server.js
pause
