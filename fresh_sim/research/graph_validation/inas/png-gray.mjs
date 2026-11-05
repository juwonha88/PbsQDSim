// Minimal PNG grayscale reader for the unchanged embedded source rasters.
import fs from 'node:fs';
import zlib from 'node:zlib';
export function readGray(file){
 const b=fs.readFileSync(file);let width,height,depth,color,interlace,idat=[];
 for(let p=8;p<b.length;){const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8),data=b.subarray(p+8,p+8+n);if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);depth=data[8];color=data[9];interlace=data[12];}if(type==='IDAT')idat.push(data);p+=n+12;}
 if(depth!==8||color!==0||interlace!==0)throw Error('Expected noninterlaced 8-bit grayscale source PNG');
 const raw=zlib.inflateSync(Buffer.concat(idat)),pixels=Buffer.alloc(width*height);
 function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
 let p=0;for(let y=0;y<height;y++){const filter=raw[p++];for(let x=0;x<width;x++){const index=y*width+x,a=x?pixels[index-1]:0,above=y?pixels[index-width]:0,c=x&&y?pixels[index-width-1]:0;let v=raw[p++];if(filter===1)v+=a;else if(filter===2)v+=above;else if(filter===3)v+=Math.floor((a+above)/2);else if(filter===4)v+=paeth(a,above,c);else if(filter!==0)throw Error('Unknown PNG filter');pixels[index]=v&255;}}
 return{width,height,pixels,at:(x,y)=>pixels[Math.round(y)*width+Math.round(x)]};
}
export function verticalRuns(image,x,minY,maxY){
 const runs=[];let start=null;
 for(let y=minY;y<=maxY;y++){const on=image.at(x,y)>=128;if(on&&start===null)start=y;if((!on||y===maxY)&&start!==null){const end=on&&y===maxY?y:y-1;if(end-start>=1)runs.push({from:start,to:end,center:(start+end)/2,width:end-start+1});start=null;}}
 return runs;
}
