import {Box3,Triangle,Vector3} from 'three';
import {surface} from '../creature-rig.js';

// The parts of him, and how deep one of them lies in another (m): a point is inside where the part takes up more than
// half of the sky round it, open as it is at its joints.
const PARTS={'left forearm':/^L_(elbow|wrist|f|t)/,'right forearm':/^R_(elbow|wrist|f|t)/,'left upper arm':/^L_shoulder/,'right upper arm':/^R_shoulder/,'left thigh':/^L_hip/,'right thigh':/^R_hip/,'left shin':/^L_(knee|ankle|ball)/,'right shin':/^R_(knee|ankle|ball)/,head:/^(head|jaw|sneer|[RL]_(up|low|brow|cheek))$/,trunk:/^(pelvis|spine|chest|neck|throat|[RL]_clavicle)/};
export function depths(actor,step=17){
  const names=Object.keys(PARTS),points=surface(actor),index=actor.creature.body.geometry.index.array,part=points.map(p=>names.findIndex(n=>PARTS[n].test(p.bone))),tris=names.map(()=>[]);
  for(let t=0;t<index.length;t+=3){const k=part[index[t]];if(k>=0&&part[index[t+1]]===k&&part[index[t+2]]===k)tris[k].push(points[index[t]],points[index[t+1]],points[index[t+2]]);}
  const boxes=tris.map(list=>new Box3().setFromPoints(list)),out={},a=new Vector3(),b=new Vector3(),c=new Vector3(),x=new Vector3(),tri=new Triangle(),at=new Vector3();
  const limbs=names.map((n,i)=>i).filter(i=>/arm|head/.test(names[i]));
  for(const i of limbs)for(let j=0;j<names.length;j++){
    // (not where one grows out of the other)
    const [p,q]=[names[i],names[j]];if(i===j||p.split(' ')[0]===q.split(' ')[0]&&/arm/.test(p)&&/arm/.test(q)||/upper|head/.test(p)&&q==='trunk')continue;
    let deep=0;for(let k=0;k<points.length;k+=step){
      if(part[k]!==i||!boxes[j].containsPoint(points[k]))continue;
      let sky=0,near=9;const list=tris[j];for(let t=0;t<list.length;t+=3){a.copy(list[t]).sub(points[k]);b.copy(list[t+1]).sub(points[k]);c.copy(list[t+2]).sub(points[k]);const l=a.length(),m=b.length(),n=c.length();sky+=2*Math.atan2(a.dot(x.crossVectors(b,c)),l*m*n+a.dot(b)*n+b.dot(c)*l+c.dot(a)*m);}
      if(sky/(4*Math.PI)<.6)continue;
      for(let t=0;t<list.length;t+=3){tri.set(list[t],list[t+1],list[t+2]);tri.closestPointToPoint(points[k],at);near=Math.min(near,at.distanceTo(points[k]));}deep=Math.max(deep,near);
    }
    if(deep)out[p+' in '+q]=deep;
  }
  return {deep:out,points};
}
