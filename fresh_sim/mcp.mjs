// stdio JSON-RPC MCP compatibility adapter pinned to 2025-06-18.
// Protocol: https://modelcontextprotocol.io/specification/2025-06-18
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {modelDescriptions,sources} from './service.mjs';
import {executeWorker,submitJob,getJob,cancelJob} from './jobs.mjs';
const number={type:'number'};
const positive={type:'number',exclusiveMinimum:0};
const nonnegative={type:'number',minimum:0};
const carrier={type:'object',additionalProperties:false,properties:{A:nonnegative,Ecrit:nonnegative,exponent:positive},required:['A','Ecrit','exponent']};
const empty={type:'object',properties:{},additionalProperties:false};
export const tools=[
  {name:'models_describe',description:'수식·기호·단위·필수 입력·적용 조건. PbS 재료값을 자동 제공하지 않습니다.',inputSchema:empty},
  {name:'sources_index',description:'허용된 두 자료 폴더의 PDF/XLSX 목록과 SHA256. 임의 파일 경로 접근 없음.',inputSchema:empty},
  {name:'simulation_local',description:'독립 전계 지수를 가진 일반화 이온화 계수, 균일 전계 국소 증배·잡음·수식 대입 과정. SI 단위.',inputSchema:{type:'object',additionalProperties:false,properties:{electron:carrier,hole:carrier,width:positive,fieldMin:nonnegative,fieldMax:positive,points:{type:'integer',minimum:2,maximum:2001},probeField:nonnegative,voltageMin:nonnegative,voltageMax:positive,velocityElectron:positive,velocityHole:positive},required:modelDescriptions.local.required.filter(x=>!x.includes('.')).concat(['electron','hole'])}},
  {name:'simulation_path',description:'Shifted exponential h(z), CDF, 평균 경로 및 선택적 동일-reset RPL MC. enabled coefficient와 국소 계수를 구분합니다.',inputSchema:{type:'object',additionalProperties:false,properties:{rateElectron:positive,rateHole:positive,deadElectron:nonnegative,deadHole:nonnegative,width:positive,pathMax:positive,points:{type:'integer',minimum:2,maximum:2001},probeDistance:nonnegative,trials:{type:'integer',minimum:2,maximum:5000},seed:{type:'integer',minimum:0,maximum:4294967295},maxEvents:{type:'integer',minimum:1,maximum:10000}},required:modelDescriptions.path.required}}
];
tools.push(
 {name:'simulation_run',description:'등록된 모델 실행: nonlocal/device/energy/inverse/sweep/compare/fit/coupled. 모든 입력의 단위·계약은 models_describe로 확인. worker 실행.',inputSchema:{type:'object',additionalProperties:false,properties:{input:{type:'object',properties:{model:{type:'string',enum:Object.keys(modelDescriptions)}},required:['model']}},required:['input']}},
 {name:'job_submit',description:'계산 작업을 비동기로 제출합니다. 작업 ID로 상태 조회·중단 가능.',inputSchema:{type:'object',additionalProperties:false,properties:{input:{type:'object'}},required:['input']}},
 {name:'job_status',description:'작업 상태를 조회합니다. includeResult=true일 때 완료 결과 포함.',inputSchema:{type:'object',additionalProperties:false,properties:{id:{type:'string'},includeResult:{type:'boolean'}},required:['id']}},
 {name:'job_cancel',description:'진행/대기 작업 중단. 완료된 작업 결과를 삭제하지 않습니다.',inputSchema:{type:'object',additionalProperties:false,properties:{id:{type:'string'}},required:['id']}}
);
let initialized=false;
const supported=['2024-11-05','2025-03-26','2025-06-18'];
export async function handle(message) {
  const validId=typeof message?.id==='string'||typeof message?.id==='number';
  if(!message||Array.isArray(message)||message.jsonrpc!=='2.0'||typeof message.method!=='string'||(Object.hasOwn(message,'id')&&!validId))return {jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid Request'}};
  if(!Object.hasOwn(message,'id')) {if(message.method==='notifications/initialized')initialized=true;return null;}
  const {id,method,params={}}=message;
  const reply=result=>({jsonrpc:'2.0',id,result});
  const error=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
  if(method==='initialize')return reply({protocolVersion:supported.includes(params.protocolVersion)?params.protocolVersion:'2025-06-18',capabilities:{tools:{listChanged:false}},serverInfo:{name:'pbs-research-fresh',version:'0.2.0'},instructions:'모든 계산은 SI. 전계 지수는 필수. 검증 논문 재현 성공은 계산 완료와 별도이며 현재 미확정입니다.'});
  if(method==='ping')return reply({});
  if(!initialized)return error(-32002,'Send notifications/initialized after initialize');
  if(method==='tools/list')return reply({tools});
  if(method!=='tools/call')return error(-32601,'Method not found');
  const tool=tools.find(t=>t.name===params.name);
  if(!tool)return error(-32602,'Unknown tool');
  try {
    const args=params.arguments??{};
    if(!args||typeof args!=='object'||Array.isArray(args))throw new Error('arguments must be an object');
    for(const key of Object.keys(args))if(!Object.hasOwn(tool.inputSchema.properties,key))throw new Error(`Unknown argument: ${key}`);
    let result;
    if(params.name==='models_describe')result=modelDescriptions;
    else if(params.name==='sources_index')result=await sources();
    else if(params.name==='simulation_run')result=await executeWorker(args.input);
    else if(params.name==='job_submit')result=submitJob(args.input);
    else if(params.name==='job_status')result=getJob(args.id,args.includeResult===true);
    else if(params.name==='job_cancel')result=cancelJob(args.id);
    else result=await executeWorker({...args,model:params.name==='simulation_local'?'local':'path'});
    return reply({content:[{type:'text',text:JSON.stringify(result)}],isError:false});
  }catch(e){return reply({content:[{type:'text',text:e.message}],isError:true});}
}
if(process.argv[1]&&path.resolve(fileURLToPath(import.meta.url)).toLowerCase()===path.resolve(process.argv[1]).toLowerCase()) {
  const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
  for await(const line of input) {
    let response;
    try {if(line.length>1000000)throw new Error('line too long');response=await handle(JSON.parse(line));}
    catch {response={jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}};}
    if(response)process.stdout.write(JSON.stringify(response)+'\n');
  }
}
