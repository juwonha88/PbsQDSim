import fs from 'node:fs';import zlib from 'node:zlib';import path from 'node:path';
function decodeLiteral(s){return s.replace(/\\([0-7]{1,3}|[\s\S])/g,(_,v)=>/^[0-7]/.test(v)?String.fromCharCode(parseInt(v,8)):({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f','\n':'','\r':''}[v]??v));}
for(const name of fs.readdirSync('로직참고용').filter(n=>n.endsWith('.pdf'))){
 const s=fs.readFileSync(path.join('로직참고용',name)).toString('latin1');const objs=new Map([...s.matchAll(/(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj/g)].map(m=>[+m[1],m[2]]));
 const cat=[...objs].find(([id,b])=>/\/Type\s*\/Catalog\b/.test(b));const root=+(cat?.[1].match(/\/Pages\s+(\d+)/)?.[1]??0);const pages=[];function walk(id){const b=objs.get(id)||'';if(/\/Type\s*\/Page\b/.test(b)){pages.push([id,b]);return;}for(const m of (b.match(/\/Kids\s*\[([\s\S]*?)\]/)?.[1]??'').matchAll(/(\d+)\s+\d+\s+R/g))walk(+m[1]);}walk(root);let out='';let pi=0;
 for(const [id,body]of pages){ pi++;out+='\n\n=== PDF PAGE '+pi+' / object '+id+' ===\n';let refs=[];const c=body.match(/\/Contents\s*(\[[\s\S]*?\]|\d+\s+\d+\s+R)/);if(c)refs=[...c[1].matchAll(/(\d+)\s+\d+\s+R/g)].map(x=>+x[1]);
  for(const ref of refs){const b=objs.get(ref);if(!b)continue;const st=b.indexOf('stream');if(st<0)continue;let x=st+6;if(b[x]==='\r')x++;if(b[x]==='\n')x++;let bytes=Buffer.from(b.slice(x,b.lastIndexOf('endstream')).replace(/[\r\n]+$/,''),'latin1');try{if(b.slice(0,st).includes('FlateDecode'))bytes=zlib.inflateSync(bytes);}catch{continue;}let t=bytes.toString('latin1');
   for(const line of t.split(/\r?\n/)){if(/\b(?:Tm|TD|Td|T\*)\b/.test(line))out+='\n';if(!/Tj|TJ|'|"/.test(line))continue;
    const items=[...line.matchAll(/\((?:\\[\s\S]|[^\\()])*\)|-?\d+(?:\.\d+)?/g)];for(const m of items){if(m[0][0]==='(')out+=decodeLiteral(m[0].slice(1,-1));else if(+m[0]<-100)out+=' ';}out+=' ';
   }
  }
 }
 fs.writeFileSync('fresh_sim/research/extracted/'+name+'.txt',out);console.log(name,pages.length,out.length);
}

