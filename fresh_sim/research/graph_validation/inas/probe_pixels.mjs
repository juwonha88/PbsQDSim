import {readGray,verticalRuns} from './png-gray.mjs';
import {fileURLToPath} from 'node:url';
const source=fileURLToPath(new URL('source/',import.meta.url));
const alpha=readGray(source+'page-06-image-01.png');
for(const u of [.25,.35,.45,.55,.65,.75,.85,.95,1.05,1.15,1.25,1.35,1.45,1.55,1.65]){const x=Math.round(247+u*(1809-247)/2);console.log('alpha',u,x,verticalRuns(alpha,x,380,800));}
const m=readGray(source+'page-07-image-01.png');
for(const E of [1,1.5,2,2.5,3,3.5,4,4.5,5]){const x=Math.round(406+E*(1540-406)/6);console.log('gain',E,x,verticalRuns(m,x,150,1050));}
const f=readGray(source+'page-05-image-01.png');
for(const M of [4,6,8,10,12,14,16,18]){const x=Math.round(521+(M-5)*(1642-521)/15);console.log('noise',M,x,verticalRuns(f,x,630,850));}
