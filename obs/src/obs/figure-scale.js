import {Quaternion,Vector3} from 'three';
import {HEIGHT} from './figure-size.js';

// Every pose is worked out in metres for the man of 1.82 m, with his boots and hands on the ship's own
// floors, treads and rungs. A taller man is the same figure enlarged; this carries a finished pose over
// to him so that what stood on a tread still stands on it and what held a rung still holds it.
const SOLE=new Vector3(0,-.110,0),PALM=new Vector3(0,-.071,-.021),TRUNK=new Vector3(0,1.25,0);
const {min,max,acos}=Math,turn=(v,q)=>v.clone().applyQuaternion(q);

// Bend a two-bone limb at its own hinge until its end is `target` (all in the body's space) and keep
// the turn of the end. `straight` is the hinge axis of a limb that hangs straight.
function reach(upper,hinge,end,target,facing,straight){
  const a=hinge.position,c=end.position,held=turn(c,hinge.quaternion),la=a.length(),lc=c.length();
  const to=target.clone().sub(upper.position),d=min(max(to.length(),1e-4),(la+lc)*.9998);
  const axis=a.clone().cross(held);if(axis.length()<1e-5*la*lc)axis.copy(straight);axis.normalize();
  const want=acos(min(1,max(-1,(d*d-la*la-lc*lc)/(2*la*lc))));
  hinge.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis,want-a.angleTo(held)));
  const now=turn(a.clone().add(turn(c,hinge.quaternion)),upper.quaternion).normalize();
  upper.quaternion.premultiply(new Quaternion().setFromUnitVectors(now,to.normalize()));
  end.quaternion.copy(upper.quaternion).multiply(hinge.quaternion).invert().multiply(facing);
}
export function setFigureHeight(root,height){root.userData.size=height/HEIGHT.milo;root.scale.setScalar(root.userData.size);return root;}
// ladder: 0 he stands, 1 he hangs between hands and feet; grips: {side: 0..1} hands on something of the ship
export function growPose(root,size,{ladder=0,grips={}}={}){
  root.scale.setScalar(size);if(size===1)return;
  const {body,arms,legs}=root.userData,back=body.quaternion.clone().invert();
  const ends=[...legs.map(({leg,knee,boot})=>[leg,knee,boot,SOLE,1,new Vector3(1,0,0)]),
    ...arms.map(({arm,elbow,hand,side})=>[arm,elbow,hand,PALM.clone().multiply(hand.scale),grips[side]??0,new Vector3(-1,0,0)])].filter(e=>e[4]>0);
  const contacts=ends.map(([upper,hinge,end,point])=>{
    const facing=upper.quaternion.clone().multiply(hinge.quaternion).multiply(end.quaternion);
    const at=turn(hinge.position.clone().add(turn(end.position,hinge.quaternion)),upper.quaternion).add(upper.position);
    // where it touches the ship, in metres from the root
    return{facing,offset:turn(point,facing),touch:turn(at.add(turn(point,facing)),body.quaternion).add(body.position)};
  });
  const trunk=turn(TRUNK,body.quaternion);
  body.position.lerp(body.position.clone().add(trunk).divideScalar(size).sub(trunk),ladder);
  ends.forEach(([upper,hinge,end,,weight,straight],i)=>{
    const {facing,offset,touch}=contacts[i],joints=[upper,hinge,end],before=joints.map(j=>j.quaternion.clone());
    reach(upper,hinge,end,turn(touch.divideScalar(size).sub(body.position),back).sub(offset),facing,straight);
    if(weight<1)joints.forEach((j,k)=>j.quaternion.slerpQuaternions(before[k],j.quaternion.clone(),weight));
  });
  root.userData.updateWristTwists?.();root.updateMatrixWorld(true);
}
