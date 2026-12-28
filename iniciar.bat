@echo off
cd /d "%~dp0"
where npm >nul 2>nul || (echo Instala Node.js desde https://nodejs.org y vuelve a abrir este archivo. & pause & exit /b 1)
if not exist node_modules\.package-lock.json call npm install
call npm run dev
pause
