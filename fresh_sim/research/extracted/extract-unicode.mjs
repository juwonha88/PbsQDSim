import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const dir='로직참고용';
for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.pdf'))){
 const raw=fs.readFileSync(path.join(dir,name)).toString('latin1');
 const objects=new Map([...raw.matchAll(/(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj/g)].map(m=>[+m[1],m[2]]));
 function stream(id){const obj=objects.get(id)||'';let p=obj.indexOf('stream');if(p<0)return '';let start=p+6;if(obj[start]==='\r')start++;if(obj[start]==='\n')start++;let b=Buffer.from(obj.slice(start,obj.lastIndexOf('endstream')).replace(/[\r\n]+$/,''),'latin1');try{if(obj.slice(0,p).includes('FlateDecode'))b=zlib.inflateSync(b);}catch{return '';}return b.toString('latin1');}
 function uni(h){let s='';for(let i=0;i<h.length;i+=4)s+=String.fromCharCode(parseInt(h.slice(i,i+4),16));return s;}
 const cmapCache=new Map();
 function fontMap(id){if(cmapCache.has(id))return cmapCache.get(id);const obj=objects.get(id)||'';const ref=obj.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);const m=new Map();if(ref){const s=stream(+ref[1]);for(const b of s.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))for(const p of b[1].matchAll(/<([\da-f]+)>\s*<([\da-f]+)>/gi))m.set(p[1].toUpperCase(),uni(p[2]));for(const b of s.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)){for(const r of b[1].matchAll(/<([\da-f]+)>\s*<([\da-f]+)>\s*(<([\da-f]+)>|\[([^\]]+)\])/gi)){const a=parseInt(r[1],16),end=parseInt(r[2],16);if(end-a>65536)continue;const values=r[5]?[...r[5].matchAll(/<([\da-f]+)>/gi)].map(v=>uni(v[1])):null;for(let c=a;c<=end;c++){const key=c.toString(16).padStart(r[1].length,'0').toUpperCase();m.set(key,values?values[c-a]:uni((parseInt(r[4],16)+c-a).toString(16).padStart(r[4].length,'0')));}}}}cmapCache.set(id,m);return m;}
 function literal(s){return s.replace(/\\([0-7]{1,3}|[\s\S])/g,(_,v)=>/^[0-7]/.test(v)?String.fromCharCode(parseInt(v,8)):({n:'\n',r:'\r',t:'\t',b:'\b',f:'\f','\n':'','\r':''}[v]??v));}
 function decode(token,map){const bytes=token[0]==='<'?Buffer.from(token.slice(1,-1).replace(/\s/g,''),'hex'):Buffer.from(literal(token.slice(1,-1)),'latin1');if(!map.size)return bytes.toString('latin1');const hex=bytes.toString('hex').toUpperCase();const lens=[...new Set([...map.keys()].map(k=>k.length))].sort((a,b)=>b-a);let s='';for(let i=0;i<hex.length;){let found=false;for(const n of lens){let c=map.get(hex.slice(i,i+n));if(c!==undefined){s+=c;i+=n;found=true;break;}}if(!found){s+=String.fromCharCode(parseInt(hex.slice(i,i+2),16));i+=2;}}return s;}
 const catalog=[...objects].find(([id,b])=>/\/Type\s*\/Catalog\b/.test(b));let pageIds=[];
 function walk(id){const b=objects.get(id)||'';if(/\/Type\s*\/Page\b/.test(b)){pageIds.push(id);return;}const kids=b.match(/\/Kids\s*\[([^\]]*)\]/);if(kids)for(const m of kids[1].matchAll(/(\d+)\s+\d+\s+R/g))walk(+m[1]);}
 if(catalog){let ref=catalog[1].match(/\/Pages\s+(\d+)\s+\d+\s+R/);if(ref)walk(+ref[1]);}if(!pageIds.length)pageIds=[...objects].filter(([id,b])=>/\/Type\s*\/Page\b/.test(b)).map(([id])=>id);
 let output='';for(const [index,id]of pageIds.entries()){const body=objects.get(id);let resources=body;const resref=body.match(/\/Resources\s+(\d+)\s+\d+\s+R/);if(resref)resources=objects.get(+resref[1]);const fonts=new Map([...resources.matchAll(/\/(F[\w]+)\s+(\d+)\s+\d+\s+R/g)].map(m=>[m[1],fontMap(+m[2])]));const refs=body.match(/\/Contents\s*(\[[\s\S]*?\]|\d+\s+\d+\s+R)/);output+='\n\n=== PDF PAGE '+(index+1)+' / object '+id+' ===\n';if(!refs)continue;
 for(const ref of refs[1].matchAll(/(\d+)\s+\d+\s+R/g)){const s=stream(+ref[1]);let font=new Map();const rx=/\/(F[\w]+)\s+[\d.]+\s+Tf|(\((?:\\[\s\S]|[^\\()])*\)|<[^<>]*>)\s*Tj|\[([\s\S]*?)\]\s*TJ|(?:[-\d.]+\s+){2}(?:Td|TD)\b|(?:[-\d.]+\s+){6}Tm\b|\bET\b/g;for(const m of s.matchAll(rx)){if(m[1])font=fonts.get(m[1])||new Map();else if(m[2])output+=decode(m[2],font);else if(m[3]){for(const v of m[3].matchAll(/\((?:\\[\s\S]|[^\\()])*\)|<[^<>]*>|-?\d+(?:\.\d+)?/g)){if(v[0][0]==='('||v[0][0]==='<')output+=decode(v[0],font);else if(+v[0]<-100)output+=' ';}}else output+='\n';}}
 }
 const out='fresh_sim/research/extracted/'+name+'.unicode.txt';fs.writeFileSync(out,output);console.log(out,pageIds.length,output.length);
}

