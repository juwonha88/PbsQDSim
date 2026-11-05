@echo off
cd /d "%~dp0"
if not exist "backend\.venv\Scripts\python.exe" (
 echo Local Python environment is missing. Offline HTML can still be opened.
 pause
 exit /b 1
)
backend\.venv\Scripts\python.exe scripts\serve_dft.py
if errorlevel 1 pause
