// How large Lucy's head is on her body. pack.mjs calls this on the parts that build.py, face.py and paws.py made, and
// leaves those as they are, so that it may run any number of times.
//
// Beside photographs of five cats from the side her head was a third too long for her trunk (review/head-size.png).
// The head is drawn in as a whole towards the joint it turns on: eyes, nose, mouth, ears, coat and hair keep their
// proportions to each other. Along the neck the change fades out, and where body and head are one surface
// (HOLD in build.py) nothing moves. No point is added and no bone moves.
import {Vector3} from 'three';
import {EARS as EAR,smooth} from '../../src/obs/lucy-ginger-shapes.js';

export const HEAD_SIZE=.87;
const ROOT=[.165,.030],ALONG=[.685,.728],FROM=.052,TO=.115;    // along the neck from inside the breast, in metres, as in build.py

export function sizeHead(parts,size=HEAD_SIZE){
  const [,,...j]=parts.find(p=>p.facts.eyes).facts.bones.find(b=>b[0]==='Bone.004'),joint=new Vector3(...j);
  const share=p=>1-(1-size)*smooth(FROM,TO,(p.y-ROOT[0])*ALONG[0]+(p.z-ROOT[1])*ALONG[1]);
  const go=p=>{const k=share(p);return p.clone().sub(joint).multiplyScalar(k).add(joint);};
  const E=2e-4,axes=[[1,0,0],[0,1,0],[0,0,1]].map(a=>new Vector3(...a).multiplyScalar(E));
  // How a small step from p comes out: the three columns of the change there.
  const steps=p=>axes.map(a=>go(p.clone().add(a)).sub(go(p.clone().sub(a))).divideScalar(2*E));
  for(const {geometry:g,facts} of parts){
    const {position,normal,comb,coat}=g.attributes,p=new Vector3(),n=new Vector3(),c=new Vector3();
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);const k=share(p);if(k===1)continue;
      const [x,y,z]=steps(p);n.fromBufferAttribute(normal,i);c.fromBufferAttribute(comb,i);
      // A normal goes by the cross products of the steps, a hair by the steps themselves.
      const m=new Vector3().crossVectors(y,z).multiplyScalar(n.x).addScaledVector(new Vector3().crossVectors(z,x),n.y).addScaledVector(new Vector3().crossVectors(x,y),n.z).normalize();
      const long=c.length(),lie=x.clone().multiplyScalar(c.x).addScaledVector(y,c.y).addScaledVector(z,c.z);lie.addScaledVector(m,c.dot(n)*k-lie.dot(m));if(lie.lengthSq()>1e-12)lie.setLength(long);
      const q=go(p);position.setXYZ(i,q.x,q.y,q.z);normal.setXYZ(i,m.x,m.y,m.z);comb.setXYZ(i,lie.x,lie.y,lie.z);
      coat.array[i*coat.itemSize]=Math.round(coat.array[i*coat.itemSize]*k);                          // the hair's length
    }
    g.computeBoundingSphere();if(!facts.eyes)continue;
    const move=a=>{const q=go(new Vector3(...a));a.splice(0,3,...q.toArray().map(v=>+v.toFixed(6)));};
    for(const side of 'LR'){move(facts.eyes[side].at);facts.eyes[side].r=+(facts.eyes[side].r*size).toFixed(6);facts.whiskers[side].forEach(move);facts.tufts[side].forEach(move);}
    facts.head=(facts.head??1)*size;
    const root=[...EAR.root];move(root);facts.ears={root,over:EAR.over*size};                         // where the ears bend (lucy-ginger-shapes.js)
  }
  return parts;
}
