const $ = selector => document.querySelector(selector)
const form = $('#parameters')
import {paperExampleFor,renderPaperExampleInfo} from './paper-examples.mjs'
import {LocalFigureForm,mountFigurePicker,showFigureSource,paintFigure,figureSvg} from './native-figures.mjs'
import {InputErrorNavigator,fieldError} from './input-errors.mjs'
const inputErrors=new InputErrorNavigator(form,{onSummary:message=>showError(message),model:()=>localFigures.current?.kind??'local',resolvePaths:error=>(localFigures.bindings??[]).filter(b=>(error.message??String(error)).startsWith(b.label+' ')).map(b=>b.name)})
let result = null
let activeTab = 'coefficients'
let isRunning = false
let inputRevision = 0
let loadedPaperInfo=null
const paperInfo=document.createElement('div');paperInfo.hidden=true;$('#input-note').after(paperInfo)
const localFigures=new LocalFigureForm(form)
$('#demo').disabled=false

const number = value => typeof value === 'number' && Number.isFinite(value) ? (value === 0 ? '0' : Math.abs(value) >= 1e4 || Math.abs(value) < .001 ? value.toExponential(4) : value.toPrecision(5).replace(/\.?0+$/, '')) : '—'
const tick = value => value === 0 ? '0' : Math.abs(value) >= 1e4 || Math.abs(value) < .001 ? value.toExponential(1).replace('.0e', 'e') : Number(value.toPrecision(3)).toString()
const metricDefinitions = [['alpha', '전자 이온화 계수 α', 'm⁻¹'], ['beta', '정공 이온화 계수 β', 'm⁻¹'], ['k', '계수 비율 k = β/α', ''], ['Me', '전자 주입 증배율 Mₑ', ''], ['Mh', '정공 주입 증배율 Mₕ', ''], ['Fe', '전자 주입 초과잡음 Fₑ', ''], ['Fh', '정공 주입 초과잡음 Fₕ', ''], ['transitElectron', '전자 통과시간', 's'], ['transitHole', '정공 통과시간', 's']]

