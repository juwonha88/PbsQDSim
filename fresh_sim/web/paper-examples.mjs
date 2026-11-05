// Source-reviewed server registry only. No material defaults or fallback examples.
let cachedRequest=null;
export function getPaperExamples(){
  if(!cachedRequest)cachedRequest=Promise.all([fetch('/api/examples'),fetch('/api/example-info')]).then(async([dataResponse,infoResponse])=>{
    if(!dataResponse.ok||!infoResponse.ok)throw Error('논문 예제와 출처 목록을 확인할 수 없습니다. 직접 입력은 계속 사용할 수 있습니다.');
    const[examples,info]=await Promise.all([dataResponse.json(),infoResponse.json()]);
    if(!examples||typeof examples!=='object'||!info||typeof info!=='object')throw Error('논문 예제 응답 형식을 확인하세요.');
    return{examples,info};
  }).catch(error=>{cachedRequest=null;throw error});
  return cachedRequest;
}
export async function paperExampleFor(model){
  const registry=await getPaperExamples(),info=registry.info[model],raw=registry.examples[model],input=raw?.input??raw;
  const available=info?.available===true&&input&&typeof input==='object'&&input.model===model;
  const reason=info?.reason??'이 모델의 필수 물성·경계 조건을 원문에서 모두 확인하지 못해 논문 예제를 제공하지 않습니다.';
  return{available:Boolean(available),input:available?structuredClone(input):null,info:{...info,available:Boolean(available),reason},reason};
}
const node=(tag,className,text)=>{const item=document.createElement(tag);if(className)item.className=className;if(text!==undefined)item.textContent=text;return item};
function display(value){if(value===null||value===undefined)return'미기재';if(typeof value==='string')return value;return JSON.stringify(value,null,2)}
function addDetails(container,title,value){
  const details=node('details','paper-example-details'),summary=node('summary','',title);details.append(summary);
  if(value===undefined||value===null||(Array.isArray(value)&&!value.length)){details.append(node('p','','등록된 항목이 없습니다.'));container.append(details);return}
  details.append(node('pre','paper-example-values',display(value)));container.append(details);
}
function sourceText(source){
  if(typeof source==='string')return source;
  if(!source||typeof source!=='object')return display(source);
  return Object.entries(source).map(([key,value])=>`${key}: ${typeof value==='object'?JSON.stringify(value):value}`).join(' · ');
}
export function renderPaperExampleInfo(container,info,{modified=false}={}){
  container.replaceChildren();container.hidden=false;container.classList.add('paper-example-card');
  container.append(node('h4','',info?.title??'논문 데이터 예제'));
  if(modified)container.append(node('p','paper-example-modified','입력이 수정되었습니다. 아래 원문 값과 현재 입력이 다를 수 있습니다.'));
  if(info?.available!==true){container.append(node('p','',info?.reason??'원문의 필수 입력이 부족해 이 모델의 논문 예제는 제공하지 않습니다.'));return}
  const sources=Array.isArray(info.sources)?info.sources:info.sources?[info.sources]:[];
  const list=node('ul','paper-example-sources');for(const source of sources)list.append(node('li','',sourceText(source)));if(sources.length)container.append(list);
  if(info.scope)container.append(node('p','',Array.isArray(info.scope)?info.scope.join(' '):display(info.scope)));
  addDetails(container,'원문 물리 파라미터',info.physicalParameters);
  addDetails(container,'계산을 위한 수치 설정',info.numericalSettings);
  container.append(node('p','paper-example-footnote','물리 파라미터와 격자·샘플 수 등의 수치 설정을 구분해 확인하세요. 예제를 불러왔다는 사실만으로 실험 재현 성공을 뜻하지 않습니다.'));
}
