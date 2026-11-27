import {inflateRawSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {columns,rowsFromCells} from './core/study-tables.mjs';

const MAX_BYTES=32*1024*1024;
export const uploadBytes={xlsx:MAX_BYTES,pptx:80*1024*1024};
const signatures={local:0x04034b50,directory:0x02014b50,end:0x06054b50};
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 for(let bit=0;bit<8;bit++)i=i&1?0xedb88320^(i>>>1):i>>>1;
 return i>>>0;
});
function crc(data){
 let c=0xffffffff;
 for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);
 return (c^0xffffffff)>>>0;
}
function openZip(bytes,maxPacked=MAX_BYTES){
 if(bytes.length<22||bytes.length>maxPacked)throw Error('파일 용량 또는 ZIP 형식을 확인하세요.');
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&bytes.readUInt32LE(end)!==signatures.end)end--;
 if(end<Math.max(0,bytes.length-65557))throw Error('ZIP 디렉터리를 찾지 못했습니다.');
 const count=bytes.readUInt16LE(end+10),entry=new Map();
 if(count>4000||bytes.readUInt16LE(end+4)||bytes.readUInt16LE(end+6))throw Error('파일의 ZIP 분할/크기 형식을 지원하지 않습니다.');
 let offset=bytes.readUInt32LE(end+16),processed=0;
 for(let i=0;i<count;i++){
  if(offset+46>end||bytes.readUInt32LE(offset)!==signatures.directory)throw Error('ZIP 목록 형식 오류');
  const nameLength=bytes.readUInt16LE(offset+28),extra=bytes.readUInt16LE(offset+30),comment=bytes.readUInt16LE(offset+32);
  const name=bytes.toString('utf8',offset+46,offset+46+nameLength);
  if(entry.has(name))throw Error('ZIP의 패키지 파트 이름이 중복됩니다.');
  entry.set(name,{method:bytes.readUInt16LE(offset+10),flags:bytes.readUInt16LE(offset+8),checksum:bytes.readUInt32LE(offset+16),
   packed:bytes.readUInt32LE(offset+20),size:bytes.readUInt32LE(offset+24),local:bytes.readUInt32LE(offset+42)});
  offset+=46+nameLength+extra+comment;
 }
 const cache=new Map();
 return {has:name=>entry.has(name),keys:()=>entry.keys(),get(name){
  if(cache.has(name))return cache.get(name);
  const v=entry.get(name);
  if(!v||v.size>MAX_BYTES||v.local+30>=end||v.flags&1||![0,8].includes(v.method)||bytes.readUInt32LE(v.local)!==signatures.local)
   throw Error('파일 파트를 읽을 수 없습니다 · '+name);
  const start=v.local+30+bytes.readUInt16LE(v.local+26)+bytes.readUInt16LE(v.local+28);
  if(start+v.packed>end||processed+v.size>MAX_BYTES)throw Error('압축을 푼 입력이 32 MB를 넘거나 손상됐습니다.');
  const compressed=bytes.subarray(start,start+v.packed);
  const out=v.method===0?compressed:inflateRawSync(compressed,{maxOutputLength:Math.max(1,v.size)});
  if(out.length!==v.size||crc(out)!==v.checksum)throw Error('파일 검증에 실패했습니다 · '+name);
  processed+=out.length;cache.set(name,out);return out;
 }};
}
function zip(files){
 const entries=[],directory=[];
 let offset=0,size=0;
 for(const [name,value] of Object.entries(files)){
  const path=Buffer.from(name),data=Buffer.from(value),check=crc(data);
  const local=Buffer.alloc(30),central=Buffer.alloc(46);
  local.writeUInt32LE(signatures.local);local.writeUInt16LE(20,4);local.writeUInt32LE(check,14);
  local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(path.length,26);
  central.writeUInt32LE(signatures.directory);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt32LE(check,16);
  central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(path.length,28);central.writeUInt32LE(offset,42);
  entries.push(local,path,data);directory.push(central,path);
  offset+=30+path.length+data.length;size+=46+path.length;
 }
 const end=Buffer.alloc(22);
 end.writeUInt32LE(signatures.end);end.writeUInt16LE(directory.length/2,8);end.writeUInt16LE(directory.length/2,10);
 end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...entries,...directory,end]);
}
const tag='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationship='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[m]));
function unescapeXml(value){
 return value.replace(/&(amp|lt|gt|quot|apos|#x[0-9a-f]+|#\d+);/gi,(_,c)=>{
  if(c[0]==='#'){const n=c[1].toLowerCase()==='x'?parseInt(c.slice(2),16):Number(c.slice(1));return n<=0x10ffff?String.fromCodePoint(n):'\ufffd';}
  return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[c];
 });
}
function column(n){
 let name='';
 for(n++;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;
 return name;
}
function cell(v,c,r){
 if(v===undefined||v===null||v==='')return '';
 const address=column(c)+r,style=r===1?' s="1"':'';
 if(typeof v==='number'&&Number.isFinite(v))return '<c r="'+address+'"'+style+'><v>'+v+'</v></c>';
 const s=typeof v==='object'?JSON.stringify(v):String(v);
 return '<c r="'+address+'" t="inlineStr"'+style+'><is><t xml:space="preserve">'+esc(s)+'</t></is></c>';
}
export function makeWorkbook(sheets,template=false){
 const names=template?Object.keys(columns):Object.keys(sheets);
 if(!names.length||names.length>25||names.some(k=>!/^\w{1,31}$/.test(k)))throw Error('출력 시트 이름/개수 형식 오류');
 const files={};
 const relation=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+relationship+'/'+type+'" Target="'+target+'"/>';
 files['_rels/.rels']=prefix+'<Relationships xmlns="'+pkg+'">'+relation('rId1','officeDocument','xl/workbook.xml')+'</Relationships>';
 files['xl/workbook.xml']=prefix+'<workbook xmlns="'+tag+'" xmlns:r="'+relationship+'"><sheets>'+names.map((n,i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 files['xl/_rels/workbook.xml.rels']=prefix+'<Relationships xmlns="'+pkg+'">'+names.map((_,i)=>relation('rId'+(i+1),'worksheet','worksheets/sheet'+(i+1)+'.xml')).join('')+relation('styles','styles','styles.xml')+'</Relationships>';
 files['[Content_Types].xml']=prefix+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
 files['xl/styles.xml']=prefix+'<styleSheet xmlns="'+tag+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF183C53"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 names.forEach((name,i)=>{
  const rows=template?[]:sheets[name];
  if(!Array.isArray(rows)||rows.length>25000||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('시트 최대 25,000행 · '+name);
  const keys=template?columns[name]:[...new Set(rows.flatMap(Object.keys))];
  if(!keys.length)keys.push(...(columns[name]??['status']));
  if(keys.length>150)throw Error('시트 열 수 초과');
  const body=[keys,...rows.map(row=>keys.map(k=>row[k]))].map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,k)=>cell(v,k,j+1)).join('')+'</row>').join('');
  const widths=keys.map((k,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+Math.min(40,Math.max(16,k.length+3))+'" customWidth="1"/>').join('');
  files['xl/worksheets/sheet'+(i+1)+'.xml']=prefix+'<worksheet xmlns="'+tag+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths+'</cols><sheetData>'+body+'</sheetData><autoFilter ref="A1:'+column(keys.length-1)+Math.max(1,rows.length+1)+'"/></worksheet>';
 });
 const bytes=zip(files);
 if(bytes.length>MAX_BYTES)throw Error('출력 Excel이 32 MB를 넘습니다. 시료를 나눠 계산하세요.');
 return bytes;
}
const getAttr=(s,name)=>unescapeXml(s.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1]??'');
const textParts=s=>[...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>unescapeXml(m[1])).join('');
function percentFormats(xml){
 const ids=new Set(['9','10']);
 for(const [,attr] of xml.matchAll(/<numFmt\s([^>]+)>/g)){
  const format=getAttr(attr,'formatCode').replace(/"[^"]*"|\\./g,'');
  if(format.includes('%'))ids.add(getAttr(attr,'numFmtId'));
 }
 const xfs=xml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1]??'';
 return [...xfs.matchAll(/<xf\s([^>]+)>/g)].map(m=>ids.has(getAttr(m[1],'numFmtId')));
}
export function readWorkbookSheets(bytes,{templateOnly=false}={}){
 const zip=openZip(bytes),read=n=>zip.get(n).toString('utf8').replace(/<(\/?)[\w.-]+:([A-Za-z_][\w.-]*)(?=[\s/>])/g,'<$1$2');
 const rels=new Map([...read('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s([^>]+)>/g)].map(m=>[getAttr(m[1],'Id'),getAttr(m[1],'Target')]));
 const shared=zip.has('xl/sharedStrings.xml')?[...read('xl/sharedStrings.xml').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m=>textParts(m[1])):[];
 const formats=!templateOnly&&zip.has('xl/styles.xml')?percentFormats(read('xl/styles.xml')):[];
 const sheets=[];
 for(const [,props] of read('xl/workbook.xml').matchAll(/<sheet\s([^>]+)>/g)){
  const name=getAttr(props,'name');
  if(templateOnly&&!Object.hasOwn(columns,name))continue;
  if(sheets.some(sheet=>sheet.name===name))throw Error('중복된 Excel 시트 · '+name);
  const target=rels.get(getAttr(props,'r:id'));
  if(!target||!/^(?:\/xl\/)?worksheets\/[\w.-]+\.xml$/.test(target))throw Error('지원하지 않는 Excel 워크시트 경로');
  const xml=read(target.startsWith('/')?target.slice(1):'xl/'+target),rows=[];
  for(const [,props,body] of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){
   if(body===undefined)continue;
   const row=[],percent=[],issues={};
   const index=Number(getAttr(props,'r'));
   if(!Number.isSafeInteger(index)||index<1)throw Error(name+' · Excel 행 주소를 읽을 수 없습니다.');
   for(const [,attr,inner] of body.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
    const ref=getAttr(attr,'r'),refCol=ref.match(/^[A-Z]{1,3}/)?.[0];
    if(!refCol)continue;
    const c=[...refCol].reduce((n,k)=>26*n+k.charCodeAt(0)-64,0)-1;
    if(c>150)throw Error(name+' · Excel 열 수 초과');
    const raw=inner?.match(/<v[^>]*>([^<]*)<\/v>/)?.[1]??'';
    const type=getAttr(attr,'t');
    const issue=type==='e'?'Excel 오류 셀입니다.':inner?.includes('<f')&&!raw?'Excel에서 수식을 재계산하고 저장하세요.':null;
    if(issue){
     if(templateOnly)throw Error(name+' · '+ref+' '+issue);
     issues[c]=issue;
     row[c]='['+issue+']';
     continue;
    }
    row[c]=type==='inlineStr'?textParts(inner??''):type==='s'?shared[Number(raw)]??'':unescapeXml(raw);
    if((!type||type==='n')&&formats[Number(getAttr(attr,'s'))])percent.push(c);
   }
   if(row.some(v=>String(v??'').trim()))rows.push({index,row,percent,issues});
  }
  if(rows.length)sheets.push({name,rows});
 }
 return sheets;
}
export function loadWorkbook(bytes){
 const result={};
 for(const {name,rows:[first,...rows]} of readWorkbookSheets(bytes,{templateOnly:true})){
  const header=Array.from({length:first.row.length},(_,i)=>String(first.row[i]??'').trim());
  result[name]=rowsFromCells(name,header,rows.map(r=>r.row));
 }
 if(!Object.keys(result).length)throw Error('기획안 양식의 시트와 첫 행의 열 이름이 필요합니다.');
 return result;
}
const selectiveSheet='h,e 기반 소자';
const selectiveHeaders=['Voltage','hole(1550)','hole(dark)','electron(1550)','electron(dark)'];
export function readSelectiveSweep(sheets){
 const sheet=sheets.find(s=>s.name===selectiveSheet);
 if(!sheet||!selectiveHeaders.every((name,i)=>sheet.rows[0]?.row[i]?.trim()===name))return null;
 const raw=[],skipped=[];
 for(const {index,row} of sheet.rows.slice(1)){
  const cells=selectiveHeaders.map((_,i)=>row[i]?.trim()??'');
  const valid=cells.map(cell=>cell!==''&&Number.isFinite(Number(cell)));
  if(!valid.every(Boolean)){
   if(valid.some(Boolean))skipped.push({excel_row:index,reason:'전압 또는 광·암전류의 수치 누락'});
   continue;
  }
  const [bias_V,hole_light,hole_dark,electron_light,electron_dark]=cells.map(Number);
  raw.push({excel_row:index,bias_V,hole_light,hole_dark,electron_light,electron_dark,
   hole_net:hole_light-hole_dark,electron_net:electron_light-electron_dark});
 }
 raw.sort((a,b)=>a.bias_V-b.bias_V);
 if(raw.length<2||new Set(raw.map(r=>r.bias_V)).size!==raw.length)
  throw Error('전압이 있는 측정 행이 부족하거나 동일 전압에 여러 스윕이 있습니다.');
 return {raw,skipped};
}

function readResearchEqe(sheets,filename){
 const sheet=sheets.find(s=>s.name==='EQE');
 const [groups,header,...rows]=sheet?.rows??[];
 if(header?.row[0]?.trim()!=='Wavelength(nm)'||
  !['FPA-S(1)','FPA-S(2)','OLA'].every(label=>groups.row.includes(label)))return null;
 let sample;
 const sweeps=header.row.slice(1).map((label,i)=>{
  sample=groups.row[i+1]?.trim()||sample;
  const match=label?.trim().match(/^EQE\(%\)_(-?\d+(?:\.\d+)?)V$/);
  if(!sample||!match)throw Error('EQE · 시료별 EQE(%)_전압V 헤더를 확인하세요.');
  return {sample_id:sample,bias_V:Number(match[1]),column:i+1};
 });
 const keys=sweeps.map(r=>JSON.stringify([r.sample_id,r.bias_V]));
 if(!keys.length||new Set(keys).size!==keys.length)throw Error('EQE · 시료별 전압 헤더가 중복되거나 비어 있습니다.');
 const Measurements=[],wavelengths=new Set();
 for(const {index,row} of rows){
  if(!row[0]?.trim()||row[0].trim()==='--')continue;
  const wavelength_nm=Number(row[0]);
  if(!(wavelength_nm>0)||!Number.isFinite(wavelength_nm)||wavelengths.has(wavelength_nm))throw Error('EQE '+index+'행 · 파장 [nm]이 중복되거나 잘못됐습니다.');
  wavelengths.add(wavelength_nm);
  for(const {sample_id,bias_V,column} of sweeps){
   const value=row[column]?.trim();
   if(!value||value==='--')continue;
   const eqe_percent=Number(value);
   if(!Number.isFinite(eqe_percent)||eqe_percent<0)throw Error('EQE '+index+'행 · EQE(%)가 잘못됐습니다.');
   const panel=String.fromCharCode(65+column)+index;
   Measurements.push({sample_id,bias_V,wavelength_nm,eqe_percent,panel,source:filename+' · EQE!'+panel,provenance:'measured'});
  }
 }
 if(!Measurements.length)throw Error('EQE · 불러올 수치가 없습니다.');
 const Samples=[...new Set(sweeps.map(r=>r.sample_id))].map(sample_id=>({sample_id,
  ligand:sample_id.startsWith('FPA-S')?'FPA-S':sample_id,source:filename+' · EQE · 두께·주입 방식 확인 필요',provenance:'measured'}));
 return {Samples,Measurements,wavelengths:wavelengths.size};
}

export function loadStudyProjectWorkbook(bytes,filename){
 const sheets=readWorkbookSheets(bytes);
 const sweep=readSelectiveSweep(sheets);
 const eqe=readResearchEqe(sheets,filename);
 if(!sweep){
  if(eqe)return {tables:{Samples:eqe.Samples,Measurements:eqe.Measurements},source:filename};
  if(sheets.some(s=>Object.hasOwn(columns,s.name))){
   const tables=loadWorkbook(bytes);
   for(const [name,rows] of Object.entries(tables))for(const row of rows){
    if(columns[name].includes('source'))row.source??=filename+' · '+name;
    if(columns[name].includes('provenance'))row.provenance??='provided';
   }
   return {tables};
  }
  return {needsMapping:true,sheets:sheets.map(s=>s.name)};
 }
 const carriers=['electron','hole'],material_id='FPA-S',thickness_nm=800,wavelength_nm=1550;
 const Samples=carriers.map(sample_id=>({sample_id,material_id,thickness_nm,injection_type:sample_id,
  source:eqe?'선택 주입 J–V의 계산 두께 800 nm · 실제 두께 확인 후 시료 표에서 수정':'사용자 지정 · 800 nm 증배층 · 선택 주입 소자',
  provenance:eqe?'assumed':'provided'}));
 const modelWidths=eqe?[600,800]:[800];
 Samples.push(...modelWidths.map(thickness_nm=>({sample_id:'FPA-S-'+thickness_nm+'nm-internal',material_id,thickness_nm,injection_type:'internal_pair',
  source:'동일 FPA-S 계수로 내부 광생성을 계산하는 '+thickness_nm+' nm 시나리오',provenance:'assumed'})),...(eqe?.Samples??[]));
 const Measurements=carriers.flatMap(sample_id=>sweep.raw.map(r=>({
  sample_id,bias_V:r.bias_V,wavelength_nm,light_J_A_cm2:r[sample_id+'_light'],dark_J_A_cm2:r[sample_id+'_dark'],
  source:filename+' · '+selectiveSheet+' · Excel '+r.excel_row+'행 · 대응 PPT 3쪽 축 단위 A/cm²',
  panel:(sample_id==='hole'?'B':'D')+r.excel_row+':'+(sample_id==='hole'?'C':'E')+r.excel_row,provenance:'measured'
 })));
 Measurements.push(...(eqe?.Measurements??[]));
 return {kind:'selective-workbook',tables:{Samples,Measurements},source:filename,
  summary:{pairedRows:sweep.raw.length,incompleteRows:sweep.skipped.length,minBias:sweep.raw[0].bias_V,maxBias:sweep.raw.at(-1).bias_V,
   ...(eqe?{eqeRows:eqe.Measurements.length,eqeWavelengths:eqe.wavelengths}:{})},
  settings:{referenceV:-10,electronSampleId:'electron',holeSampleId:'hole',materialId:material_id,wavelengthNm:wavelength_nm,
   assumeReferencePrimary:true,localInverse:true,assumeTerminalField:true,assumeUniformGeneration:true,
   ...(eqe?{projectEvaluationV:-10,projectThresholdEv:.3,projectThresholdMinEv:.2,projectBandgapEv:.8}:{})}};
}
export function inspectStudyDeck(bytes,filename){
 const knownHashes=['82226d2a388994e598b7d168a758e1284e6214e7680c533a5189d212b656aff3',
  '1f1cd71d0d15aa8554d0ccac1cf8210092e7926c25aef766708e09538a75ccdf'];
 if(knownHashes.includes(createHash('sha256').update(bytes).digest('hex'))){
  return {tables:loadEqeDeck(bytes,filename),slides:[]};
 }
 const deck=openZip(bytes,uploadBytes.pptx);
 const slides=[];
 for(const name of [...deck.keys()].filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).slice(0,40)){
  const xml=deck.get(name).toString('utf8');
  const text=[...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map(m=>unescapeXml(m[1])).join(' ').slice(0,600);
  const origin=/<p:oleObj\b[^>]*\bprogId="Origin[^"]*"/i.test(xml);
  slides.push({part:name,text,origin});
 }
 if(!slides.length)throw Error('PPTX에서 슬라이드를 찾을 수 없습니다.');
 return {slides};
}
export function loadEqeDeck(bytes,filename='데이터 set.pptx'){
 const deck=openZip(bytes,uploadBytes.pptx),slide=deck.get('ppt/slides/slide1.xml').toString('utf8');
 const rels=deck.get('ppt/slides/_rels/slide1.xml.rels').toString('utf8');
 if(!slide.includes('r:embed')||![2,3,4].every(i=>rels.includes('image'+i+'.emf')))throw Error('데이터 set.pptx 1쪽의 지정 EMF 그래프를 찾지 못했습니다. 다른 파일은 원자료 표를 사용하세요.');
 const red=new Map([[0x030387,-20],[0x0505cb,-15],[0x6f6ffb,-10],[0xc1c1fd,-5]]);
 const purple=new Map([[0x620031,-20],[0x930049,-15],[0xff3c9d,-10],[0xff75ba,-5],[0xffb0d8,-1]]);
 const panels=[[2,'FPA-S-A','FPA-S',red,2215,6350,3733,780,600],[3,'FPA-S-B','FPA-S',red,2215,6350,3733,553,600],
  [4,'OLA','OLA',purple,2287,6422,3685,814,150]];
 const Samples=[],Measurements=[];
 for(const [index,sample_id,ligand,colors,xlo,xhi,y0,yhi,top] of panels){
  Samples.push({sample_id,ligand});
  const data=deck.get('ppt/media/image'+index+'.emf');
  let color;
  const seen=new Set();
  for(let off=0;off+8<=data.length;){
   const kind=data.readUInt32LE(off),size=data.readUInt32LE(off+4);
   if(size<8||off+size>data.length)throw Error('잘못된 EMF 레코드');
   if(kind===38&&size>=28)color=data.readUInt32LE(off+24);
   if(kind===87&&colors.has(color)&&size>=28+96*4&&data.readUInt32LE(off+24)===96){
    const bias=colors.get(color);
    if(seen.has(bias))throw Error('EMF 전압선이 중복됐습니다.');
    seen.add(bias);
    for(const w of [1550,1600]){
     const expected=xlo+(w-1000)*(xhi-xlo)/800;
     let distance=Infinity,y;
     for(let j=0;j<96;j++){const x=data.readInt16LE(off+28+4*j),d=Math.abs(x-expected);if(d<distance){distance=d;y=data.readInt16LE(off+30+4*j);}}
     if(distance>1)throw Error('PPT 그래프의 예상 파장 좌표가 없습니다.');
     Measurements.push({sample_id,bias_V:bias,wavelength_nm:w,eqe_percent:Number(((y0-y)*top/(y0-yhi)).toFixed(2)),
      source:filename,slide:1,panel:'image'+index+'.emf',provenance:'figure_digitized'});
    }
   }
   off+=size;
  }
  if(seen.size!==colors.size)throw Error('PPT 그래프의 예상 전압선을 모두 찾지 못했습니다.');
 }
 return {Samples,Measurements:Measurements.sort((a,b)=>a.bias_V-b.bias_V)};
}
