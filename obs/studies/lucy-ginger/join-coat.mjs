// The coat where Lucy's head goes over into her body. pack.mjs calls this on the parts in memory, after head-size.mjs.
//
// Two skins lie over each other at the foot of her neck, and each ends under the other. build.py thins the hair of each
// by the height along the neck alone, but on her breast the head's skin comes out from under the body's lower down than
// that: its last centimetre lay open with next to no hair, and a pale line ran across her breast like the hem of a bib.
// Here the hair goes by what is seen: full where a skin lies open, and gone only once it is under the other.
import {Triangle,Vector3} from 'three';
import {smooth} from '../../src/obs/lucy-ginger-shapes.js';

const ROOT=[.165,.030],ALONG=[.685,.728],REGION=[.010,.062];  // along the neck from inside the breast, in metres, as in build.py
const FULL={head:.047,body:.040};                             // from here up (head) and down (body) build.py left the hair as it was
const SUNK=[-.0022,-.0006];                                   // so far under the other skin it has no hair, and all of it

export function joinCoat(parts){
  const s=p=>(p.y-ROOT[0])*ALONG[0]+(p.z-ROOT[1])*ALONG[1];
  const skins=parts.map(({geometry:g})=>{
    const {position,normal,coat}=g.attributes,at=[],out=[],how=[];
    for(let i=0;i<position.count;i++){at.push(new Vector3().fromBufferAttribute(position,i));out.push(new Vector3().fromBufferAttribute(normal,i));how.push(s(at[i]));}
    const index=g.index.array,faces=[];
    for(let t=0;t<index.length;t+=3){const f=[index[t],index[t+1],index[t+2]];if(f.some(i=>how[i]>REGION[0]-.01&&how[i]<REGION[1]+.01))faces.push({t:new Triangle(...f.map(i=>at[i])),n:f.reduce((a,i)=>a.add(out[i]),new Vector3()).normalize(),c:f.reduce((a,i)=>a.add(at[i]),new Vector3()).multiplyScalar(1/3)});}
    return {at,how,coat,faces,was:coat.array.slice()};
  });
  const hit=new Vector3(),d=new Vector3();
  // How far a point stands out over a skin (below nought: under it); undefined where that skin is not near.
  const over=(p,{faces})=>{let near=.02,h;for(const f of faces){if(f.c.distanceToSquared(p)>9e-4)continue;f.t.closestPointToPoint(p,hit);d.copy(p).sub(hit);const l=d.length();if(l<near-1e-7){near=l;h=d.dot(f.n);}}return h;};
  const told={};
  skins.forEach((mine,k)=>{
    const other=skins[1-k],head=k===1,name=head?'head':'body',size=mine.coat.itemSize;
    const whole=skins.flatMap((o,j)=>o.at.flatMap((p,i)=>o.how[i]>REGION[0]-.01&&o.how[i]<REGION[1]+.01&&(j?o.how[i]>FULL.head:o.how[i]<FULL.body)?[[p,o.was[i*size],o.was[i*size+1]]]:[]));
    let open=0,changed=0;
    mine.at.forEach((p,i)=>{
      const at=mine.how[i];if(at<REGION[0]||at>REGION[1]||(head?at>FULL.head:at<FULL.body))return;
      let near=Infinity,full;for(const w of whole){const q=w[0].distanceToSquared(p);if(q<near){near=q;full=w;}}
      const h=over(p,other),seen=h===undefined?0:smooth(...SUNK,h);if(seen>.99)open++;
      const hair=Math.round(full[1]*seen),shade=Math.round(mine.was[i*size+1]+(Math.max(full[2],mine.was[i*size+1])-mine.was[i*size+1])*seen);
      if(hair!==mine.was[i*size])changed++;mine.coat.array[i*size]=hair;mine.coat.array[i*size+1]=shade;
    });
    told[name]={open,changed};
  });
  console.log('the join of the coat:',JSON.stringify(told));return parts;
}
