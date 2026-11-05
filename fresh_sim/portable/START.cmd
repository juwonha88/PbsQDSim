@echo off
setlocal
cd /d "%~dp0"
title PbS QD Simulator
if not exist "%~dp0runtime\node.exe" (
  echo Please extract the entire ZIP before running START.cmd.
  pause
  exit /b 1
)
"%~dp0runtime\node.exe" "%~dp0launcher.mjs"
if errorlevel 1 pause
endlocal
