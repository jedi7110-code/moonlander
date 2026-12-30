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
// The front of each section, seen from the bone: the upper line of a thigh one sees, and the front of a shin. (Trousers with room
// in them hang down under a level thigh, and take the middle of it along: that is no bend.)
export function fronts({mesh,bone,rings}){
  into.copy(bone.matrixWorld).invert().multiply(mesh.matrixWorld);
  return rings.map(ring=>{
    const depth=[];let high=0;for(const i of ring){mesh.getVertexPosition(i,v).applyMatrix4(into);depth.push(v.z);high+=v.y;}
    depth.sort((a,b)=>b-a);return new Vector3(0,high/ring.length,(depth[0]+depth[1]+depth[2]+depth[3])/4);
  });
}
// How far, in degrees, the line through the middles leans away from how it lay at rest, section by section (reach: to how many
// sections on either side it is drawn; over one of them a fold of the cloth counts for as much as a bend).
export function strays(rest,now,reach=1){
  const out=[];for(let k=reach;k<now.length-reach;k++){const a=rest[k+reach].clone().sub(rest[k-reach]),b=now[k+reach].clone().sub(now[k-reach]);out.push(a.angleTo(b)*DEG);}
  return out;
}
