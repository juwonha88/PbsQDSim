@echo off
chcp 65001 >nul
cd /d "%~dp0"
node research/graph_validation/run_all.mjs
if errorlevel 1 (
  echo 검증 스크립트 실행 오류가 발생했습니다. 위 오류를 확인하세요.
) else (
  echo 비교 문서 생성 완료. 재현 성공 여부는 문서의 개별 판정을 확인하세요.
  start "" "research\graph_validation\원문그래프_비교검증.html"
)
pause
