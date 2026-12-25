// Lucy's body as the ship carries it: one closed file, written by studies/lucy-ginger/pack.mjs and read only here.
//
// The cat is built on models whose terms ask that nobody can open them or take them out of the program that shows
// them, so there is no model file: points, pictures and shapes are rounded, squeezed and enciphered together. What a
// browser can draw can in the end be read out of it; this keeps the cat from lying about as a file for the taking.
import {unzlibSync} from 'three/addons/libs/fflate.module.js';

const KEY=Uint32Array.from([0x6c756379,0x9e3779b9,0x7f4a7c15,0xf39cc060,0x5cedc834,0x1082276b,0xf3a27251,0xf86c6a11]);
// ChaCha20 (RFC 8439). The same call closes and opens; crypto.subtle is missing where the ship is served without TLS.
export function cipher(data,nonce,key=KEY){
  const state=new Uint32Array(16),x=new Uint32Array(16),pad=new Uint8Array(x.buffer),out=new Uint8Array(data.length);
  state.set([0x61707865,0x3320646e,0x79622d32,0x6b206574]);state.set(key,4);state.set(nonce,13);
  const turn=(a,b,c,d)=>{
    x[a]+=x[b];let v=x[d]^x[a];x[d]=v<<16|v>>>16;x[c]+=x[d];v=x[b]^x[c];x[b]=v<<12|v>>>20;
    x[a]+=x[b];v=x[d]^x[a];x[d]=v<<8|v>>>24;x[c]+=x[d];v=x[b]^x[c];x[b]=v<<7|v>>>25;
  };
  for(let at=0;at<data.length;at+=64){
    x.set(state);
    for(let i=0;i<10;i++){turn(0,4,8,12);turn(1,5,9,13);turn(2,6,10,14);turn(3,7,11,15);turn(0,5,10,15);turn(1,6,11,12);turn(2,7,8,13);turn(3,4,9,14);}
    for(let i=0;i<16;i++)x[i]+=state[i];
    const n=Math.min(64,data.length-at);for(let i=0;i<n;i++)out[at+i]=data[at+i]^pad[i];
    state[12]++;
  }
  return out;
}

const TYPES={i8:Int8Array,u8:Uint8Array,i16:Int16Array,u16:Uint16Array,f32:Float32Array};
// Hands back what the file tells (facts) and take(name), which reads one of its arrays.
export function openPack(buffer){
  const file=new Uint8Array(buffer),plain=unzlibSync(cipher(file.subarray(12),new Uint32Array(file.slice(0,12).buffer)));
  const long=new DataView(plain.buffer,plain.byteOffset).getUint32(0,true),{facts,arrays}=JSON.parse(new TextDecoder().decode(plain.subarray(4,4+long)));
  return {facts,names:Object.keys(arrays),take(name){
    const {at,type,count,scale,offset}=arrays[name],T=TYPES[type],from=plain.byteOffset+4+long+at,raw=new T(plain.buffer.slice(from,from+count*T.BYTES_PER_ELEMENT));
    if(!scale)return raw;
    // Rounded numbers: each of the array's axes has a scale and a middle of its own.
    const n=scale.length,out=new Float32Array(count);for(let i=0;i<count;i++)out[i]=raw[i]*scale[i%n]+offset[i%n];return out;
  }};
}
