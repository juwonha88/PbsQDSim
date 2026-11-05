let sessionToken=''
export async function session(){
 if(!/^https?:$/.test(location.protocol))throw new Error('실제 계산은 start-dft.cmd로 로컬 계산 모드를 열어 실행하세요. 이 HTML에서는 구조 편집·결과 보기가 가능합니다.')
 const response=await fetch('/api/session');if(!response.ok)throw new Error('로컬 계산 서비스에 연결하지 못했습니다.')
 const info=await response.json();sessionToken=info.token;return info as {token:string;engine_available:boolean;local_max_basis:number;cpu_count:number}
}
export async function localApi<T=unknown>(path:string,payload?:unknown):Promise<T>{
 if(!sessionToken)await session()
 const r=await fetch('/api/'+path,{method:payload===undefined?'GET':'POST',headers:payload===undefined?{}:{'Content-Type':'application/json','X-QD-Token':sessionToken},body:payload===undefined?undefined:JSON.stringify(payload)})
 if(!r.ok){let message=`요청 실패 (${r.status})`;try{const body=await r.json();message=typeof body.detail==='string'?body.detail:JSON.stringify(body.detail)}catch{/* fallback */}throw new Error(message)}return r.json()
}
