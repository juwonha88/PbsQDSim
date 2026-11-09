// New implementation. Scientific contracts are recorded in research/equations.md.
export const VERSION = 'fresh-0.1.0';
export function finite(value, name, min = 0, inclusive = true) {
  if (typeof value !== 'number' || !Number.isFinite(value) || (inclusive ? value < min : value <= min)) {
    throw new Error(`${name}: 유한한 ${inclusive ? min + ' 이상' : min + ' 초과'} 숫자가 필요합니다.`);
  }
  return value;
}
export function coefficientParameters(p, label) {
  if (!p || typeof p !== 'object') throw new Error(`${label}: A, Ecrit, exponent를 모두 입력하세요.`);
  return {A: finite(p.A, `${label}.A`), Ecrit: finite(p.Ecrit, `${label}.Ecrit`), exponent: finite(p.exponent, `${label}.exponent`, 0, false)};
}
export function coefficient(field, p) {
  finite(field, 'E');
  // E=0,Ecrit=0 is indeterminate rather than an implicit arbitrary assignment.
  if (field === 0) {
    if (p.Ecrit === 0 && p.A !== 0) throw new Error('E=0, Ecrit=0의 계수는 정의되지 않습니다.');
    return 0;
  }
  return p.A * Math.exp(-Math.pow(p.Ecrit / field, p.exponent));
}
function exprel(x) {
  if (Math.abs(x) < 1e-5) return 1 + x / 2 + x*x / 6 + x*x*x / 24 + x**4 / 120;
  return Math.expm1(x) / x;
}
// Review Eqs.(13a,b): gain-pair form avoids overflowing beta/alpha.
export function noiseFromGains(Me,Mh) {
  finite(Me,'Me',1);finite(Mh,'Mh',1);
  return {Fe:2-1/Me+(Mh-1)*((Me-1)/Me),Fh:2-1/Mh+(Me-1)*((Mh-1)/Mh)};
}
export function multiplication(alpha, beta, width) {
  finite(alpha, 'alpha'); finite(beta, 'beta'); finite(width, 'W', 0, false);
  const x = alpha * width, y = beta * width, d = x - y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return {Me:null,Mh:null,Fe:null,Fh:null,status:'numeric_overflow'};
  let Me, Mh;
  if (alpha === 0) { Me = 1; Mh = Math.exp(y); }
  else if (beta === 0) { Me = Math.exp(x); Mh = 1; }
  else if (Math.abs(d) < 1e-5) {
    const denominator = 1 - y * exprel(d);
    if (denominator <= 0) return {Me:null,Mh:null,Fe:null,Fh:null,status:'breakdown'};
    Me = Math.exp(d) / denominator; Mh = 1 / denominator;
  } else if (d > 0) {
    const denominator = x * Math.exp(-d) - y;
    if (denominator <= 0) return {Me:null,Mh:null,Fe:null,Fh:null,status:'breakdown'};
    Me = d / denominator; Mh = Me * Math.exp(-d);
  } else {
    const denominator = x - y * Math.exp(d);
    if (denominator >= 0) return {Me:null,Mh:null,Fe:null,Fh:null,status:'breakdown'};
    Mh = d / denominator; Me = Mh * Math.exp(d);
  }
  if (![Me,Mh].every(Number.isFinite)) return {Me:null,Mh:null,Fe:null,Fh:null,status:'numeric_overflow'};
  // k=(Mh-1)/(Me-1). This removes a potentially overflowing beta/alpha.
  const {Fe,Fh} = noiseFromGains(Me,Mh);
  if (![Fe,Fh].every(Number.isFinite)) return {Me,Mh,Fe:null,Fh:null,status:'noise_numeric_overflow'};
  return {Me,Mh,Fe,Fh,status:'ok'};
}
export function grid(min,max,n) {
  finite(min,'range.min'); finite(max,'range.max');
  if (max <= min) throw new Error('범위 최댓값은 최솟값보다 커야 합니다.');
  if (!Number.isInteger(n) || n < 2 || n > 2001) throw new Error('points: 2–2001 사이 정수가 필요합니다.');
  return Array.from({length:n},(_,i)=>min+(max-min)*i/(n-1));
}
function optionalVelocity(v,name) {
  if (v === undefined || v === null || v === '') return null;
  return finite(v,name,0,false);
}
export function runLocal(input) {
  if (!input || input.model !== 'local') throw new Error('model은 local이어야 합니다.');
  const electron=coefficientParameters(input.electron,'electron'),hole=coefficientParameters(input.hole,'hole');
  const width=finite(input.width,'W',0,false), probeField=finite(input.probeField,'probeField');
  const ve=optionalVelocity(input.velocityElectron,'velocityElectron'),vh=optionalVelocity(input.velocityHole,'velocityHole');
  const at = field => {
    const alpha=coefficient(field,electron), beta=coefficient(field,hole);
    const ratio=alpha>0?beta/alpha:null;
    return {field,alpha,beta,k:Number.isFinite(ratio)?ratio:null,...multiplication(alpha,beta,width),coefficientUnderflow:field>0&&((electron.A>0&&alpha===0)||(hole.A>0&&beta===0))};
  };
  const coefficients=grid(input.fieldMin,input.fieldMax,input.points).map(at);
  const voltage=grid(input.voltageMin,input.voltageMax,input.points).map(voltage=>({voltage,...at(voltage/width)}));
  const probe={...at(probeField),transitElectron:ve===null?null:width/ve,transitHole:vh===null?null:width/vh};
  const f = n => Number.isFinite(n) ? n.toExponential(7) : String(n);
  const trace=[];
  for (const [p,symbol,label] of [[electron,'α','전자'],[hole,'β','정공']]) {
    const ratio=probeField===0?null:p.Ecrit/probeField;
    const power=ratio===null?null:ratio**p.exponent;
    trace.push({label:`${label} 전계 비율`,formula:'r = Ecrit / E',substitution:`${f(p.Ecrit)} / ${f(probeField)}`,value:ratio,unit:'1'});
    trace.push({label:`${label} 전계 지수 적용`,formula:'u = r^m',substitution:ratio===null?'E=0: 양의 Ecrit에 대한 극한':`(${f(ratio)}) ^ ${p.exponent}`,value:power,unit:'1'});
    trace.push({label:`${label} 이온화 계수`,formula:`${symbol}(E) = A exp[−(Ecrit/E)^m]`,substitution:power===null?'E→0+ 극한':`${f(p.A)} × exp(−${f(power)})`,value:label==='전자'?probe.alpha:probe.beta,unit:'m⁻¹'});
  }
  trace.push({label:'계수비',formula:'k = β / α',substitution:`${f(probe.beta)} / ${f(probe.alpha)}`,value:probe.k,unit:'1'});
  trace.push({label:'증배 영역의 전압',formula:'Vmult = E × W',substitution:`${f(probeField)} × ${f(width)}`,value:probeField*width,unit:'V'});
  const d=(probe.alpha-probe.beta)*width;
  trace.push({label:'무차원 증배 지수',formula:'δ = (α−β)W',substitution:`(${f(probe.alpha)} − ${f(probe.beta)}) × ${f(width)}`,value:d,unit:'1'});
  const equal=probe.alpha===probe.beta;
  trace.push({label:'전자 주입 증배',formula:equal?'Me = 1 / (1−αW)':probe.alpha===0?'Me = 1 (α=0 극한)':probe.beta===0?'Me = exp(αW) (β=0 극한)':'Me = (α−β) / [α exp(−δ)−β]',substitution:equal?`1 / (1 − ${f(probe.alpha)} × ${f(width)})`:`α=${f(probe.alpha)}, β=${f(probe.beta)}, δ=${f(d)}`,value:probe.Me,unit:'1'});
  trace.push({label:'정공 주입 증배',formula:probe.beta===0?'Mh = 1 (β=0 극한)':probe.alpha===0?'Mh = exp(βW) (α=0 극한)':'Mh = Me exp(−δ)',substitution:`Me=${f(probe.Me)}, δ=${f(d)}`,value:probe.Mh,unit:'1'});
  trace.push({label:'전자 주입 초과잡음',formula:probe.alpha===0?'Fe = 1 (α=0 극한)':'Fe = k Me + (1−k)(2−1/Me)',substitution:`Me=${f(probe.Me)}, Mh=${f(probe.Mh)}; 안정 평가: 2−1/Me+(Mh−1)(Me−1)/Me`,value:probe.Fe,unit:'1'});
  trace.push({label:'정공 주입 초과잡음',formula:probe.beta===0?'Fh = 1 (β=0 극한)':'Fh = (α/β) Mh + (1−α/β)(2−1/Mh)',substitution:`Me=${f(probe.Me)}, Mh=${f(probe.Mh)}; 안정 평가: 2−1/Mh+(Me−1)(Mh−1)/Mh`,value:probe.Fh,unit:'1'});
  for (const [v,name,value] of [[ve,'전자',probe.transitElectron],[vh,'정공',probe.transitHole]]) if(v!==null) trace.push({label:`${name} 통과시간`,formula:'ttr = W / v',substitution:`${f(width)} / ${f(v)}`,value,unit:'s'});
  return {version:VERSION,model:'local',input:structuredClone(input),coefficients,voltage,probe,trace,assumptions:[
    '균일 전계·국소 이온화·순수 전자 또는 순수 정공 주입·정상 증배. 공간전하 및 dead space는 포함하지 않습니다.',
    'V는 증배 영역 양단 전위차의 크기입니다. 실제 단자 전압에서 접촉·내장전위 강하를 자동 추정하지 않습니다.',
    'A, Ecrit, 전계 지수는 사용자가 지정합니다. GaN/InAs 상수를 PbS 재료 상수로 자동 적용하지 않습니다.',
    'k는 β/α로 계산합니다. 전계 지수 m은 유효질량이 아닙니다. 전자/정공의 지수를 각각 유지합니다.',
    'F는 국소 McIntyre 모형의 초과잡음입니다. 일반 광전도·트랩 이득의 잡음 예측이 아닙니다.',
    '통과시간은 입력한 드리프트 속도의 W/v입니다. 광응답 파형·대역폭 예측이 아닙니다.',
    'breakdown 구간은 유한 정상 증배를 계산할 수 없으므로 그래프와 표에서 미정 값으로 표시합니다.',
    '극단적 전계에서 exp underflow가 발생한 지점은 coefficientUnderflow로 기록합니다. k가 정의되지 않거나 표현 범위를 넘으면 null입니다.'
  ]};
}
