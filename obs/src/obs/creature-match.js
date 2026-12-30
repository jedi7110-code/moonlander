// Which place of Curtis each point of the creature's skin was: read from from-curtis.bin, which
// studies/curtis-creature/from-curtis.py makes, and laid out for the graphics card (creature-change.js).
import {BufferAttribute,Vector3} from 'three';

// file: 'MTCH', length of the head, head (JSON), arrays. Every point of the hide: the triangle of his that it lies on
// (of his head, if the top bit is set; ffffffff: none, it starts from his joints alone), where in it, how far off it, and
// the colour he has there.
export function parseMatch(buffer){
  const view=new DataView(buffer);if(view.getUint32(0,true)!==0x4843544d)throw new Error('Not a match of the two skins');
  const length=view.getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,8,length))),at=8+length,n=head.count;
  return {...head,triangle:new Uint32Array(buffer,at,n),place:new Uint16Array(buffer,at+4*n,2*n),off:new Int8Array(buffer,at+8*n,n),tone:new Uint8Array(buffer,at+9*n,3*n)};
}
// Fits only the very skins it was made from.
export const matches=(match,hide,body,face)=>Boolean(match&&match.count===hide.attributes.position.count&&match.body===body?.attributes.position.count&&match.head===face?.attributes.position.count);

// The numbers of an attribute, one point after the other (the creature's file keeps them interleaved).
export function flat(attribute){
  const {count,itemSize}=attribute,out=new Float32Array(count*itemSize),get=['getX','getY','getZ','getW'];
  for(let i=0;i<count;i++)for(let k=0;k<itemSize;k++)out[i*itemSize+k]=attribute[get[k]](i);
  return out;
}
const SCAN_TO_BODY=.055;                                  // the unit of a crew head, in metres
/* For every point of the hide: hisPosition, hisNormal, hisBones, hisWeights, hisTone, hisBlink, hisJaw and the place that the
   pattern in the skin hangs on. rows: {rest, body, head}: where each kind of matrix begins in the palette. */
export function hisSkin(match,hide,{body,index,face},rows){
  const n=hide.attributes.position.count,rest=flat(hide.attributes.position),up=flat(hide.attributes.normal),{skinIndex,skinWeight}=hide.attributes,make=k=>new Float32Array(n*k);
  const out={hisPosition:make(3),hisNormal:make(3),hisBones:make(4),hisWeights:make(4),hisTone:make(4),hisBlink:make(3),hisJaw:make(3),pattern:make(3)},neck=[],its={bones:flat(skinIndex),weights:flat(skinWeight)};
  const morph=face?.morphAttributes.position??[],blink=morph[0]?.array,jaw=morph[1]?.array,sum=new Map();
  for(let i=0;i<n;i++){
    const t=match?match.triangle[i]:0xffffffff;
    if(t===0xffffffff){
      // on the creature's own bones, at his size
      for(let k=0;k<3;k++){out.hisPosition[i*3+k]=out.pattern[i*3+k]=rest[i*3+k];out.hisNormal[i*3+k]=up[i*3+k];}
      for(let k=0;k<4;k++){out.hisBones[i*4+k]=rows.rest+its.bones[i*4+k];out.hisWeights[i*4+k]=its.weights[i*4+k];}
    }else{
      const onHead=t>>>31,g=onHead?face:body,list=onHead?face.index.array:index,at=(t&0x7fffffff)*3,b=match.place[i*2]/65535,c=match.place[i*2+1]/65535,w=[1-b-c,b,c],ids=[list[at],list[at+1],list[at+2]];
      const P=g.attributes.position.array,N=g.attributes.normal,unit=onHead?SCAN_TO_BODY:1,off=match.off[i]*1e-3/2/unit;
      for(let k=0;k<3;k++){
        let p=0,m=0,l=0,j=0;for(let q=0;q<3;q++){p+=w[q]*P[ids[q]*3+k];m+=w[q]*N.getComponent(ids[q],k);if(onHead){l+=w[q]*(blink?.[ids[q]*3+k]??0);j+=w[q]*(jaw?.[ids[q]*3+k]??0);}}
        out.hisNormal[i*3+k]=m;out.hisPosition[i*3+k]=p;out.hisBlink[i*3+k]=l;out.hisJaw[i*3+k]=j;out.pattern[i*3+k]=p*unit;
      }
      const s=1/(Math.hypot(...[0,1,2].map(k=>out.hisNormal[i*3+k]))||1);for(let k=0;k<3;k++){out.hisNormal[i*3+k]*=s;out.hisPosition[i*3+k]+=off*out.hisNormal[i*3+k];}
      if(onHead){out.hisBones[i*4]=rows.head;out.hisWeights[i*4]=1;neck.push({i,ids,w,off});}
      else{
        const {skinIndex:si,skinWeight:sw}=g.attributes;sum.clear();
        for(let q=0;q<3;q++)for(let k=0;k<4;k++){const x=w[q]*sw.getComponent(ids[q],k);if(x>0){const o=si.getComponent(ids[q],k);sum.set(o,(sum.get(o)??0)+x);}}
        const best=[...sum].sort((a,b)=>b[1]-a[1]).slice(0,4),all=best.reduce((a,b)=>a+b[1],0)||1;
        best.forEach(([o,x],k)=>{out.hisBones[i*4+k]=rows.body+o;out.hisWeights[i*4+k]=x/all;});
      }
    }
    for(let k=0;k<3;k++){const v=(match?.tone[i*3+k]??90)/255;out.hisTone[i*4+k]=v*v;}
    out.hisTone[i*4+3]=1;
  }
  const set=(name,size)=>hide.setAttribute(name,new BufferAttribute(out[name],size));
  set('hisPosition',3);set('hisNormal',3);set('hisBones',4);set('hisWeights',4);set('hisTone',4);set('hisBlink',3);set('hisJaw',3);
  return {pattern:out.pattern,neck};
}
// His neck is bent point by point as he turns his head (milo-neck.js): the hide that lies on it goes along.
export function followNeck(hide,face,neck){
  const {hisPosition,hisNormal}=hide.attributes,P=face.attributes.position.array,N=face.attributes.normal.array;
  for(const {i,ids,w,off}of neck)for(let k=0;k<3;k++){
    const n=w[0]*N[ids[0]*3+k]+w[1]*N[ids[1]*3+k]+w[2]*N[ids[2]*3+k];hisNormal.array[i*3+k]=n;
    hisPosition.array[i*3+k]=w[0]*P[ids[0]*3+k]+w[1]*P[ids[1]*3+k]+w[2]*P[ids[2]*3+k]+off*n;
  }
  hisPosition.needsUpdate=hisNormal.needsUpdate=true;
}

