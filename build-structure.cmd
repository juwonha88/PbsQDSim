@echo off
cd /d "%~dp0"
call frontend\node_modules\.bin\tsc.cmd -p frontend\tsconfig.structure.json
if errorlevel 1 exit /b 1
call frontend\node_modules\.bin\vite.cmd build --config frontend\vite.structure.config.ts
if errorlevel 1 exit /b 1
node scripts\package-structure.mjs
