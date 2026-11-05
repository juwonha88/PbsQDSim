from pathlib import Path

p = Path(__file__).resolve().parents[1] / "frontend/src/Workbench.tsx"
s = p.read_text(encoding="utf-8-sig")
replacements = {
    '이미지 추출 3픽셀 오차 추정 ±2.23 EQE percentage points (실험 불확도 아님).': '이미지 추출 픽셀 오차 추정 ±${datasets[sourceIndex].uncertainty} EQE percentage points (실험 불확도 아님).',
    '40배 보고 시료와 이미지의 시료3을 동일시하지 않음.': '40배 보고 시료와 각 이미지 시료의 동일성은 확인되지 않음. 시료·UV·광세기 조건을 동일시하지 않음.',
    '이미지 추출은 약 ±2.23 %p의 3픽셀 위치 오차를 가질 수 있습니다.': '현재 자료의 픽셀 위치 오차 추정은 약 ±{datasets[sourceIndex].uncertainty} %p입니다.',
    "onClick={() => { setRows(digitized.rows); setDataName('자료.png · FPA-S 상단 · 시료 3'); setUploaded(false); setCsvError('') }}": 'onClick={() => chooseDataset(0)}',
    '이미지 추출 데이터로 복원': '기본 FPA-S 데이터로 복원',
    "'시료 3 · 전달 이미지에서 색상 곡선 추출'": "'선택한 자료 안의 −10/−15/−20 V 곡선 추출'",
    '새 이미지의 시료 3과 ‘40배’로 보고된 시료를 동일하게 취급하지 않습니다.': '현재 이미지들에서 읽힌 비율과 별도로 보고된 ‘40배’를 동일하게 취급하지 않습니다.',
    "setModal({ image: passivationImage, title: '자료.png · FPA-S 표면 패시베이션 가설과 EQE' })": 'setModal({ image: datasets[sourceIndex].image, title: datasets[sourceIndex].source })',
    '<img src={passivationImage} alt="의뢰인이 전달한 OLA와 FPA-S EQE 비교 자료" />': '<img src={datasets[sourceIndex].image} alt="선택한 EQE 자료의 원본" />',
    '상단 FPA-S 패널의 시료 3만 사용했습니다. 다른 시료와 전압은 합치지 않았습니다.': '{datasets[sourceIndex].source} · 다른 시료와 전압을 임의로 합치지 않았습니다.',
}
for old, new in replacements.items():
    if old not in s:
        raise ValueError(f"Missing expected text: {old}")
    s = s.replace(old, new)
s = s.replace('{tab === 2 && <>', '''{tab === 2 && <>
          <div className="dataset-picker" role="group" aria-label="스펙트럼 자료 선택">{datasets.map((dataset, index) => <button key={dataset.name} className={!uploaded && sourceIndex === index ? 'active' : ''} onClick={() => chooseDataset(index)}><Layers size={15} /><span>{dataset.name}</span></button>)}</div>''')
needle = '<Note>현재 이미지들에서 읽힌 비율'
pos = s.index(needle)
s = s[:pos] + '''<Chart title="별도 자료의 파장별 증폭비 비교" subtitle="측정 조건이 일치하는 대조 실험으로 간주하지 않음 · 각 자료 내부에서 −20 V / −10 V" traces={[
            { name: 'FPA-S · 새 그래프', color: colors.blue, points: comparison.fpa.rows.map(r => ({ x: r.wavelength_nm, y: spectrumRatio(r, Math.max(floor, 11)) })) },
            { name: 'OLA · 시료 5-1 · UV 없음', color: colors.amber, points: comparison.ola.rows.map(r => ({ x: r.wavelength_nm, y: spectrumRatio(r, floor) })) },
          ]} xDomain={[850, 1750]} yDomain={[0, 12]} xLabel="파장 (nm)" yLabel="증폭비 R(λ)" marker={1550} filename="separate-source-comparison" />
          <Note>OLA 53쪽 좌하단은 시료 5-1의 −10 V와 −20 V를 비교할 수 있습니다. OLA에도 광응답 증가가 있으므로 ‘증폭이 전혀 없다’고 표시하지 않습니다. FPA-S 새 그림은 해상도가 낮아 ±10.71 %p의 픽셀 오차 추정이 있으며, 비교 곡선은 저전압 EQE ≤11%를 추가로 제외합니다. 조성 표기의 순서·두께·광세기·UV 조건이 서로 같다는 근거는 아직 없습니다.</Note>
          ''' + s[pos:]
p.write_text(s, encoding="utf-8")
