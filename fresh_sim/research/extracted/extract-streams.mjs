import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
for (const name of fs.readdirSync('로직참고용').filter(n=>n.endsWith('.pdf'))) {
 const b=fs.readFileSync(path.join('로직참고용',name)); const s=b.toString('latin1'); let out='';
 for (const m of s.matchAll(/(\d+)\s+(\d+)\s+obj\b([\s\S]*?)endobj/g)) {
  const body=m[3], st=body.indexOf('stream'); if(st<0)continue;
  let x=st+6; if(body[x]==='\r')x++; if(body[x]==='\n')x++;
  let end=body.lastIndexOf('endstream');let bytes=Buffer.from(body.slice(x,end).replace(/[\r\n]+$/,''),'latin1');
  try {if(body.slice(0,st).includes('FlateDecode'))bytes=zlib.inflateSync(bytes);}catch{continue;}
  const t=bytes.toString('latin1'); if(t.includes('BT')||t.includes('beginbf'))out+='\n--- OBJ '+m[1]+' ---\n'+t;
 }
 fs.writeFileSync('fresh_sim/research/extracted/'+name+'.streams.txt',out);
 console.log(name,out.length);
}
