import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {modelDescriptions} from './service.mjs';
import {submitJob,waitJob,cancelJob,getJob} from './jobs.mjs';
import {examples,exampleInfo} from './examples.mjs';
import {paperFigures,paperFigureSource} from './paper-figures.mjs';
const files={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/app.mjs':['app.mjs','text/javascript; charset=utf-8'],'/path.mjs':['path.mjs','text/javascript; charset=utf-8'],'/advanced.mjs':['advanced.mjs','text/javascript; charset=utf-8'],'/advanced.css':['advanced.css','text/css; charset=utf-8'],'/paper-examples.mjs':['paper-examples.mjs','text/javascript; charset=utf-8']};
const port=Number(process.env.PORT||4317);
let boundPort=port;
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  const json=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));};
  try {
    const url=new URL(req.url,'http://127.0.0.1');
    if(req.method==='GET'&&url.pathname==='/branching-guide'){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});return res.end(await readFile(new URL('./BRANCHING_GUIDE.md',import.meta.url)));}
    if(req.method==='GET'&&url.pathname==='/branching-presets.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(await readFile(new URL('./web/branching-presets.mjs',import.meta.url)));}
    if(req.method==='POST'&&(url.pathname==='/api/run'||url.pathname==='/api/jobs'||/^\/api\/jobs\/[^/]+\/cancel$/.test(url.pathname))) {
      if(req.headers.origin&&req.headers.origin!==`http://127.0.0.1:${boundPort}`&&req.headers.origin!==`http://localhost:${boundPort}`)return json(403,{error:'허용되지 않은 origin'});
      if(!(req.headers['content-type']||'').startsWith('application/json'))return json(415,{error:'application/json 필요'});
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>1000000)return json(413,{error:'입력이 너무 큽니다.'});chunks.push(chunk);}const body=Buffer.concat(chunks).toString('utf8');
      if(url.pathname.endsWith('/cancel'))return json(200,cancelJob(url.pathname.split('/')[3]));
      const job=submitJob(JSON.parse(body));
      if(url.pathname==='/api/jobs')return json(202,job);
      const onClose=()=>{if(!res.writableEnded)try{cancelJob(job.id);}catch{}};
      res.once('close',onClose);
      const completed=await waitJob(job.id);res.off('close',onClose);
      if(res.destroyed)return;
      if(completed.status!=='completed')return json(400,{error:completed.error,status:completed.status});
      return json(200,completed.result);
    }
    if(req.method==='GET'&&url.pathname==='/api/models')return json(200,modelDescriptions);
    if(req.method==='GET'&&url.pathname==='/api/paper-figures')return json(200,await paperFigures());
    if(req.method==='GET'&&url.pathname.startsWith('/api/paper-figure-source/')){const p=await paperFigureSource(decodeURIComponent(url.pathname.slice('/api/paper-figure-source/'.length)));res.writeHead(200,{'Content-Type':'image/png'});return res.end(await readFile(p));}
    if(req.method==='GET'&&url.pathname==='/figure-chart.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(await readFile(new URL('./research/graph_validation/svg.mjs',import.meta.url)));}
    if(req.method==='GET'&&['/native-figures.mjs','/structured-inputs.mjs','/input-errors.mjs'].includes(url.pathname)){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});return res.end(await readFile(new URL('./web'+url.pathname,import.meta.url)));}
    if(req.method==='GET'&&url.pathname==='/api/examples')return json(200,examples());
    if(req.method==='GET'&&url.pathname==='/api/example-info')return json(200,exampleInfo());
    if(req.method==='GET'&&/^\/api\/jobs\/[^/]+$/.test(url.pathname))return json(200,getJob(url.pathname.split('/')[3],url.searchParams.get('result')==='1'));
    if(req.method==='GET'&&files[url.pathname]){const [name,mime]=files[url.pathname];res.writeHead(200,{'Content-Type':mime});return res.end(await readFile(new URL('./web/'+name,import.meta.url)));}
    json(404,{error:'Not found'});
  }catch(error){json(400,{error:error.message});}
});
server.listen(port,'127.0.0.1',()=>{
  boundPort=server.address().port;
  console.log(`PbS Research Lab: http://127.0.0.1:${boundPort}`);
  if(process.send)process.send({type:'ready',port:boundPort});
});
