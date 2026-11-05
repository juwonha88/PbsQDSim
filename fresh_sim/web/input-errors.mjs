// UI feedback only. Validation rules and physical calculations remain with their existing owners.
let serial=0;
const textOf=error=>typeof error==='string'?error:error?.message??'입력을 확인하세요.';
const controls=root=>[...root.querySelectorAll('input'),...root.querySelectorAll('select'),...root.querySelectorAll('textarea')];
const normalize=path=>String(path??'').replace(/\[(\d+)\]/g,'.$1').replace(/^(?:입력|local|path|coefficients|nonlocal|device|coupled|dd|optics|photodiode|transient|circuit|contacts|conditions|energy|inverse|sweep|fit|compare|paper_figure)[.\s]+/,'').trim();
const flat=path=>normalize(path).replace(/[._\s-]/g,'').toLowerCase();
const removeAttribute=(node,key)=>{if(node.removeAttribute)node.removeAttribute(key);else if(node.attributes)delete node.attributes[key];};
function active(node){for(let n=node;n;n=n.parentElement)if(n.hidden)return false;return !node.disabled;}
function pointer(node){return node.dataset?.path||node.name||node.id||'';}
function groupPath(node){return node.dataset?.fieldPath??'';}
function classify(message,node){
 if(node?.required&&String(node.value??'').trim()==='')return'required';
 if(/중복|동시에|배타|하나 선택|정확히 하나|제거하세요|함께 지정|duplicate|exclusive/i.test(message))return'conflict';
 if(/필수|모두 입력|입력이 필요|행이 필요|입력 묶음|방식을 하나 선택|선택하세요|required/i.test(message))return'required';
 return'invalid';
}
function labelMessage(message,kind){const prefix=kind==='required'?'필수입니다.':kind==='conflict'?'중복 작성 불가 또는 입력 방식 충돌입니다.':'입력값을 확인하세요.';return message.startsWith(prefix)?message:prefix+' '+message;}
export function fieldError(message,paths=[]){const error=new Error(message);error.paths=paths;return error;}
export class InputErrorNavigator{
 constructor(root,{onSummary=()=>{},model=()=>'',resolvePaths=()=>[]}={}){
  this.root=root;this.onSummary=onSummary;this.model=model;this.resolvePaths=resolvePaths;this.marked=new Map();this.messages=[];this.pendingNative=false;
  root.addEventListener('input',()=>this.clear());root.addEventListener('change',()=>this.clear());
  root.addEventListener('invalid',event=>{
   event.preventDefault();if(!active(event.target))return;
   const error=fieldError(event.target.validity?.valueMissing?'필수 입력값을 입력하세요.':event.target.validationMessage||'필수 입력값과 허용 범위를 확인하세요.',[event.target.name||pointer(event.target)]);
   if(this.pendingNative){this.annotate(event.target,textOf(error),classify(textOf(error),event.target));return;}
   this.pendingNative=true;this.show(error,{targets:[event.target]});setTimeout(()=>{this.pendingNative=false;},0);
  },true);
 }
 clear(){
  for(const[node,previous]of this.marked){node.classList.remove('input-error-field','input-error-region');if(previous.invalid===null)removeAttribute(node,'aria-invalid');else node.setAttribute('aria-invalid',previous.invalid);if(previous.described===null)removeAttribute(node,'aria-describedby');else node.setAttribute('aria-describedby',previous.described);removeAttribute(node,'data-input-error-kind');}
  for(const m of this.messages)m.remove();this.marked.clear();this.messages=[];
 }
 paths(error){
  const clean=path=>{let value=normalize(path),model=this.model();if(model&&value.startsWith(model+'.'))value=value.slice(model.length+1);return value;};
  if(Array.isArray(error?.paths)&&error.paths.length)return error.paths.map(p=>clean(Array.isArray(p)?p.join('.'):p));
  const resolved=this.resolvePaths(error);if(resolved?.length)return resolved.map(clean);
  const message=textOf(error),colon=message.indexOf(':');return colon>0?[clean(message.slice(0,colon))]:[];
 }
 find(error){
  const message=textOf(error),all=controls(this.root).filter(active),paths=this.paths(error);
  if(!paths.length&&/failed to fetch|network|네트워크|연결.*실패|AbortError|취소|중단됨/i.test(message))return[];
  const groups=[...this.root.querySelectorAll('fieldset'),...this.root.querySelectorAll('label'),...this.root.querySelectorAll('div')].filter(n=>n.dataset?.fieldPath!==undefined&&active(n));
  const out=[];for(const path of paths){
   if(!path)continue;
   const exact=all.filter(n=>flat(pointer(n))===flat(path));if(exact.length){out.push(...exact);continue;}
   const suffix=all.filter(n=>normalize(pointer(n)).endsWith('.'+path));if(suffix.length){out.push(...suffix);continue;}
   const below=all.filter(n=>normalize(pointer(n)).startsWith(path+'.'));
   const exactGroups=groups.filter(n=>normalize(groupPath(n))===path);if(exactGroups.length){out.push(exactGroups[0]);continue;}
   if(below.length){out.push(...below);continue;}
   // Some validators prefix a model/group label rather than a numeric JSON pointer.
   const words=path.split(/\s+/).filter(w=>w&&!['입력',this.model()].includes(w));
   const choices=all.filter(n=>words.some(w=>pointer(n).includes('choice_')&&pointer(n).includes(w)));if(choices.length)out.push(...choices);
  }
  if(out.length)return[...new Set(out)];
  if(/그래프.*범위|로그축.*조건|plot.*(?:range|범위)/i.test(message)){const plot=all.filter(n=>/^figurePlot\.(?:xMin|xMax|yMin|yMax)$/.test(n.name));if(plot.length)return plot;}
  if(/중복.*(?:곡선|이름)|(?:곡선|이름).*중복/.test(message)){
   const names=all.filter(n=>/^figure\.name\./.test(n.name)),counts=new Map();for(const n of names)counts.set(n.value.trim(),(counts.get(n.value.trim())??0)+1);
   const duplicate=names.filter(n=>n.value.trim()&&(counts.get(n.value.trim())??0)>1);if(duplicate.length)return duplicate;
  }
  const empty=all.find(n=>n.required&&n.type!=='checkbox'&&String(n.value??'').trim()==='');if(empty)return[empty];
  const invalid=all.find(n=>n.validity?.valid===false);if(invalid)return[invalid];
  const leaves=all.filter(n=>{const leaf=pointer(n).split('.').at(-1);return leaf.length>=3&&message.includes(leaf);});if(leaves.length)return leaves;
  const matched=all.filter(n=>{const p=pointer(n),label=n.closest('label')?.textContent??'';return p.length>2&&message.includes(p)||label.trim().length>2&&message.includes(label.trim().replace(String(n.value??''),''));});
  if(matched.length)return matched;
  const aliases=[[/전계 지수|exponent/,['electronExponent','holeExponent']],[/계산 지점|points/,['points']],[/소자 폭|증배 폭|width|\bW\b/,['width']],[/전계.*범위/,['fieldMin','fieldMax']],[/전압.*범위/,['voltageMin','voltageMax']],[/계수 A|Ecrit/,['electronA','electronEcrit','holeA','holeEcrit']],[/MC|사건 한도|seed/,['trials','seed','maxEvents','width']]];
  for(const[pattern,names]of aliases)if(pattern.test(message)){const found=all.filter(n=>names.includes(n.name)||names.includes(pointer(n).split('.').at(-1)));if(found.length)return found;}
  // Errors unrelated to input (network/cancellation) must not falsely mark a physical parameter.
  return[];
 }
 annotate(node,message,kind){
  if(this.marked.has(node))return;
  this.marked.set(node,{invalid:node.getAttribute('aria-invalid'),described:node.getAttribute('aria-describedby')});
  const region=!['INPUT','SELECT','TEXTAREA'].includes(node.tagName??String(node.tag??'').toUpperCase());node.classList.add(region?'input-error-region':'input-error-field');node.setAttribute('aria-invalid','true');node.setAttribute('data-input-error-kind',kind);
  const note=document.createElement('p');note.className='input-inline-error';note.id='input-inline-error-'+(++serial);note.setAttribute('role','alert');note.textContent=labelMessage(message,kind);node.setAttribute('aria-describedby',[node.getAttribute('aria-describedby'),note.id].filter(Boolean).join(' '));
  node.after(note);this.messages.push(note);
 }
 show(error,{targets}={}){
  this.clear();const message=textOf(error),selected=targets??this.find(error);this.onSummary(message);
  for(const node of selected)this.annotate(node,message,classify(message,node));
  const first=selected[0];if(!first)return false;
  for(let n=first.parentElement;n;n=n.parentElement)if((n.tagName??String(n.tag??'').toUpperCase())==='DETAILS')n.open=true;
  first.scrollIntoView?.({behavior:'instant',block:'center',inline:'nearest'});
  const target=['INPUT','SELECT','TEXTAREA','BUTTON'].includes(first.tagName??String(first.tag??'').toUpperCase())?first:controls(first).find(active)??first.querySelector('button')??first;
  if(target===first&&!['INPUT','SELECT','TEXTAREA','BUTTON'].includes(first.tagName??String(first.tag??'').toUpperCase()))first.setAttribute('tabindex','-1');target.focus?.({preventScroll:true});return true;
 }
}