// The nearest of many points, by a grid of cells. use: which points are in it at all.
export class Nearest{
  constructor(points,cell=.015,use=null){
    const n=points.length/3,low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity],ids=[],seen=new Set();
    for(let i=0;i<n;i++){
      if(use&&!use(i))continue;
      // (points at the seams of the pictures are there twice)
      const key=Math.round(points[i*3]*5e3)*4e9+Math.round(points[i*3+1]*5e3)*6e4+Math.round(points[i*3+2]*5e3);if(seen.has(key))continue;seen.add(key);ids.push(i);
      for(let k=0;k<3;k++){low[k]=Math.min(low[k],points[i*3+k]);high[k]=Math.max(high[k],points[i*3+k]);}
    }
    const size=low.map((l,k)=>Math.floor((high[k]-l)/cell)+1),begin=new Uint32Array(size[0]*size[1]*size[2]+1),of=new Uint32Array(ids.length),at=i=>(Math.floor((points[i*3]-low[0])/cell)*size[1]+Math.floor((points[i*3+1]-low[1])/cell))*size[2]+Math.floor((points[i*3+2]-low[2])/cell);
    for(const i of ids)begin[at(i)+1]++;for(let k=1;k<begin.length;k++)begin[k]+=begin[k-1];
    const next=begin.slice();for(const i of ids)of[next[at(i)]++]=i;
    Object.assign(this,{points,cell,low,size,begin,of});
  }
  // allowed: by the point, whether it counts (an array); reach: how far to look
  find(x,y,z,allowed=null,reach=.30){
    const {points,cell,low,size:[X,Y,Z],begin,of}=this,cx=Math.floor((x-low[0])/cell),cy=Math.floor((y-low[1])/cell),cz=Math.floor((z-low[2])/cell),far=Math.ceil(reach/cell);let best=-1,least=reach*reach;
    const look=(a,b,from,to)=>{
      if(a<0||a>=X||b<0||b>=Y||to<0||from>=Z)return;const row=(a*Y+b)*Z,end=begin[row+Math.min(to,Z-1)+1];
      for(let k=begin[row+Math.max(from,0)];k<end;k++){const i=of[k];if(allowed&&!allowed[i])continue;const u=points[i*3]-x,v=points[i*3+1]-y,w=points[i*3+2]-z,d=u*u+v*v+w*w;if(d<least){least=d;best=i;}}
    };
    for(let r=0;r<=far;r++){
      if(best>=0&&((r-1)*cell)**2>least)break;
      for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
        if(Math.abs(a)===r||Math.abs(b)===r)look(cx+a,cy+b,cz-r,cz+r);
        else{look(cx+a,cy+b,cz-r,cz-r);if(r)look(cx+a,cy+b,cz+r,cz+r);}
      }
    }
    return best;
  }
}
