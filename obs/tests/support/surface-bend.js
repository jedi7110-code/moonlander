// Where a limb's surface bends (no test itself). A forearm, a shin or a trouser leg between its joints is
// a straight tube: carried back by its bone, the line through the middle of its sections must lie as it
// did at rest. What it swings by there is bending where there is no joint - an octopus's arm.
import {Matrix4,Quaternion,Vector3} from 'three';

const DEG=180/Math.PI;
// part: {mesh, bone (the driver it should go with), of: vertex -> belongs to it, from, to (heights at rest), step}
export function tube({mesh,bone,of,from,to,step=.03}){
  const {position}=mesh.geometry.attributes,rings=[];
  for(let y=from;y<=to+1e-9;y+=step)rings.push([]);
  const p=new Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);const k=Math.round((p.y-from)/step);
    if(k>=0&&k<rings.length&&Math.abs(p.y-from-k*step)<step*.45&&of(p,i))rings[k].push(i);
  }
  return {mesh,bone,rings};
}
const into=new Matrix4(),v=new Vector3(),turn=new Quaternion();
// the middle of each section, seen from the bone
export function middles({mesh,bone,rings}){
  into.copy(bone.matrixWorld).invert().multiply(mesh.matrixWorld);
  return rings.map(ring=>{
    // (the middle of the outline, not of the points: they are packed closer on one side than on another)
    const low=new Vector3(9,9,9),high=low.clone().negate();
    for(const i of ring){mesh.getVertexPosition(i,v).applyMatrix4(into);low.min(v);high.max(v);}
    return low.add(high).multiplyScalar(.5);
  });
}
// How far, in degrees, the line through the middles leans away from how it lay at rest, section by section.
export function strays(rest,now){
  const out=[];for(let k=1;k<now.length-1;k++){const a=rest[k+1].clone().sub(rest[k-1]),b=now[k+1].clone().sub(now[k-1]);out.push(a.angleTo(b)*DEG);}
  return out;
}
