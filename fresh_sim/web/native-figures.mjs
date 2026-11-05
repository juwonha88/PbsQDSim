// Presets bind to the existing three workspaces; no independent calculator UI.
import {chart} from './figure-chart.mjs';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
let registry;
export function getFigureCatalog(){return registry??=fetch('/api/paper-figures').then(async r=>{if(!r.ok)throw Error('Figure 목록을 불러오지 못했습니다.');return r.json();}).catch(e=>{registry=null;throw e;});}
export function sectionForFigure(item){return !item.available?null:item.input.model!=='paper_figure'?'advanced':item.input.kind==='path'?'path':item.input.kind==='gain_from_field'?'advanced':'local';}
export function mountFigurePicker(button,section,onSelect,{handleClick=true}={}){
 const box=el('div');box.className='native-figure-picker';box.hidden=true;
 const label=el('label','논문 · Figure · 그래프 종류'),select=el('select'),hint=el('p','선택하면 현재 입력과 그래프 설정만 채워집니다. 아래 계산 실행을 눌러주세요.');hint.className='hint';label.append(select);box.append(label,hint);button.parentElement.after(box);
 const blank=el('option','직접 입력 / Figure 선택');blank.value='';select.append(blank);button.textContent='논문 Figure 목록';button.disabled=true;let entries=[];
 const toggle=()=>{box.hidden=!box.hidden;if(!box.hidden)select.focus();};if(handleClick)button.addEventListener('click',toggle);
 select.addEventListener('change',()=>onSelect(entries.find(e=>e.id===select.value)??null));
 const ready=getFigureCatalog().then(all=>{entries=all.filter(e=>sectionForFigure(e)===section);for(const e of entries){const o=el('option',e.title);o.value=e.id;select.append(o);}button.disabled=false;return entries;}).catch(e=>{hint.textContent=e.message;button.disabled=false;});
 return{select,box,toggle,ready};
}
export function showFigureSource(container,item){
 container.replaceChildren();container.hidden=!item;container.classList.add('paper-example-card');if(!item)return;
 container.append(el('h4',item.title),el('p',item.note),el('p','원문 입력을 현재 폼에 채웠습니다. 수정한 입력의 결과는 원문 조건과 다를 수 있습니다.'));
 const d=el('details'),summary=el('summary','원문 Figure 보기'),img=el('img');img.src='/api/paper-figure-source/'+encodeURIComponent(item.id);img.alt=item.title;img.className='native-source-image';d.append(summary,img);container.append(d);
}
export function createPlotControls(form){
 const host=el('fieldset');host.className='native-plot-settings';host.hidden=true;host.append(el('legend','그래프 세부 설정 · Figure 선택 시 자동 설정'));
 const fields={};
 for(const [key,label,type]of [['title','그래프 이름','text'],['xLabel','가로축 · 단위','text'],['yLabel','세로축 · 단위','text'],['xMin','가로축 최솟값','number'],['xMax','가로축 최댓값','number'],['yMin','세로축 최솟값','number'],['yMax','세로축 최댓값','number'],['logX','가로축 로그','checkbox'],['logY','세로축 로그','checkbox']]){
  const l=el('label',label),input=el('input');input.type=type;input.name='figurePlot.'+key;if(type==='number')input.step='any';l.append(input);host.append(l);fields[key]=input;
 }
 const run=form.querySelector('.run-area');if(run)run.before(host);else form.append(host);let original={};
 return{host,fields,set(plot){original=structuredClone(plot);host.hidden=false;for(const [k,n]of Object.entries(fields)){n.disabled=false;if(n.type==='checkbox')n.checked=Boolean(plot[k]);else n.value=plot[k]??'';}},hide(){host.hidden=true;for(const n of Object.values(fields))n.disabled=true;},read(){const p={...original};for(const [k,n]of Object.entries(fields)){p[k]=n.type==='checkbox'?n.checked:n.type==='number'?(n.value.trim()===''?NaN:Number(n.value)):n.value;}if(!['xMin','xMax','yMin','yMax'].every(k=>Number.isFinite(p[k]))||p.xMax<=p.xMin||p.yMax<=p.yMin||p.logX&&p.xMin<=0||p.logY&&p.yMin<=0)throw Error('그래프 범위와 로그축의 양수 조건을 확인하세요.');return p;}};
}
const plots=new WeakMap();
export function paintFigure(container,plot,series){
 const prev=plots.get(container);if(prev)URL.revokeObjectURL(prev.url);
 const text=chart({...plot,series}),url=URL.createObjectURL(new Blob([text],{type:'image/svg+xml'})),image=el('img');image.src=url;image.alt=plot.title;image.className='native-figure-chart';container.classList.add('native-chart-view');container.replaceChildren(image);plots.set(container,{text,url});return text;
}
export function figureSvg(container){return plots.get(container)?.text??null;}
function atPath(object,path){return path.reduce((at,k)=>at[k],object);}
function setPath(object,path,value){const at=path.slice(0,-1).reduce((at,k)=>at[k],object);at[path.at(-1)]=value;}
export function localFigureBindings(input){
 const bindings=[],add=(path,name,label)=>bindings.push({path,name,label,value:atPath(input,path)});
 if(input.branches)input.branches.forEach((b,i)=>bindings.push({path:['branches',i,'name'],name:`figure.name.${i}`,label:`곡선 ${i+1} 이름`,value:b.name,type:'text'}));
 add(['points'],'points','계산 지점 수');
 for(const key of ['fieldScale','inverseFieldScale','coefficientScale'])if(key in input)add([key],'figure.'+key,key+' · 표시 단위 환산 배율');
 if('subtractOne'in input)bindings.push({path:['subtractOne'],name:'figure.subtractOne',label:'세로값에서 1 빼기 (M−1)',value:input.subtractOne,type:'checkbox'});
 if('illumination'in input)bindings.push({path:['illumination'],name:'figure.illumination',label:'빛 입사 방향',value:input.illumination,type:'select',options:[['electron_side','전자 유입 경계'],['hole_side','정공 유입 경계']]});
 if(['coefficients','electron_gain','uniform_gain'].includes(input.kind))for(const k of ['fieldMin','fieldMax'])add([k],k,k==='fieldMin'?'전계 최솟값 [V/m]':'전계 최댓값 [V/m]');
 if(input.kind==='uniform_gain'){
  input.branches.forEach((b,i)=>{
   for(const carrier of ['electron','hole'])for(const [key,suffix]of [['A','A'],['Ecrit','Ecrit'],['exponent','Exponent']])add(['branches',i,carrier,key],i===0?carrier+suffix:`figure.${i}.${carrier}.${key}`,b.name+' '+carrier+' '+key+(key==='A'?' [m⁻¹]':key==='Ecrit'?' [V/m]':''));
   add(['branches',i,'widthM'],i===0?'width':`figure.width.${i}`,b.name+' 증배 폭 [m]');
  });
  if(input.injection==='mixed')add(['absorption'],'figure.absorption','흡수 계수 gamma [m⁻¹] · electron_side 조명');
 }
 if(input.kind==='coefficients')input.branches.forEach((b,i)=>{
  for(const [key,suffix,label]of [['A','A','A [m⁻¹]'],['Ecrit','Ecrit','특성 전계 [V/m]'],['exponent','Exponent','전계 지수']])add(['branches',i,'parameters',key],i<2?(i===0?'electron':'hole')+suffix:`figure.branch.${i}.${key}`,b.name+' · '+label);
 });
 if(input.kind==='electron_gain'){
  for(const [key,suffix]of [['A','A'],['Ecrit','Ecrit'],['exponent','Exponent']])add(['electron',key],'electron'+suffix,'전자 '+key);
  input.branches.forEach((b,i)=>add(['branches',i,'widthM'],i===0?'width':`figure.width.${i}`,b.name+' · 증배 폭 [m]'));
 }
 if(input.kind==='noise'){
  add(['gainMin'],'figure.gainMin','증배율 M 최솟값');add(['gainMax'],'figure.gainMax','증배율 M 최댓값');input.branches.forEach((b,i)=>add(['branches',i,'k'],`figure.k.${i}`,b.name+' · k=β/α'));
 }
 return bindings;
}
export class LocalFigureForm{
 constructor(form){
  this.form=form;this.original=[...form.querySelectorAll('input')].map(n=>({n,required:n.required,disabled:n.disabled,hidden:n.hidden,label:n.closest('label'),labelHidden:n.closest('label')?.hidden??false}));
  this.coefficientGroup=form.elements.namedItem('electronA').closest('fieldset');this.geometryGroup=form.elements.namedItem('width').closest('fieldset');
  this.extra=el('fieldset');this.extra.className='native-extra-parameters';this.extra.hidden=true;form.prepend(this.extra);this.plot=createPlotControls(form);this.plot.hide();this.current=null;
  this.settings=el('fieldset');this.settings.append(el('legend','계산 설정 · 직접 입력과 Figure 공통'));const label=el('label','계산 종류');this.mode=el('select');this.mode.id='local-calculation-mode';
  for(const[value,text]of LOCAL_MODES){const o=el('option',text);o.value=value;this.mode.append(o);}this.mode.value='local';label.append(this.mode);this.settings.append(label);
  const countLabel=el('label','곡선 수 · 계수비는 전자/정공 쌍 수');this.count=el('input');this.count.id='local-curve-count';this.count.type='number';this.count.min='1';this.count.max='16';this.count.step='1';this.count.value='1';countLabel.append(this.count);this.settings.append(countLabel);this.countLabel=countLabel;countLabel.hidden=true;
  const hint=el('p','Figure는 아래 설정과 값만 채웁니다. 계산 종류와 곡선 수는 직접 선택할 수 있습니다. 물리 파라미터는 빈칸으로 시작하며 기존 값이 있으면 유지합니다.');hint.className='hint';this.settings.append(hint);form.prepend(this.settings);
  this.manualAxes=el('input');this.manualAxes.type='checkbox';this.manualAxes.id='local-custom-axes';this.axisLabel=el('label','그래프 축 범위 직접 지정 · 현재 결과 탭에 적용');this.axisLabel.append(this.manualAxes);this.settings.append(this.axisLabel);this.manualAxes.addEventListener('change',()=>{if(this.manualAxes.checked)this.plot.set(this.savedManualPlot??{title:'직접 지정 그래프',xLabel:'가로축 · 단위 포함',yLabel:'세로축 · 단위 포함',xMin:'',xMax:'',yMin:'',yMax:'',logX:false,logY:false});else{this.savedManualPlot={};for(const[k,n]of Object.entries(this.plot.fields))this.savedManualPlot[k]=n.type==='checkbox'?n.checked:n.value;this.plot.hide();}this.onGraphChange?.();});
  this.mode.addEventListener('change',()=>{this.switchMode(this.mode.value);this.onChange?.();});
  this.count.disabled=true;this.count.addEventListener('change',()=>{try{const count=Number(this.count.value),mode=localMode(this.current);if(!Number.isInteger(count)||count<1||count>(mode==='ratio'?8:16))throw Error('곡선 수: 1–16, 계수비 쌍은 1–8 범위의 정수가 필요합니다.');const draft=this.draft(),fresh=localInputTemplate(mode,count);fresh.branches=fresh.branches.map((b,i)=>draft.branches[i]??b);for(const key of Object.keys(draft))if(key!=='branches')fresh[key]=draft[key];this.load({input:fresh});this.onChange?.();}catch(e){this.count.setCustomValidity?.(e.message);this.onError?.(e.message);}});
 }
 draft(){if(!this.current)return null;const input=structuredClone(this.current);for(const b of this.bindings){const n=this.form.elements.namedItem(b.name);setPath(input,b.path,b.type==='checkbox'?n.checked:['text','select'].includes(b.type)?n.value:n.value.trim()===''?'':Number(n.value));}for(const[k,n]of Object.entries(this.plot.fields))input.plot[k]=n.type==='checkbox'?n.checked:n.type==='number'?(n.value.trim()===''?'':Number(n.value)):n.value;return input;}
 switchMode(mode){if(mode==='local'){this.reset();return;}const prior=this.draft();this.drafts??=new Map();if(prior)this.drafts.set(localMode(prior),prior);const input=this.drafts.get(mode)??localInputTemplate(mode);this.load({input});}
 restore(){for(const s of this.original){s.n.required=s.required;s.n.disabled=s.disabled;s.n.hidden=s.hidden;if(s.label)s.label.hidden=s.labelHidden;}this.coefficientGroup.hidden=false;this.geometryGroup.hidden=false;}
 load(item){
  if(!this.current)this.manual=new Map(this.original.map(s=>[s.n,s.n.value]));this.restore();this.current=structuredClone(item.input);this.bindings=localFigureBindings(this.current);this.extra.replaceChildren(el('legend','추가 파라미터 · 원문 조건'));let extras=0;
  const enabled=new Set(this.bindings.map(b=>b.name));
  for(const s of this.original){s.n.value='';s.n.disabled=!enabled.has(s.n.name);s.n.required=enabled.has(s.n.name);if(s.label)s.label.hidden=!enabled.has(s.n.name);}
  this.coefficientGroup.hidden=this.current.kind==='noise';this.geometryGroup.hidden=!['electron_gain','uniform_gain'].includes(this.current.kind);
  this.mode.value=localMode(this.current);this.countLabel.hidden=false;this.count.disabled=false;this.count.value=String(this.current.branches.length/(this.current.quantity==='ratio'?2:1));this.count.max=this.current.quantity==='ratio'?'8':'16';this.count.setCustomValidity?.('');
  this.axisLabel.hidden=true;this.manualAxes.checked=false;
  for(const b of this.bindings){let n=this.form.elements.namedItem(b.name);if(!n){const label=el('label',b.label);n=el(b.type==='select'?'select':'input');n.name=b.name;if(b.type!=='select'){n.type=b.type??'number';n.step='any';}n.required=b.type!=='checkbox';for(const[value,text]of b.options??[]){const o=el('option',text);o.value=value;n.append(o);}label.append(n);this.extra.append(label);extras++;}if(b.type==='checkbox')n.checked=Boolean(b.value);else n.value=b.value;}
  const headings=this.form.querySelector('.carrier-heading')?.querySelectorAll('span');if(headings?.length>=3){headings[1].textContent=this.current.kind==='coefficients'?this.current.branches[0]?.name??'첫 곡선':'전자 e';headings[2].textContent=this.current.kind==='coefficients'?this.current.branches[1]?.name??'둘째 곡선':'정공 h';}
  (['electron_gain','uniform_gain'].includes(this.current.kind)?this.geometryGroup:this.coefficientGroup).after(this.extra);this.extra.hidden=!extras;this.plot.set(this.current.plot);
 }
 reset(){if(this.current){this.drafts??=new Map();this.drafts.set(localMode(this.current),this.draft());}this.restore();if(this.manual)for(const [n,v]of this.manual)n.value=v;this.current=null;this.mode.value='local';this.axisLabel.hidden=false;this.manualAxes.checked=false;this.countLabel.hidden=true;this.count.disabled=true;this.count.setCustomValidity?.('');this.extra.replaceChildren();this.extra.hidden=true;this.plot.hide();const headings=this.form.querySelector('.carrier-heading')?.querySelectorAll('span');if(headings?.length>=3){headings[1].textContent='전자 e';headings[2].textContent='정공 h';}}
 read(){
  if(!this.current)return null;const input=structuredClone(this.current);
  for(const b of this.bindings){const n=this.form.elements.namedItem(b.name);if(b.type==='checkbox'){setPath(input,b.path,n.checked);continue;}if(!n||n.value.trim()==='')throw localValidationError(b.label+' 값을 확인하세요.',[b.name]);if(['text','select'].includes(b.type)){setPath(input,b.path,n.value.trim());}else{if(!Number.isFinite(Number(n.value)))throw localValidationError(b.label+' 값을 확인하세요.',[b.name]);setPath(input,b.path,Number(n.value));}}
  input.plot=this.plot.read();try{validateLocalConfiguration(input);}catch(error){if(error.paths)error.paths=error.paths.map(path=>{const key=Array.isArray(path)?path.join('.'):path;return this.bindings.find(b=>b.path.join('.')===key)?.name??(key==='branches'?'local-curve-count':key);});throw error;}return input;
 }
}
export const LOCAL_MODES=[['local','국소 소자 · 계수/증배/잡음'],['coefficients','이온화 계수 · 여러 곡선'],['ratio','전자·정공 계수비 k(E)'],['electron_gain','전자 증배 · β=0 근사'],['uniform_electron','균일장 증배 · 전자 주입'],['uniform_mixed','균일장 증배 · 혼합 주입'],['noise','국소 잡음 · 직접 k 지정']];
export function localMode(input){return !input?'local':input.kind==='coefficients'?(input.quantity==='ratio'?'ratio':'coefficients'):input.kind==='uniform_gain'?'uniform_'+input.injection:input.kind;}
export function localInputTemplate(mode,count=1){
 if(!LOCAL_MODES.some(([key])=>key===mode)||mode==='local')throw Error('직접 구성 가능한 계산 종류를 선택하세요.');
 if(!Number.isInteger(count)||count<1||count>(mode==='ratio'?8:16))throw Error('곡선 수 범위를 확인하세요.');
 const cp=()=>({A:'',Ecrit:'',exponent:''}),plot={title:'직접 입력 계산',xLabel:'전계 E [V/m]',yLabel:'계산 결과',xMin:'',xMax:'',yMin:'',yMax:'',logX:false,logY:false};
 const input={model:'paper_figure',kind:mode,points:401,plot};
 if(mode==='noise')return{...input,gainMin:'',gainMax:'',branches:Array.from({length:count},(_,i)=>({name:'잡음 곡선 '+(i+1),k:''})),plot:{...plot,xLabel:'증배율 M',yLabel:'초과잡음 F'}};
 Object.assign(input,{fieldMin:'',fieldMax:''});
 if(mode==='coefficients'||mode==='ratio')return{...input,kind:'coefficients',...(mode==='ratio'?{quantity:'ratio',fieldScale:1}:{inverseFieldScale:1,coefficientScale:1}),branches:Array.from({length:mode==='ratio'?2*count:count},(_,i)=>({name:mode==='ratio'?`시료 ${Math.floor(i/2)+1} ${i%2?'beta':'alpha'}`:`계수 곡선 ${i+1}`,parameters:cp()})),plot:{...plot,xLabel:mode==='ratio'?'전계 E [V/m]':'역전계 1/E [m/V]',yLabel:mode==='ratio'?'k=β/α':'이온화 계수 [m⁻¹]'}};
 if(mode==='electron_gain')return{...input,fieldScale:1,subtractOne:false,electron:cp(),branches:Array.from({length:count},(_,i)=>({name:'전자 증배 '+(i+1),widthM:''})),plot:{...plot,yLabel:'전자 증배율 M'}};
 return{...input,kind:'uniform_gain',injection:mode==='uniform_mixed'?'mixed':'electron',fieldScale:1,subtractOne:false,...(mode==='uniform_mixed'?{absorption:'',illumination:'electron_side'}:{}),branches:Array.from({length:count},(_,i)=>({name:'시료 '+(i+1),widthM:'',electron:cp(),hole:cp()})),plot:{...plot,yLabel:mode==='uniform_mixed'?'혼합 주입 Mmix':'전자 주입 Me'}};
}
function localValidationError(message,paths){const error=new Error(message);error.paths=paths;return error;}
export function validateLocalConfiguration(input){
 const number=(v,label,min=0,positive=false,path=label)=>{if(typeof v!=='number'||!Number.isFinite(v)||(positive?v<=min:v<min))throw localValidationError(label+' 값을 확인하세요.',[path]);};
 const cp=(p,path)=>{number(p?.A,'A [m⁻¹]',0,false,path+'.A');number(p?.Ecrit,'Ecrit [V/m]',0,false,path+'.Ecrit');number(p?.exponent,'전계 지수',0,true,path+'.exponent');};
 if(!Number.isInteger(input.points)||input.points<2||input.points>2001)throw localValidationError('계산 지점 수: 2–2001 정수가 필요합니다.',['points']);
 if(input.kind==='noise'){number(input.gainMin,'M 최솟값',1,false,'gainMin');number(input.gainMax,'M 최댓값',input.gainMin,true,'gainMax');}
 else{number(input.fieldMin,'전계 최솟값',0,true,'fieldMin');number(input.fieldMax,'전계 최댓값',input.fieldMin,true,'fieldMax');}
 if(!Array.isArray(input.branches)||input.branches.length<1||input.branches.length>16)throw localValidationError('곡선은 1–16개가 필요합니다.',['branches']);
 const names=new Map();for(const [i,b]of input.branches.entries()){const name=b.name?.trim(),base='branches.'+i;if(!name||names.has(name))throw localValidationError('빈 이름 또는 중복 곡선 이름을 확인하세요.',[base+'.name',...(names.has(name)?['branches.'+names.get(name)+'.name']:[])]);names.set(name,i);if(input.kind==='coefficients')cp(b.parameters,base+'.parameters');if(input.kind==='uniform_gain'){cp(b.electron,base+'.electron');cp(b.hole,base+'.hole');}if(['uniform_gain','electron_gain'].includes(input.kind))number(b.widthM,'증배 폭 W',0,true,base+'.widthM');if(input.kind==='noise')number(b.k,'k=β/α',0,false,base+'.k');}
 if(input.kind==='electron_gain')cp(input.electron,'electron');
 for(const key of ['fieldScale','inverseFieldScale','coefficientScale'])if(key in input)number(input[key],key,0,true,key);
 if(input.quantity==='ratio'&&input.branches.length%2)throw localValidationError('계수비는 전자·정공 곡선 쌍이 필요합니다.',['branches']);
 if(input.kind==='uniform_gain'&&input.injection==='mixed'){number(input.absorption,'흡수 계수 gamma',0,false,'absorption');if(!['electron_side','hole_side'].includes(input.illumination))throw localValidationError('빛 입사 방향을 선택하세요.',['illumination']);}
 return input;
}
