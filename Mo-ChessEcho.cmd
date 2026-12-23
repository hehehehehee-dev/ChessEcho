@echo off
cd /d "%~dp0"
if not exist node_modules\vite\bin\vite.js (
 set NODE_USE_SYSTEM_CA=1
 call npm ci || exit /b 1
)
call npm run dev -- --open --port 5186
