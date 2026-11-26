import {studyPreset} from './core/study-presets.mjs';
import {sectionPresets} from './core/study-input-contract.mjs';
import {loadWorkbook,loadEqeDeck,loadStudyProjectWorkbook,makeWorkbook,uploadBytes} from './study-files.mjs';
import {assistantUploadBytes,createInputAssistant} from './study-input-assistant.mjs';
import {responseExamples} from './web/response-presets.mjs';
import {spadExamples} from './web/spad-presets.mjs';
import {fullbandExamples,firstIonizationExamples,bulkTransportExamples,bulkSweepExamples} from './web/fullband-presets.mjs';import http from 'node:http';import {readFile} from 'node:fs/promises';import {capabilities} from './service.mjs';import {submitJob,waitJob,cancelJob,getJob} from './jobs.mjs';import {branchingExamples} from './web/branching-presets.mjs';import {parseUniqueJson} from './web/structured-inputs.mjs';
const assets=new Map([['/','web/study.html'],['/study.mjs','web/study.mjs'],['/study-chart.mjs','web/study-chart.mjs'],['/study-tables.mjs','core/study-tables.mjs'],['/study.css','web/study.css'],['/study-guide','STUDY_GUIDE.md'],['/research-tools','web/index.html'],['/app.mjs','web/app.mjs'],['/style.css','web/style.css'],['/structured-inputs.mjs','web/structured-inputs.mjs'],['/input-errors.mjs','web/input-errors.mjs'],['/fullband-guide','FULLBAND_GUIDE.md'],['/completion-status','research/COMPLETION_RESULTS.md'],['/spad-guide','research/SPAD_VALIDATION.md'],['/spad-comparison.png','research/spad-comparison.png'],['/gamma-fig7-comparison.png','research/gamma-fig7-comparison.png'],['/gamma-fig8b-comparison.png','research/gamma-fig8b-comparison.png'],['/continued-transport.png','research/fig8-continuation/comparison.png'],['/guide','GUIDE.md'],['/test-guide','TEST_GUIDE.md']]);
assets.set('/study-display.mjs','web/study-display.mjs');
assets.set('/study-help.mjs','web/study-help.mjs');
assets.set('/study-walkthrough.mjs','web/study-walkthrough.mjs');
assets.set('/study-assistant.mjs','web/study-assistant.mjs');
assets.set('/study-input-draft.mjs','core/study-input-draft.mjs');
assets.set('/study-input-contract.mjs','core/study-input-contract.mjs');
assets.set('/study-measurements.mjs','core/study-measurements.mjs');
const inputAssistant=createInputAssistant();
let port=Number(process.env.PORT||0);
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
 const workbook=(name,bytes)=>{res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="'+name+'"'});res.end(bytes);};
 const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
 try{
  const u=new URL(req.url,'http://127.0.0.1');
  if(req.method==='GET'&&u.pathname==='/api/study/template')return workbook('pbs-input-template.xlsx',makeWorkbook({},true));
  if(req.method==='GET'&&u.pathname==='/api/study/catalog')return json(200,sectionPresets);
  if(req.method==='GET'&&u.pathname==='/api/study/preset')return json(200,studyPreset(u.searchParams.get('id')??'blank'));
  if(req.method==='GET'&&u.pathname==='/api/study/assistant')return json(200,inputAssistant.publicConfig());
  if(req.method==='GET'&&u.pathname==='/api/capabilities')return json(200,capabilities);
  if(req.method==='GET'&&u.pathname==='/api/examples')return json(200,[...branchingExamples(),...fullbandExamples(),...firstIonizationExamples(),...bulkTransportExamples(),...bulkSweepExamples(),...spadExamples(),...responseExamples()]);
  if(req.method==='GET'&&u.pathname==='/api/health')return json(200,{app:'transport-recurrence-lab',version:capabilities.version});
  if(req.method==='POST'){
   if(req.headers.origin&&![`http://127.0.0.1:${port}`,`http://localhost:${port}`].includes(req.headers.origin))return json(403,{error:'허용되지 않은 origin'});
   if(u.pathname.startsWith('/api/study/assistant/')){
    const route=u.pathname.split('/').at(-1),id=u.searchParams.get('id');
    if(route==='session')return json(201,inputAssistant.create());
    if(route==='close'){inputAssistant.close(id);return json(200,{closed:true});}
    if(route==='remove'){inputAssistant.remove(id,u.searchParams.get('file'));return json(200,{removed:true});}
    if(route==='attach'){
     const format=u.searchParams.get('format');
     if(!Object.hasOwn(assistantUploadBytes,format))return json(415,{error:'PPTX, XLSX, CSV, TSV 파일을 첨부하세요.'});
     let size=0;
     const chunks=[];
     for await(const chunk of req){
      size+=chunk.length;
      if(size>assistantUploadBytes[format])return json(413,{error:'첨부 파일이 용량 한도를 넘었습니다.'});
      chunks.push(chunk);
     }
     return json(200,inputAssistant.attach(id,format,Buffer.concat(chunks),u.searchParams.get('name')));
    }
    if(route==='chat'){
     if(!(req.headers['content-type']||'').startsWith('application/json'))return json(415,{error:'application/json 필요'});
     let size=0;
     const chunks=[];
     for await(const chunk of req){
      size+=chunk.length;
      if(size>4e6)return json(413,{error:'현재 입력 표가 너무 큽니다. 시료를 나누어 확인하세요.'});
      chunks.push(chunk);
     }
     const controller=new AbortController();
     const abort=()=>{if(!res.writableEnded)controller.abort();};
     res.once('close',abort);
     try{
      const result=await inputAssistant.chat(id,parseUniqueJson(Buffer.concat(chunks).toString('utf8')),controller.signal);
      if(!res.destroyed)return json(200,result);
      return;
     }finally{res.off('close',abort);}
    }
    return json(404,{error:'Not found'});
   }
   if(u.pathname==='/api/study/import'){
    const format=u.searchParams.get('format');
    if(!Object.hasOwn(uploadBytes,format))return json(400,{error:'PPTX 또는 XLSX가 필요합니다.'});
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>uploadBytes[format])return json(413,{error:'입력 파일이 용량 한도를 넘었습니다.'});chunks.push(chunk);}
    const data=Buffer.concat(chunks);
    const filename=u.searchParams.get('name')??(format==='pptx'?'데이터 set.pptx':'연구 데이터.xlsx');
    if(u.searchParams.get('project')==='1'){
     if(format==='xlsx')return json(200,loadStudyProjectWorkbook(data,filename));
     return json(200,{tables:loadEqeDeck(data,filename),source:filename});
    }
    return json(200,format==='pptx'?loadEqeDeck(data,filename):loadWorkbook(data));
   }
   if(u.pathname==='/api/study/export'){
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>16e6)return json(413,{error:'한 시료씩 나눠 Excel을 저장하세요.'});chunks.push(chunk);}
    const sheets=parseUniqueJson(Buffer.concat(chunks).toString('utf8'));
    return workbook('pbs-study-results.xlsx',makeWorkbook(sheets));
   }
   if(!(req.headers['content-type']||'').startsWith('application/json'))return json(415,{error:'application/json 필요'});
   if(!['/api/run','/api/jobs'].includes(u.pathname)&&!/^\/api\/jobs\/[\w-]+\/cancel$/.test(u.pathname))return json(404,{error:'Not found'});
   const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>4e6)return json(413,{error:'파일/입력은 4 MB 이하여야 합니다.'});chunks.push(c);}
   const body=parseUniqueJson(Buffer.concat(chunks).toString('utf8')||'{}');
   if(u.pathname.endsWith('/cancel'))return json(200,cancelJob(u.pathname.split('/')[3]));
   const job=submitJob(body);if(u.pathname==='/api/jobs')return json(202,job);
   const close=()=>{if(!res.writableEnded)try{cancelJob(job.id);}catch{}};res.once('close',close);const done=await waitJob(job.id);res.off('close',close);if(res.destroyed)return;
   return done.status==='completed'?json(200,done.result):json(400,{error:done.error,status:done.status});
  }
  if(req.method==='GET'&&/^\/api\/jobs\/[\w-]+$/.test(u.pathname))return json(200,getJob(u.pathname.split('/')[3],u.searchParams.get('result')==='1'));
  if(req.method==='GET'&&assets.has(u.pathname)){const file=assets.get(u.pathname),mime=file.endsWith('.png')?'image/png':file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'text/plain';const data=await readFile(new URL('./'+file,import.meta.url));res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'});return res.end(data);}
  return json(404,{error:'Not found'});
 }catch(e){if(res.destroyed)return;if(!res.headersSent)json(400,{error:e.message});else res.end();}
});
server.listen(port,'127.0.0.1',()=>{port=server.address().port;console.log('READY http://127.0.0.1:'+port);process.send?.({type:'ready',port});});
