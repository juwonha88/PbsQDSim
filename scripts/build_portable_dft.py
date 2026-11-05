"""Assemble app-local Python + dependencies + CP2K. Never changes system Python/PATH."""
import hashlib
import json
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT/'output/portable/QD-DFT'
TARGET.mkdir(parents=True, exist_ok=True)
files = ['backend/app/dft_server.py', 'analysis/dft_pipeline.py', 'analysis/dft_workflow.py',
         'analysis/generate_ligands.py', 'scripts/serve_dft.py',
         'output/presentation/QD-Structure-Builder.html']
if (ROOT/'output/presentation/QD-Simulator.html').is_file():
    files.append('output/presentation/QD-Simulator.html')
for relative in files:
    dest = TARGET/relative
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT/relative, dest)
runtime = TARGET/'runtime/python'
runtime.mkdir(parents=True, exist_ok=True)
archive = ROOT/'tools/dft/python-3.12.10-embed-amd64.zip'
with zipfile.ZipFile(archive) as z:
    if not all((runtime/n).resolve().is_relative_to(runtime.resolve()) for n in z.namelist()):
        raise ValueError('Unsafe runtime archive path')
    z.extractall(runtime)
(runtime/'python312._pth').write_text('python312.zip\n.\nsite-packages\nimport site\n', encoding='utf-8')
shutil.copytree(ROOT/'tools/portable-runtime/site-packages', runtime/'site-packages', dirs_exist_ok=True,
                ignore=shutil.ignore_patterns('__pycache__'))
engine = TARGET/'tools/dft/cp2k-2025.2.x64'
if not (engine/'bin/cp2k.ssmp.exe').is_file():
    shutil.copytree(ROOT/'tools/dft/cp2k-2025.2.x64', engine, dirs_exist_ok=True)
(TARGET/'start-dft.cmd').write_text('@echo off\ncd /d "%~dp0"\nset "CP2K_EXECUTABLE=%~dp0tools\\dft\\cp2k-2025.2.x64\\bin\\cp2k.ssmp.exe"\nset "CP2K_DATA_DIR=%~dp0tools\\dft\\cp2k-2025.2.x64\\home\\user\\cp2k-2025.2\\data"\nruntime\\python\\python.exe scripts\\serve_dft.py\nif errorlevel 1 pause\n', encoding='ascii')
(TARGET/'open-offline.cmd').write_text('@echo off\nstart "" "%~dp0output\\presentation\\QD-Structure-Builder.html"\n', encoding='ascii')
example = ROOT/'tmp/pipeline-real-water/result.json'
if example.exists():
    (TARGET/'examples').mkdir(exist_ok=True)
    shutil.copy2(example, TARGET/'examples/WATER-engine-verification-NOT-PbS.json')
(TARGET/'README.txt').write_text('QD DFT portable package (Windows x64)\n\nstart-dft.cmd: opens local UI and calculation service. No system Python installation required.\nopen-offline.cmd: structure editor and saved-result viewer only.\nKeep this whole folder together. No remote server is required.\n\nIncludes app-local CPython 3.12.10 (official python.org embeddable package), RDKit/FastAPI dependencies, and a third-party Cygwin CP2K 2025.2 Windows build. CP2K may require AVX2-capable CPU; current PC tested. The included Python is a runtime, not a system installation.\n\nThe whole 7 nm QD is retained. Default local job cap is 12000 basis functions; default whole QD exceeds it on this PC. Export the complete pipeline ZIP to a suitable compute machine. QD_LOCAL_MAX_BASIS can be configured on such a machine; this is an operational safeguard, not a RAM forecast.\n\nNo final OLA/FPA-S structure or PbS DFT result has been inferred. Exact oxidation, ligand chemical state, total charge, spin, convergence and relativity choices require scientific input. Two-anchor placements are geometric candidates, not optimized bonds. Water example is an actual engine verification only, NOT PbS or trap evidence.\n\nSources: https://www.python.org/ftp/python/3.12.10/ ; https://github.com/cp2k/cp2k ; https://github.com/brhr-iwao/CP2K_for_Windows/releases/tag/0.0.250920 ; https://www.rdkit.org/\n', encoding='utf-8')
(TARGET/'사용방법.txt').write_text('QD DFT 실행 방법\n\n1. 압축을 풀고 QD-DFT 폴더 전체를 유지하세요.\n2. start-dft.cmd를 실행하면 브라우저와 로컬 계산 서비스가 열립니다. 별도 Python 설치는 필요 없습니다.\n3. 코어 생성 → 산화 후보·리간드 배치 → 계산 준비 → 자원·입력 검사 → 파이프라인 실행 → 작업·결과 순서로 사용합니다.\n\n프로젝트 저장은 편집 상태를 보존합니다. 구조 패키지는 좌표와 배치 이력을, 계산 ZIP은 전체 모델과 외부 장비용 실행 코드를 포함합니다.\n\nopen-offline.cmd는 계산 서비스 없이 구조 편집과 결과 JSON 열람을 지원합니다.\nexamples의 물 분자 결과는 실제 엔진 검증용이며 PbS 시료 결과가 아닙니다.\n\n7 nm 전체 모델은 축소하지 않습니다. 현재 기본 로컬 기준을 초과하므로 외부 계산 장비에서 전체 계산을 실행해야 할 수 있습니다. 전하·스핀·산화 상태·FPA-S 결합 상태와 계산 수렴 조건은 모델에 맞게 입력하세요.\n', encoding='utf-8')
notices = TARGET/'third-party-notices'
notices.mkdir(exist_ok=True)
for relative in ['external/cp2k/LICENSE', 'external/cp2k/COPYING']:
    source = ROOT/relative
    if source.exists():
        shutil.copy2(source, notices/source.name)
(TARGET/'runtime-provenance.json').write_text(json.dumps({'python_url': 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip',
    'python_archive_sha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
    'cp2k_binary_origin': 'https://github.com/brhr-iwao/CP2K_for_Windows/releases/tag/0.0.250920',
    'cp2k_executable_sha256': hashlib.sha256((engine/'bin/cp2k.ssmp.exe').read_bytes()).hexdigest()}, indent=2), encoding='utf-8')
print(TARGET)
