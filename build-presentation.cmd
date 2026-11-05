@echo off
cd /d "%~dp0frontend"
call npm.cmd run build
if errorlevel 1 (pause & exit /b 1)
if not exist "%~dp0output\presentation" mkdir "%~dp0output\presentation"
node "%~dp0scripts\package-presentation.mjs"
if errorlevel 1 (pause & exit /b 1)
start "" "%~dp0output\presentation\QD-Simulator.html"
