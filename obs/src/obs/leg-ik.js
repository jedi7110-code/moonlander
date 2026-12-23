import {MathUtils,Matrix4,Quaternion,Vector3} from 'three';

const X=new Vector3(1,0,0),FORWARD=new Vector3(0,0,1);

// A leg from the hip to an ankle. The knee is a hinge: thigh and shin lie in one plane, the one the
// pole points along, and the thigh is turned about its own length until the kneecap faces that way.
// All of it in the pelvis' coordinates. target: where the ankle goes; pole: the way the knee points
// (a direction). Returns how far the target is out of reach.
//
// (Turning the bones there by the shortest way instead, as this was once done, puts the knee in the
// same place but leaves the kneecap facing elsewhere, and the knee then bends sideways.)
export function solveHingeLeg({leg,knee,boot},target,pole){
  const upper=knee.position.length(),lower=boot.position.length(),delta=target.clone().sub(leg.position),distance=delta.length(),axis=delta.normalize();
  const reach=MathUtils.clamp(distance,Math.abs(upper-lower)+1e-6,upper+lower-1e-6);
  const bend=pole.clone().addScaledVector(axis,-pole.dot(axis));
  // (a pole along the leg says nothing: the knee points forward)
  if(bend.lengthSq()<1e-10)bend.copy(FORWARD).addScaledVector(axis,-FORWARD.dot(axis));
  bend.normalize();
  const along=(upper*upper+reach*reach-lower*lower)/(2*reach),height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const thigh=axis.clone().multiplyScalar(along).addScaledVector(bend,height),shin=axis.clone().multiplyScalar(reach).sub(thigh);
  // the thigh's own directions: up its length, the kneecap's side, and the hinge across
  const y=thigh.clone().normalize().negate(),x=new Vector3().crossVectors(axis,bend).negate().normalize(),z=new Vector3().crossVectors(x,y);
  leg.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
  // (the bones are drawn a little out of line: the knee may lie before the hip, the ankle before the knee)
  const tilt=Math.atan2(knee.position.z,-knee.position.y);if(tilt)leg.quaternion.multiply(new Quaternion().setFromAxisAngle(X,tilt));
  const bent=Math.acos(MathUtils.clamp(thigh.dot(shin)/(upper*lower),-1,1));
  knee.rotation.set(bent-tilt+Math.atan2(boot.position.z,-boot.position.y),0,0);
  return Math.max(0,distance-upper-lower);
}

// The same with the foot on the end. foot: how it stands, ankle: where, both in the pelvis' coordinates.
// Where the shin leans further over the foot than an ankle folds, the heel comes up by as much (and a little more: that bends the knee further): over the
// toes, as anyone's does on a stair (rung: 0), or over the ball of the foot on a ladder's rung (1). It
// starts to give a little before the limit, so that the heel leaves the ground without a jerk.
// Returns how far the target is out of reach.
const TOE=.183,BALL=.12,FOLD=.44,GIVE=.17;
// how far in front of the ankle the point lies that stays put
export const standingPoint=(rung=0)=>MathUtils.lerp(TOE,BALL,rung);
export function solveStandingLeg(rig,ankle,foot,pole,{rung=0,fold=FOLD,most=1.1}={}){
  const {leg,knee,boot}=rig,shin=new Quaternion(),toes=new Vector3();
  let miss=solveHingeLeg(rig,ankle,pole);shin.copy(leg.quaternion).multiply(knee.quaternion);
  boot.quaternion.copy(shin).invert().multiply(foot);
  // how far the toes are drawn up toward the shin, past what the ankle likes
  toes.set(0,0,1).applyQuaternion(boot.quaternion);const over=Math.atan2(toes.y,Math.hypot(toes.x,toes.z))-fold;
  if(over<=-GIVE||most<=0)return miss;
  const lift=Math.min(most,1.12*(over<GIVE?(over+GIVE)**2/(4*GIVE):over));
  const pivot=new Vector3(0,-.107,standingPoint(rung)),stood=foot.clone().multiply(new Quaternion().setFromAxisAngle(X,lift));
  const raised=pivot.clone().applyQuaternion(foot).add(ankle).sub(pivot.applyQuaternion(stood));
  miss=solveHingeLeg(rig,raised,pole);shin.copy(leg.quaternion).multiply(knee.quaternion);
  boot.quaternion.copy(shin).invert().multiply(stood);return miss;
}
