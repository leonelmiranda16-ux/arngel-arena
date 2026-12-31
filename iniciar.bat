@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta Node.js: instalalo desde https://nodejs.org y vuelve a abrir este archivo. & pause & exit /b 1)
if not exist node_modules\fflate call npm install || (echo No se pudieron descargar las dependencias. Revisa tu conexion. & pause & exit /b 1)
call npm run dev
pause
