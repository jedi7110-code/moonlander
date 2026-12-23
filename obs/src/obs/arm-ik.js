import {Vector3,Quaternion,Matrix4,MathUtils} from 'three';
import {planElbow,limitHand,turnHand,markSettled,ALLOWED} from './arm-limits.js';

// Solve the actual shoulder/elbow/wrist offsets, including the rearward hinge
// centre. The elbow remains a single hinge; the shoulder chooses its plane.
export function solveHingeArm(rig,wrist,pole){
  // A straight arm is as far as it goes: a wrist beyond that is pointed at, not
  // reached by bending the elbow backwards.
  const upper=rig.elbow.position.length(),lower=rig.hand.position.length();
  const delta=wrist.clone().sub(rig.arm.position);if(delta.lengthSq()<1e-8)delta.set(0,-1,0);
  // (nor can the wrist come nearer to the shoulder than the two bones differ)
  delta.clampLength(Math.abs(upper-lower)+1e-3,rig.elbow.position.clone().add(rig.hand.position).length()-1e-4);const distance=delta.length(),axis=delta.clone().normalize();
  const along=MathUtils.clamp((upper*upper-lower*lower+distance*distance)/(2*distance),-upper,upper);
  const bend=pole.clone().addScaledVector(axis,-pole.dot(axis));
  // (a pole along the reach says nothing: the elbow goes out to its own side, or back)
  if(bend.lengthSq()<1e-12){bend.set(rig.side,0,0);if(Math.abs(axis.x)>.9)bend.set(0,0,-1);bend.addScaledVector(axis,-bend.dot(axis));}
  bend.normalize();
  const humerus=axis.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
  const forearm=delta.clone().sub(humerus),x=forearm.clone().cross(humerus).normalize(),y=humerus.clone().normalize().negate(),z=x.clone().cross(y).normalize();
  const hinge=Math.atan2(-rig.elbow.position.z,-rig.elbow.position.y),X=new Vector3(1,0,0);
  return {upper:new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z)).multiply(new Quaternion().setFromAxisAngle(X,-hinge)),
    lower:new Quaternion().setFromAxisAngle(X,-Math.acos(MathUtils.clamp(humerus.dot(forearm)/(upper*lower),-1,1))+Math.atan2(rig.hand.position.z,-rig.hand.position.y)+hinge),forearm};
}

const joints=({arm,elbow,hand})=>({upper:arm.quaternion.clone(),lower:elbow.quaternion.clone(),hand:hand.quaternion.clone()});
const wristOf=(rig,{upper,lower})=>rig.hand.position.clone().applyQuaternion(lower).add(rig.elbow.position).applyQuaternion(upper).add(rig.arm.position);
// The arm as it is posed now, to set off from (moveArm).
export const armPose=joints;
// The arm that brings the wrist to a place with the hand facing a given way (both
// in the body's frame). The elbow starts from the pole and swings to where the
// forearm and wrist are at ease.
export function contactArm(rig,wrist,rotation,pole,chest=null){
  const {upper,lower}=solveHingeArm(rig,wrist,pole);
  const pose={arm:{quaternion:upper,position:rig.arm.position},elbow:{quaternion:lower,position:rig.elbow.position},
    hand:{quaternion:upper.clone().multiply(lower).invert().multiply(rotation),position:rig.hand.position},side:rig.side};
  planElbow(pose,chest);const forced=limitHand(pose);return{...joints(pose),forced,wrist:wrist.clone()};
}
// A hand closed around a bar or a handle. It may roll about it: the bar lies the
// same in the fingers however far round they sit. point: the middle of the grip,
// axis: the bar's direction (both in the body's frame), held: the same middle in
// the hand's own coordinates. The hand rolls only as far as the wrist needs.
export function gripArm(rig,{point,axis,held,rotation},pole,chest=null){
  const at=held.clone().multiply(rig.hand.scale),turned=rotation.clone(),roll=new Quaternion(),way=new Vector3();
  let pose,wrist;
  for(let i=0;i<6;i++){
    wrist=point.clone().sub(way.copy(at).applyQuaternion(turned));
    const {upper,lower}=solveHingeArm(rig,wrist,pole),forearm=upper.clone().multiply(lower);
    pose={arm:{quaternion:upper,position:rig.arm.position},elbow:{quaternion:lower,position:rig.elbow.position},
      hand:{quaternion:forearm.clone().invert().multiply(turned),position:rig.hand.position},side:rig.side};
    planElbow(pose,chest);
    const wanted=pose.hand.quaternion.clone();if(!limitHand({hand:{quaternion:wanted},side:rig.side},ALLOWED))break;
    // what the wrist asks for, as a turn about the bar
    roll.copy(upper).multiply(lower).multiply(wanted).multiply(turned.clone().invert());
    const angle=2*Math.atan2(way.set(roll.x,roll.y,roll.z).dot(axis),roll.w),step=Math.atan2(Math.sin(angle),Math.cos(angle));
    if(Math.abs(step)<1e-4)break;
    turned.premultiply(roll.setFromAxisAngle(axis,step));
  }
  const forced=limitHand(pose);return{...joints(pose),forced,wrist};
}
// Carry the arm part of the way from one pose to another. The wrist travels a
// straight line (plus an arc, if any) and the hand turns with the forearm it
// hangs on. Turning it in the cabin's frame instead leaves the difference to the
// wrist, which then folds or twists further than a wrist can.
export function moveArm(rig,from,to,weight,arc=null){
  const {arm,elbow,hand}=rig,w=MathUtils.clamp(weight,0,1);
  // (a place still out of reach, to which he is leaning, is headed for all the same)
  const point=wristOf(rig,from).lerp(to.wrist??wristOf(rig,to),w);if(arc)point.add(arc);
  // The plane the arm bends in turns with the hinge axis. Taken from the elbow's
  // place instead, it spins when a nearly straight arm sets off.
  const pole=new Vector3(1,0,0).applyQuaternion(from.upper.clone().slerp(to.upper,w)).cross(point.clone().sub(arm.position));
  if(w>0&&w<1||arc){const pose=solveHingeArm(rig,point,pole);arm.quaternion.copy(pose.upper);elbow.quaternion.copy(pose.lower);}
  else{arm.quaternion.copy(w?to.upper:from.upper);elbow.quaternion.copy(w?to.lower:from.lower);}
  if(w>0&&w<1)turnHand(hand.quaternion,rig.side,from.hand,to.hand,w);else hand.quaternion.copy(w?to.hand:from.hand);
  // Both ends have their elbow where it belongs; the way between them keeps it.
  limitHand(rig);rig.forced=MathUtils.lerp(from.forced??0,to.forced??0,w);markSettled(rig);
}
