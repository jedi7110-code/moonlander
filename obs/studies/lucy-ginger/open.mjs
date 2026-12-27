// Takes Lucy apart again: writes the parts pack.mjs closed into one file, in the form build.py gives them.
//
//     git show 0dea483:obs/public/assets/obs/lucy/lucy-body.bin > FILE
//     node studies/lucy-ginger/open.mjs FILE studies/lucy/local/third
//
// For a Mac without the licensed models. What comes out stays out of Git, as they do. Points are as exact as the
// closed file keeps them (a few thousandths of a millimetre).
import fs from 'node:fs';
import path from 'node:path';
import {openPack} from '../../src/obs/lucy-pack.js';

const [file,to]=process.argv.slice(2),b=fs.readFileSync(file),{facts,take}=openPack(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
const SIZES={skinIndex:4,skinWeight:4,position:3,normal:3,uv:2,uv1:2,comb:3,coat:3},NAMES={Float32Array:'float32',Uint8Array:'uint8',Uint32Array:'uint32'};
fs.mkdirSync(to,{recursive:true});
['body','head'].forEach((name,i)=>{
  const table={},chunks=[];let size=0;
  const put=(key,a,n)=>{while(size%4){chunks.push(Buffer.alloc(1));size++;}table[key]={at:size,type:NAMES[a.constructor.name],size:n,count:a.length/n};const c=Buffer.from(a.buffer,a.byteOffset,a.byteLength);chunks.push(c);size+=c.length;};
  for(const a in SIZES)put(a,take(`${name}.${a}`),SIZES[a]);
  put('index',Uint32Array.from(take(name+'.index')),1);
  let head=Buffer.from(JSON.stringify({...facts.parts[i],arrays:table}));head=Buffer.concat([head,Buffer.alloc((4-head.length%4)%4,32)]);
  const long=Buffer.alloc(4);long.writeUInt32LE(head.length);
  fs.writeFileSync(path.join(to,`lucy-mixed-${name}.bin`),Buffer.concat([long,head,...chunks]));
  fs.writeFileSync(path.join(to,`lucy-mixed-${name}-coat.webp`),take(name+'.picture'));
  console.log(name,table.position.count,'points',table.index.count/3,'triangles');
});
