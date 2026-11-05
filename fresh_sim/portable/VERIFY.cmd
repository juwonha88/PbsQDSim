@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
"%~dp0runtime\node.exe" "%~dp0app\research\graph_validation\run_all.mjs"
if errorlevel 1 (
  echo Verification execution failed. See the error above.
) else (
  start "" "%~dp0app\research\graph_validation\원문그래프_비교검증.html"
)
pause
endlocal