function setStatus(text, state = '') { const node = $('#status'); node.textContent = text; node.className = `status ${state}` }
function showError(message) { const node = $('#error'); node.textContent = message; node.hidden = !message; if (message) node.focus() }
function readInput() {
  if(localFigures.current)return localFigures.read()
  const values = Object.fromEntries(new FormData(form))
  const n = name => { if (String(values[name]??'').trim() === '') throw fieldError('필수입니다. 값을 입력하세요.',[name]); const value = Number(values[name]); if (!Number.isFinite(value)) throw fieldError('유한한 숫자를 입력하세요.',[name]); return value }
  const input = { model: 'local', electron: { A: n('electronA'), Ecrit: n('electronEcrit'), exponent: n('electronExponent') }, hole: { A: n('holeA'), Ecrit: n('holeEcrit'), exponent: n('holeExponent') } }
  for (const name of ['width', 'fieldMin', 'fieldMax', 'points', 'probeField', 'voltageMin', 'voltageMax']) input[name] = n(name)
  for (const name of ['velocityElectron', 'velocityHole']) if (String(values[name]).trim() !== '') input[name] = n(name)
  for(const carrier of ['electron','hole'])for(const[key,suffix]of [['A','A'],['Ecrit','Ecrit'],['exponent','Exponent']])if(key==='exponent'?input[carrier][key]<=0:input[carrier][key]<0)throw fieldError('계수 A·Ecrit는 0 이상, 전계 지수는 0 초과여야 합니다.',[carrier+suffix]);
  if(input.width<=0)throw fieldError('소자 폭은 0 초과여야 합니다.',['width']);
  if(input.fieldMin<0||input.fieldMax<=input.fieldMin)throw fieldError('전계 최댓값은 최솟값보다 커야 하며 최솟값은 0 이상이어야 합니다.',['fieldMin','fieldMax']);
  if(input.voltageMin<0||input.voltageMax<=input.voltageMin)throw fieldError('전압 최댓값은 최솟값보다 커야 하며 최솟값은 0 이상이어야 합니다.',['voltageMin','voltageMax']);
  if(input.probeField<0)throw fieldError('상세 전계는 0 이상이어야 합니다.',['probeField']);
  if(!Number.isInteger(input.points)||input.points<2||input.points>2001)throw fieldError('계산 지점 수는 2–2001 정수여야 합니다.',['points']);
  for(const key of ['velocityElectron','velocityHole'])if(input[key]!==undefined&&input[key]<=0)throw fieldError('입력한 드리프트 속도는 0 초과여야 합니다.',[key]);
  return input
}
function renderMetrics() {
  const container = $('#metrics'); container.replaceChildren()
  if(result?.model==='paper_figure'){
    for(const series of result.series){const metric=document.createElement('div');metric.className='metric';const label=document.createElement('div');label.className='metric-label';const first=series.rows.find(p=>Number.isFinite(p.y));label.textContent=`${series.label} · x=${number(first?.x)}`;const value=document.createElement('div');value.className='metric-value';value.textContent=number(first?.y);metric.append(label,value);container.append(metric)}return
  }
  for (const [key, label, unit] of metricDefinitions) {
    const metric = document.createElement('div'); metric.className = 'metric'
    const title = document.createElement('div'); title.className = 'metric-label'; title.textContent = label
    const value = document.createElement('div'); value.className = 'metric-value'; value.append(number(result?.probe?.[key]))
    if (unit) { const u = document.createElement('span'); u.textContent = unit; value.append(u) }
    metric.append(title, value); container.append(metric)
  }
}
function renderTrace() {
  const container = $('#trace'); container.replaceChildren()
  for (const [index, item] of (result.trace ?? []).entries()) {
    const step = document.createElement('article'); step.className = 'trace-step'
    const label = document.createElement('div'); label.className = 'trace-label'
    const n = document.createElement('span'); n.className = 'trace-number'; n.textContent = String(index + 1).padStart(2, '0'); label.append(n, item.label ?? '')
    const formula = document.createElement('div'); formula.className = 'trace-formula'; formula.textContent = item.formula ?? ''
    const substitution = document.createElement('div'); substitution.className = 'trace-substitution'; substitution.textContent = item.substitution ?? ''
    const answer = document.createElement('div'); answer.className = 'trace-answer'; answer.append(typeof item.value === 'string' ? item.value : number(item.value))
    const unit = document.createElement('small'); unit.textContent = item.unit ?? ''; answer.append(unit)
    step.append(label, formula, substitution, answer); container.append(step)
  }
}
const NS = 'http://www.w3.org/2000/svg'
function svgNode(name, attributes = {}, text = '') { const node = document.createElementNS(NS, name); for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value); if (text) node.textContent = text; return node }
function renderChart() {
  if(result?.model==='paper_figure'){
    $('#chart-panel').setAttribute('aria-labelledby',`tab-${activeTab}`)
    $('#chart-title').textContent=result.plot.title;$('#chart-description').textContent=`${result.plot.xLabel} → ${result.plot.yLabel}${result.plot.logX?' · 가로 로그':''}${result.plot.logY?' · 세로 로그':''}`;
    $('#legend-electron').closest('.chart-legend').hidden=true;paintFigure($('#chart'),result.plot,result.series);return
  }
  $('#chart').classList.remove('native-chart-view');$('#legend-electron').closest('.chart-legend').hidden=false
  const settings = {
    coefficients: { title: '전계에 따른 이온화 계수', description: 'α(E), β(E) · 로그 세로축', rows: result?.coefficients, x: 'field', y: ['alpha', 'beta'], xlabel: '전계 E [V/m]', ylabel: '이온화 계수 [m⁻¹]', legends: ['전자 α', '정공 β'], log: true },
    gain: { title: '전압에 따른 평균 증배율', description: '순수 전자·정공 주입 · E = V/W', rows: result?.voltage, x: 'voltage', y: ['Me', 'Mh'], xlabel: '전압 크기 |V| [V]', ylabel: '평균 증배율 M', legends: ['전자 주입 Mₑ', '정공 주입 Mₕ'], log: false },
    noise: { title: '증배율에 따른 초과잡음', description: '국소 모델 · 주입 조건별 F(M)', rows: result?.voltage, xs: ['Me', 'Mh'], y: ['Fe', 'Fh'], xlabel: '평균 증배율 M', ylabel: '초과잡음 계수 F', legends: ['전자 주입 Fₑ', '정공 주입 Fₕ'], log: false }
  }[activeTab]
  $('#chart-title').textContent = settings.title; $('#chart-description').textContent = settings.description
  $('#legend-electron').textContent = settings.legends[0]; $('#legend-hole').textContent = settings.legends[1]
  $('#chart-panel').setAttribute('aria-labelledby', `tab-${activeTab}`)
  if (!result) return
  const datasets = settings.y.map((key, index) => (settings.rows ?? []).map(row => ({ x: row[settings.xs?.[index] ?? settings.x], y: row[key] })))
  if(result.presentation?.manualPlot&&result.presentation.tab===activeTab){paintFigure($('#chart'),result.presentation.manualPlot,datasets.map((rows,i)=>({label:settings.legends[i],rows})));return;}
  const valid = point => Number.isFinite(point.x) && Number.isFinite(point.y) && (!settings.log || point.y > 0)
  const all = datasets.flat().filter(valid)
  const container = $('#chart'); container.replaceChildren()
  if (!all.length) { const message = document.createElement('div'); message.className = 'empty-chart'; message.textContent = '이 범위에 표시할 유효한 계산값이 없습니다.'; container.append(message); return }
  const width = 700, height = 340, margin = { left: 82, right: 23, top: 51, bottom: 62 }
  let xmin = Math.min(...all.map(p => p.x)), xmax = Math.max(...all.map(p => p.x))
  let ymin = Math.min(...all.map(p => settings.log ? Math.log10(p.y) : p.y)), ymax = Math.max(...all.map(p => settings.log ? Math.log10(p.y) : p.y))
  if (xmin === xmax) { xmin -= Math.max(Math.abs(xmin) * .1, .1); xmax += Math.max(Math.abs(xmax) * .1, .1) }
  if (ymin === ymax) { ymin -= .1; ymax += .1 }
  const padding = (ymax - ymin) * .08; ymin -= padding; ymax += padding
  if (!settings.log && ymin > 0) ymin = Math.max(0, ymin)
  const X = x => margin.left + (x - xmin) / (xmax - xmin) * (width - margin.left - margin.right)
  const Y = y => height - margin.bottom - ((settings.log ? Math.log10(y) : y) - ymin) / (ymax - ymin) * (height - margin.top - margin.bottom)
  const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `${settings.title}. ${settings.xlabel}, ${settings.ylabel}`, xmlns: NS })
  svg.append(svgNode('rect', { width, height, fill: '#fffefa' }))
  const common = { fill: '#7e8e80', 'font-size': 11, 'font-family': 'Segoe UI, sans-serif' }
  svg.append(svgNode('text', { ...common, x: margin.left, y: 17, fill: '#345c47', 'font-weight': 600, 'font-size': 12 }, settings.title))
  settings.legends.forEach((legend, index) => { const x = margin.left + index * 150; svg.append(svgNode('line', { x1: x, x2: x + 20, y1: 34, y2: 34, stroke: ['#176c5e', '#bc793c'][index], 'stroke-width': 2.5 })); svg.append(svgNode('text', { ...common, x: x + 27, y: 38 }, legend)) })
  for (let i = 0; i <= 5; i++) {
    const x = xmin + (xmax - xmin) * i / 5, y = ymin + (ymax - ymin) * i / 5, px = X(x), py = Y(settings.log ? 10 ** y : y)
    svg.append(svgNode('line', { x1: margin.left, x2: width - margin.right, y1: py, y2: py, stroke: '#e7ece2', 'stroke-width': .8 }))
    svg.append(svgNode('text', { ...common, x: margin.left - 10, y: py + 4, 'text-anchor': 'end' }, tick(settings.log ? 10 ** y : y)))
    svg.append(svgNode('text', { ...common, x: px, y: height - margin.bottom + 22, 'text-anchor': 'middle' }, tick(x)))
  }
  svg.append(svgNode('line', { x1: margin.left, x2: margin.left, y1: margin.top, y2: height - margin.bottom, stroke: '#b5c3b2' }))
  svg.append(svgNode('line', { x1: margin.left, x2: width - margin.right, y1: height - margin.bottom, y2: height - margin.bottom, stroke: '#b5c3b2' }))
  svg.append(svgNode('text', { ...common, x: (width + margin.left - margin.right) / 2, y: height - 12, 'text-anchor': 'middle', fill: '#536d58' }, settings.xlabel))
  svg.append(svgNode('text', { ...common, x: 17, y: (height - margin.bottom + margin.top) / 2, 'text-anchor': 'middle', transform: `rotate(-90 17 ${(height - margin.bottom + margin.top) / 2})`, fill: '#536d58' }, settings.ylabel))
  datasets.forEach((points, index) => {
    let d = '', connected = false
    points.forEach(point => { if (!valid(point)) { connected = false; return } d += `${connected ? ' L' : ' M'}${X(point.x).toFixed(3)},${Y(point.y).toFixed(3)}`; connected = true })
    svg.append(svgNode('path', { d, fill: 'none', stroke: ['#176c5e', '#bc793c'][index], 'stroke-width': 2.5, 'stroke-linejoin': 'round' }))
    const point = points.filter(valid).at(-1); if (point) svg.append(svgNode('circle', { cx: X(point.x), cy: Y(point.y), r: 3, fill: ['#176c5e', '#bc793c'][index] }))
  })
  container.append(svg)
}
function renderResult() {
  renderMetrics(); renderChart(); renderTrace()
  $('#probe-label').textContent = result.model==='paper_figure'?'각 곡선의 첫 표시점 · 단위는 그래프 축 참조':`E* = ${number(result.probe?.field ?? result.input?.probeField)} V/m`
  const container = $('#assumptions'); container.replaceChildren()
  const conditions = [...(result.assumptions ?? [])]
  const invalid = (result.voltage ?? []).filter(row => row.status && !['ok', 'finite', 'converged'].includes(row.status))
  if (invalid.length) conditions.push(`${invalid.length}개 전압 지점이 정상 유한 증배 범위 밖입니다. 해당 결과는 그래프에서 연결하지 않습니다.`)
  if (result.probe?.status && !['ok', 'finite', 'converged'].includes(result.probe.status)) conditions.push(`상세 전계 계산 상태: ${result.probe.status}`)
  const underflow=(result.coefficients??[]).filter(row=>row.coefficientUnderflow).length
  if(underflow) conditions.push(`${underflow}개 전계 지점에서 계수가 부동소수점 표현 범위보다 작습니다. CSV의 coefficientUnderflow 표시를 확인하세요.`)
  for (const condition of conditions) { const node = document.createElement('li'); node.textContent = typeof condition === 'string' ? condition : JSON.stringify(condition); container.append(node) }
  for (const id of ['save-svg', 'save-csv', 'save-json']) $(`#${id}`).disabled = false
}
form.addEventListener('input', () => { inputRevision++; showError(''); if (result) setStatus('입력 변경 · 재실행 필요', 'stale'); $('#input-note').textContent = '필수 값을 직접 입력하세요. 모든 입력 단위는 SI입니다.'; $('#input-note').classList.remove('demo-note');if(loadedPaperInfo)renderPaperExampleInfo(paperInfo,loadedPaperInfo,{modified:true}) })
form.addEventListener('submit', async event => {
  event.preventDefault(); if (isRunning) return
  showError('')
  try {
    const input = readInput();const manualPlot=!localFigures.current&&localFigures.manualAxes.checked?localFigures.plot.read():null,plotTab=activeTab; const revision = inputRevision; isRunning = true; $('#run').disabled = true; setStatus('계산 중…')
    const response = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
    const payload = await response.json()
    if (!response.ok) throw Error(typeof payload.error === 'string' ? payload.error : payload.message ?? '계산 요청에 실패했습니다.')
    result = payload;if(manualPlot)result.presentation={manualPlot,tab:plotTab}; renderResult(); setStatus(revision === inputRevision ? '계산 완료' : '입력 변경 · 재실행 필요', revision === inputRevision ? 'ready' : 'stale')
  } catch (error) { inputErrors.show(error); setStatus('계산 실패', 'failed') }
  finally { isRunning = false; $('#run').disabled = false }
})
let localPicker;
function configurationChanged(item){
  inputErrors.clear();showError('');loadedPaperInfo=null;showFigureSource(paperInfo,item);inputRevision++;result=null;renderMetrics();$('#chart').replaceChildren();$('#trace').replaceChildren();
  const kind=localFigures.current?.kind;activeTab=kind==='noise'?'noise':['electron_gain','uniform_gain'].includes(kind)?'gain':'coefficients';
  for(const tab of document.querySelectorAll('[data-tab]')){tab.disabled=Boolean(localFigures.current)&&tab.dataset.tab!==activeTab;tab.setAttribute('aria-selected',String(tab.dataset.tab===activeTab));tab.tabIndex=tab.dataset.tab===activeTab?0:-1;}
  $('#chart-title').textContent=item?.input.plot.title??'전계에 따른 이온화 계수';$('#chart-description').textContent=item?`${item.input.plot.xLabel} → ${item.input.plot.yLabel}`:'α(E), β(E) · 로그 세로축';$('#input-note').textContent=item?'원문 파라미터·그래프 종류·축 설정을 채웠습니다. 아래 계산 실행을 누르세요.':'필수 값을 직접 입력하세요. 모든 입력 단위는 SI입니다.';setStatus('입력 변경 · 계산 실행 대기','stale');
  for(const id of ['save-svg','save-csv','save-json'])$('#'+id).disabled=true
}
localPicker=mountFigurePicker($('#demo'),'local',item=>{if(item)localFigures.load(item);configurationChanged(item)});
localFigures.onChange=()=>{localPicker.select.value='';configurationChanged(null);$('#input-note').textContent='직접 구성한 계산입니다. 해당 설정의 필수 입력과 그래프 범위를 지정하세요.';};
localFigures.onError=message=>inputErrors.show(fieldError(message,['local-curve-count']));
localFigures.onGraphChange=()=>{inputRevision++;if(result)setStatus('그래프 설정 변경 · 재실행 필요','stale');};
const tabs = [...document.querySelectorAll('[data-tab]')]
function selectTab(button) { if(button.disabled)return;activeTab = button.dataset.tab; for (const tab of tabs) { tab.setAttribute('aria-selected', String(tab === button)); tab.tabIndex = tab === button ? 0 : -1 } renderChart() }
tabs.forEach((button, index) => { button.addEventListener('click', () => selectTab(button)); button.addEventListener('keydown', event => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length; selectTab(tabs[next]); tabs[next].focus() }) })
function download(name, content, type) { const url = URL.createObjectURL(new Blob([content], { type })); const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
$('#save-json').addEventListener('click', () => { if (result) download('qd-simulation-run.json', JSON.stringify(result, null, 2), 'application/json') })
const csvCell = value => { const text = value == null ? '' : String(value); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text }
$('#save-csv').addEventListener('click', () => { if (!result) return;if(result.model==='paper_figure'){const rows=result.series.flatMap(s=>s.rows.map(r=>({series:s.label,...r})));download('qd-figure-results.csv','series,x,y\r\n'+rows.map(r=>[r.series,r.x,r.y].map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');return;} const sections = [['coefficients_SI', result.coefficients], ['voltage_SI', result.voltage], ['probe_SI', [result.probe]]]; const chunks = sections.map(([title, rows]) => { if (!rows?.length) return ''; const keys = [...new Set(rows.flatMap(row => Object.keys(row)))]; return `${title}\r\n${keys.join(',')}\r\n${rows.map(row => keys.map(key => csvCell(row[key])).join(',')).join('\r\n')}` }); download('qd-simulation-results.csv', '\ufeff' + chunks.join('\r\n\r\n'), 'text/csv;charset=utf-8') })
$('#save-svg').addEventListener('click', () => { if(result?.model==='paper_figure'||result?.presentation?.manualPlot&&result.presentation.tab===activeTab){download('qd-figure.svg',figureSvg($('#chart')),'image/svg+xml;charset=utf-8');return;}const svg = $('#chart svg'); if (svg) download(`qd-${activeTab}.svg`, '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg), 'image/svg+xml;charset=utf-8') })
renderMetrics()
