// Closes Lucy's new body into the one file the ship loads (src/obs/lucy-pack.js opens it).
//
//     node studies/lucy-ginger/pack.mjs
//
// It reads the mixed cat that build.py made (studies/lucy/local/mixed, not in Git) and today's Lucy, who leads her.
// What the check pages work out while they load is worked out here once and carried along: the flesh of every rest, the
// lids and ears, and how the leader stands and sits. A lighter net of triangles for small pictures is made here, too.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {Scene} from 'three';
import {zlibSync} from 'three/addons/libs/fflate.module.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCabinLucy,animateCabinLucy} from '../../src/obs/lucy-cabin.js';
import {prepareLucyFur,dressLucy} from '../../src/obs/lucy-fur.js';
import {readBody,createGingerLucy} from '../../src/obs/lucy-ginger-body.js';
import {createDriver,createGingerMotion,DEEP,DIP,FEAR} from '../../src/obs/lucy-ginger-motion.js';
import {smooth} from '../../src/obs/lucy-ginger-shapes.js';
import {SIZE} from '../../src/obs/lucy-ginger.js';
import {cipher} from '../../src/obs/lucy-pack.js';
import {sizeHead} from './head-size.mjs';
import {joinCoat} from './join-coat.mjs';

globalThis.self??=globalThis;
const LIGHT={body:11000,head:6500};                          // triangles of the lighter net
const here=name=>new URL(name,import.meta.url),lucy=name=>here('../../public/assets/obs/lucy/'+name),mixed=name=>here('../lucy/local/mixed/lucy-mixed-'+name);
const read=url=>{const b=fs.readFileSync(url);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
const glb=name=>new GLTFLoader().parseAsync(read(lucy(name)),'');

// Today's Lucy in her fur, and the new cat after her, as the check pages set them up.
const fur=prepareLucyFur(await glb('lucy-fur.glb')),posture=(({rests,stand,sleep})=>({rests,stand,sleep}))(fur.facts);
const today=createCabinLucy({gltf:await glb('lucy-cabin.glb'),poses:JSON.parse(fs.readFileSync(lucy('lucy-approved.json')))},{random:()=>.5}),dress=dressLucy(today,fur);new Scene().add(today);
const parts=joinCoat(sizeHead(['body','head'].map(name=>({...readBody(read(mixed(name+'.bin'))),map:null,strands:null})))),cat=createGingerLucy(parts);
const driver=createDriver(today,{skin:dress.skin,shapes:fur.shapes}),motion=createGingerMotion(cat,driver,SIZE);
let clock=1000;
const pose=(o,dt=1/30)=>{dress.release();const all={time:clock+=dt,dt,yaw:0,headingControlled:true,facing:1,walkDistance:0,mode:'idle',remaining:60,actionTime:0,...o};animateCabinLucy(today,all);dress.update(all);};
const settle=()=>{for(let i=0;i<90;i++)pose({});},hold=(mode,t)=>{settle();pose({mode,actionTime:t});return driver();};
const start=()=>{settle();for(let t=0;t<FEAR.recoil.at;t+=1/60)pose({fright:smooth(0,.22,t)},1/60);return driver();};
const stride=()=>{settle();for(let i=0;i<60;i++)pose({moving:true,walkDistance:.26*i/30});return driver();};
settle();motion.update(0);
const {shapes,...known}=motion.learn({sit:hold('look',6),sleep:hold('sleep',5),dip:hold('stretch',DIP.at),deep:hold('stretch',DEEP.at),flinch:start(),walk:stride()});

const arrays={},chunks=[];let size=0;
const TYPES={i8:Int8Array,u8:Uint8Array,i16:Int16Array,u16:Uint16Array,f32:Float32Array},TOP={i8:127,i16:32767};
function put(name,type,values,{axes=0}={}){
  let data=values,extra={};
  if(axes){                                                  // rounded to the type's own steps, axis by axis
    const low=Array(axes).fill(Infinity),high=Array(axes).fill(-Infinity);
    for(let i=0;i<values.length;i++){low[i%axes]=Math.min(low[i%axes],values[i]);high[i%axes]=Math.max(high[i%axes],values[i]);}
    // What must stay exactly nought (skin a shape does not touch) does: shapes are measured from nought.
    const from=name.includes('/')?low.map(()=>0):low.map((l,k)=>(l+high[k])/2),scale=low.map((l,k)=>Math.max(high[k]-from[k],from[k]-l,1e-9)/TOP[type]);
    data=Array.from(values,(v,i)=>Math.round((v-from[i%axes])/scale[i%axes]));extra={scale,offset:from};
  }
  const a=TYPES[type].from(data),bytes=new Uint8Array(a.buffer);while(size%4){chunks.push(new Uint8Array(1));size++;}
  arrays[name]={at:size,type,count:a.length,...extra};chunks.push(bytes);size+=bytes.length;
}
// Fewer triangles over the same points (studies/lucy-fur/coarse.py).
function lighter(g,target){
  const at=g.attributes.position,keys=new Map(),place=[],points=[];
  for(let i=0;i<at.count;i++){const p=[at.getX(i),at.getY(i),at.getZ(i)],k=p.map(v=>Math.round(v*1e5)).join();if(!keys.has(k)){keys.set(k,points.length);points.push(p);}place.push(keys.get(k));}
  const index=[];for(let i=0;i<g.index.count;i+=3)index.push([0,1,2].map(k=>g.index.getX(i+k)));
  const p=place.map(k=>points[k]);
  const code='import json,sys;sys.path.insert(0,sys.argv[1]);from coarse import coarse;d=json.load(sys.stdin);print(json.dumps(coarse(d["index"],d["place"],d["p"],[1.]*len(d["p"]),d["target"])))';
  return JSON.parse(execFileSync('python3',['-c',code,fileURLToPath(here('../lucy-fur/'))],{input:JSON.stringify({index,place,p,target}),maxBuffer:1<<28})).flat();
}
const facts=[];
['body','head'].forEach((name,i)=>{
  const {geometry:g,facts:{arrays:_,...own}}=parts[i],a=n=>g.attributes[n].array;facts.push(own);
  put(name+'.skinIndex','u8',a('skinIndex'));put(name+'.skinWeight','u8',a('skinWeight'));put(name+'.coat','u8',a('coat'));
  put(name+'.position','i16',a('position'),{axes:3});put(name+'.normal','i16',a('normal'),{axes:3});put(name+'.comb','i8',a('comb'),{axes:3});
  put(name+'.uv','i16',a('uv'),{axes:2});put(name+'.uv1','i16',a('uv1'),{axes:2});
  const far=lighter(g,LIGHT[name]);put(name+'.index','u16',g.index.array);put(name+'.far','u16',far);
  console.log(name,g.attributes.position.count,'points',g.index.count/3,'triangles, lighter',far.length/3);
  put(name+'.picture','u8',new Uint8Array(read(mixed(name+'-coat.webp'))));
  for(const n in shapes)if(shapes[n][i]){put(`${name}/${n}/shift`,'i16',shapes[n][i].shift,{axes:3});put(`${name}/${n}/tilt`,'i8',shapes[n][i].tilt,{axes:3});}
});
for(const n in shapes)if(shapes[n].tufts)put(`tufts/${n}/shift`,'i16',shapes[n].tufts,{axes:3});

const head=Buffer.from(JSON.stringify({facts:{parts:facts,shapes:Object.keys(shapes),known,posture,nose:dress.nose},arrays})),pad=Buffer.alloc((4-(head.length%4))%4,32),long=Buffer.alloc(4);long.writeUInt32LE(head.length+pad.length);
const plain=Buffer.concat([long,head,pad,...chunks]),tight=zlibSync(plain,{level:9}),nonce=Uint8Array.from(randomBytes(12));
const out=process.argv[2]??fileURLToPath(lucy('lucy-body.bin'));fs.writeFileSync(out,Buffer.concat([nonce,cipher(tight,new Uint32Array(nonce.buffer))]));
console.log(out,(fs.statSync(out).size/1e6).toFixed(2),'MB, open',(plain.length/1e6).toFixed(2),'MB');
