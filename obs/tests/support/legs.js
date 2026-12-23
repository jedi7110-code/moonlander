// Joint angles of a leg, in degrees, as a person would read them off (no test itself).
import {Euler,Quaternion,Vector3} from 'three';

const DEG=180/Math.PI,clamp=x=>Math.max(-1,Math.min(1,x)),X=new Vector3(1,0,0),down=new Vector3(0,-1,0);
// A turn as a twist about an axis and what is left over.
function split(q,axis){
  const p=q.x*axis.x+q.y*axis.y+q.z*axis.z,t=new Quaternion(axis.x*p,axis.y*p,axis.z*p,q.w).normalize();if(t.w<0)t.set(-t.x,-t.y,-t.z,-t.w);
  const rest=q.clone().multiply(t.clone().invert());return{twist:2*Math.atan2(t.x*axis.x+t.y*axis.y+t.z*axis.z,t.w)*DEG,rest:2*Math.acos(clamp(Math.abs(rest.w)))*DEG};
}
// What a leg can do. The hip as it is measured on people (raised about the axis through both hips, then
// out to the side, then turned about the thigh): out to the side about 45, and 55 with the thigh raised, across 30, turned
// in or out with the knee bent 38 to 45; the ankle: 30 up, 50 down.
export const LEG_LIMITS=Object.freeze({straight:-3,bent:145,sideways:3,hip:125,out:55,across:30,turn:48,up:-32,down:50,roll:20});
export function measureLeg({leg,knee,boot,side}){
  const bend=split(knee.quaternion,X),bone=down.clone().applyQuaternion(leg.quaternion),hip=new Euler().setFromQuaternion(leg.quaternion,'XZY'),foot=split(boot.quaternion,X);
  return{bend:bend.twist,sideways:bend.rest,hip:Math.acos(clamp(-bone.y))*DEG,out:hip.z*DEG*side,turn:hip.y*DEG*side,ankle:foot.twist,roll:foot.rest};
}
export function legExcess(rig,L=LEG_LIMITS){
  const m=measureLeg(rig),over=(x,limit)=>Math.max(0,x-limit);
  return{knee:Math.max(over(L.straight,m.bend),over(m.bend,L.bent)),sideways:over(m.sideways,L.sideways),hip:over(m.hip,L.hip),out:Math.max(over(m.out,L.out),over(-L.across,m.out)),turn:over(Math.abs(m.turn),L.turn),ankle:Math.max(over(L.up,m.ankle),over(m.ankle,L.down)),roll:over(m.roll,L.roll)};
}
