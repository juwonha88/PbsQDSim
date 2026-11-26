// Numeric cells stay missing until supplied. Column names carry their original units.
export const columns={
 Samples:'sample_id material_id thickness_nm structure injection_type illumination_side ligand blend_order blend_ratio area_cm2 source provenance',
 Measurements:'sample_id bias_V wavelength_nm temperature_K optical_power_W eqe_percent light_current_A dark_current_A net_current_A primary_current_A light_J_A_cm2 dark_J_A_cm2 net_J_A_cm2 primary_J_A_cm2 selection_gain uncertainty source provenance slide panel measurement_id split',
 Field:'sample_id bias_V x_nm field_V_per_m active_layer_voltage_V field_model source provenance',
 Generation:'sample_id bias_V wavelength_nm x_nm relative_free_pair_generation generation_model source provenance',
 Ionization:'material_id carrier A_per_m Ecrit_V_per_m exponent threshold_eV coefficient_definition temperature_K field_min_V_per_m field_max_V_per_m source provenance',
 Coefficients:'material_id carrier field_V_per_m coefficient_per_m coefficient_definition threshold_eV temperature_K direction source provenance',
 RateTable:'material_id carrier energy_eV rate_s_inv temperature_K band_id kx ky kz k_unit weight energy_reference source provenance',
 RateLaw:'material_id carrier W0_s_inv threshold_eV exponent energy_min_eV energy_max_eV energy_reference source provenance',
 DeviceField:'sample_id thickness_nm bias_V active_layer_voltage_V field_model x_nm field_V_per_m source provenance',
 Noise:'measurement_id frequency_Hz light_A_sqrt_Hz dark_A_sqrt_Hz repeat source',
 Response:'measurement_id frequency_Hz response_dB source',
 DarkJV:'sample_id temperature_K bias_V dark_J_A_cm2 source',
 Alternative:'sample_id bias_V wavelength_nm temperature_K optical_power_W model prediction source split'
};
for(const name of Object.keys(columns))columns[name]=columns[name].split(' ');
const strings=new Set('sample_id structure injection_type illumination_side ligand blend_order blend_ratio source provenance panel measurement_id field_model generation_model material_id carrier coefficient_definition direction band_id k_unit energy_reference repeat model split'.split(' '));
export const isNumericColumn=column=>!strings.has(column);
export const inputSheets=Object.keys(columns);
export function readDelimited(text,name,delimiter){
 const source=text.replace(/^\uFEFF/,'');
 if(!source.trim())return [];
 const delim=delimiter??(source.split(/\r?\n/,1)[0].includes('\t')?'\t':','),rows=[];
 let value='',row=[],quoted=false,closed=false;
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){if(ch==='"'){if(source[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=ch;continue;}
  if(ch===delim||ch==='\n'||ch==='\r'){
   row.push(value);value='';closed=false;
   if(ch!==delim){rows.push(row);row=[];if(ch==='\r'&&source[i+1]==='\n')i++;}
  }else if(ch==='"'&&!value&&!closed)quoted=true;
  else if(closed||ch==='"')throw Error(name+' · 따옴표 형식 오류');
  else value+=ch;
 }
 if(quoted)throw Error(name+' · 닫히지 않은 따옴표');
 if(value||row.length||closed)rows.push([...row,value]);
 return rows;
}
export function decodeTable(text,name){
 const rows=readDelimited(text,name);
 if(!rows.length)return [];
 const heading=rows.shift().map(v=>v.trim());
 return rowsFromCells(name,heading,rows);
}
export function rowsFromCells(name,heading,rows){
 const allowed=columns[name];
 if(!allowed||heading.some(k=>!allowed.includes(k))||new Set(heading).size!==heading.length)
  throw Error(name+' · 열 이름 또는 중복을 확인하세요. 양식의 첫 행을 사용하세요.');
 if(rows.length>10000)throw Error(name+' · 최대 10000행');
 return rows.filter(row=>row.some(v=>String(v??'').trim())).map((row,i)=>{
  if(row.slice(heading.length).some(v=>String(v??'').trim()))throw Error(name+' '+(i+2)+'행 · 열 수 초과');
  return Object.fromEntries(heading.flatMap((key,j)=>{
   const value=String(row[j]??'').trim();
   if(!value)return [];
   const parsed=strings.has(key)?value:Number(value);
   if(!strings.has(key)&&!Number.isFinite(parsed))throw Error(name+' '+(i+2)+'행 · '+key+'는 유한한 숫자여야 합니다.');
   return [[key,parsed]];
  }));
 });
}
export function encodeTable(rows,keys,delimiter=','){
 const quote=v=>{const s=String(v??'');return s.includes(delimiter)||/["\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
 return [keys.map(quote).join(delimiter),...rows.map(r=>keys.map(k=>quote(r[k])).join(delimiter))].join('\r\n');
}
