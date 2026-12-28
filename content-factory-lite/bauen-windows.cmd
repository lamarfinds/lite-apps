@echo off
rem Baut das Installationsprogramm fuer Windows und legt es in den Ordner release. Braucht Node 22 oder neuer.
cd /d "%~dp0"
if not exist node_modules call npm ci || exit /b 1
call npx vite build || exit /b 1
node scripts\render-paket.mjs || exit /b 1
call npx electron-builder --win nsis --x64 --publish never || exit /b 1
