// How deep one boot of a figure stands in the other (m): the boots' own shape, below y=.016 with the foot and above it with the
// shin (flexCrewBoot), cut into sections every 8 mm.
import {Matrix4,Vector3} from 'three';
import {crewBoot} from '../../src/obs/crew-boots.js';
import {pullOnBoots} from './boots.js';

const SPLIT=.016,LOW=-.108,EVERY=.008,SECTIONS=32;
function hull(points){
  if(points.length<3)return [];
  const sorted=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),turn=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const half=list=>{const way=[];for(const p of list){while(way.length>1&&turn(way.at(-2),way.at(-1),p)<=0)way.pop();way.push(p);}way.pop();return way;};
  return [...half(sorted),...half([...sorted].reverse())];
}
// how far inside a convex outline (x,z) is; below 0 outside
export function depthIn(outline,x,z){
  if(outline.length<3)return -1;
  let depth=Infinity;
  outline.forEach((a,i)=>{const b=outline[(i+1)%outline.length],ex=b[0]-a[0],ez=b[1]-a[1],n=Math.hypot(ex,ez);if(n>1e-7)depth=Math.min(depth,(ex*(z-a[1])-ez*(x-a[0]))/n);});
  return depth;
}
let shapes=null;
function boots(){
  if(shapes)return shapes;
  pullOnBoots('');shapes={};
  for(const side of [1,-1]){
    const at=crewBoot(side).geometry.attributes.position,points=Array.from({length:at.count},(_,i)=>new Vector3().fromBufferAttribute(at,i));
    shapes[side]={points:points.filter((_,i)=>i%Math.max(1,Math.floor(points.length/450))===0),
      sections:Array.from({length:SECTIONS},(_,k)=>hull(points.filter(p=>Math.abs(p.y-LOW-k*EVERY)<.006).map(p=>[p.x,p.z])))};
  }
  return shapes;
}
export function bootsOverlap(root){
  const shape=boots(),legs=root.userData.legs.map(({side,boot,knee})=>({side,foot:boot.matrixWorld,shin:knee.matrixWorld.clone().multiply(new Matrix4().makeTranslation(boot.position.x,boot.position.y,boot.position.z))}));
  const at=legs.map(l=>new Vector3().setFromMatrixPosition(l.foot));if(at[0].distanceTo(at[1])>.30)return 0;
  let worst=0;
  for(const [a,b]of [[legs[0],legs[1]],[legs[1],legs[0]]]){
    const into={foot:b.foot.clone().invert(),shin:b.shin.clone().invert()};
    for(const p of shape[a.side].points){
      const world=p.clone().applyMatrix4(p.y>SPLIT?a.shin:a.foot);
      for(const part of ['foot','shin']){
        const q=world.clone().applyMatrix4(into[part]),section=shape[b.side].sections[Math.round((q.y-LOW)/EVERY)];
        if((part==='foot')===(q.y<=SPLIT)&&section)worst=Math.max(worst,depthIn(section,q.x,q.z));
      }
    }
  }
  return worst;
}
