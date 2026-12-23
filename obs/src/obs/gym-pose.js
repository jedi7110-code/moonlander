import {SHOULDER,HEAD_AT} from './figure-size.js';
import {Vector3,Quaternion,MathUtils} from 'three';
import {armPose,gripArm,moveArm} from './arm-ik.js';
import {solveHingeLeg} from './leg-ik.js';

export const BIKE={seat:.95,bodyLift:.10,depth:.30,crankY:.43,crankZ:.32,radius:.155,cadence:4.2,gripY:1.35,gripZ:.55};
// Anatomical left when the rider faces +Z (the legacy skin labels are reversed).
export const GYM_LEFT_SIDE=1;
export const GYM_TRANSFER_SECONDS=5;
export const GYM_POSE_END=9.4;
const smooth=(t,a,b)=>{const u=MathUtils.clamp((t-a)/(b-a),0,1);return u*u*u*(u*(u*6-15)+10);};
const lerp=MathUtils.lerp;
// The bar crosses the palm; the hand sits on it from above, rolled as the wrist needs.
const OVER_KNEE=new Vector3(1,.3,0); // (where the left elbow goes while the knee passes under the arm)
const HANDLEBAR=new Vector3(0,-.045,.007),palmDown=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-Math.PI/2);

export function pedalPosition(time,side){
  const phase=-time*BIKE.cadence+(side<0?Math.PI:0);
  // The step turns on its axle with the foot: level while he pushes down in front, toes down as it comes round the back.
  return{x:side*.14,y:BIKE.crankY+Math.sin(phase)*BIKE.radius,z:BIKE.crankZ+Math.cos(phase)*BIKE.radius,phase,tilt:.4*(1-Math.cos(phase))/2};
}
export function cyclingFootPosition(time,side){
  const p=pedalPosition(time,side);
  // Stand slightly outward on the left platform to clear the flywheel cover.
  return new Vector3(p.x+(side===GYM_LEFT_SIDE?.04:0),p.y+.0175*Math.cos(p.tilt)+.107,p.z+.0175*Math.sin(p.tilt)-.024);
}
export function hingeAngles(y,z,upper,lower,bend=1){
  const distance=MathUtils.clamp(Math.hypot(y,z),Math.abs(upper-lower)+1e-6,upper+lower-1e-6);
  const bearing=Math.atan2(-z,-y);
  const alpha=Math.acos(MathUtils.clamp((upper*upper+distance*distance-lower*lower)/(2*upper*distance),-1,1));
  const beta=Math.PI-Math.acos(MathUtils.clamp((upper*upper+lower*lower-distance*distance)/(2*upper*lower),-1,1));
  return{upper:bearing-bend*alpha,lower:bend*beta};
}
export function armHingeAngles({arm,elbow,hand},target){
  const offset=target.clone().sub(arm.position),upper=elbow.position.length(),lower=Math.hypot(hand.position.y,hand.position.z);
  const reach=upper+lower-1e-5,distance=offset.length();
  if(distance>reach){arm.position.addScaledVector(offset,(distance-reach)/distance);offset.subVectors(target,arm.position);}
  const angles=hingeAngles(offset.y,Math.hypot(offset.x,offset.z),upper,lower,-1);
  const hinge=Math.atan2(-elbow.position.z,-elbow.position.y);
  return {...angles,upper:angles.upper-hinge,lower:angles.lower+Math.atan2(hand.position.z,-hand.position.y)+hinge,yaw:Math.atan2(offset.x,offset.z)};
}

// Approved study trajectory in bike-local coordinates. Reversing it returns
// the right foot to the floor before the left foot leaves its platform.
export function sampleGymTransfer(time,pedalTime=0){
  const lift=smooth(time,1.3,2.9),cross=smooth(time,2.8,4.2),lower=smooth(time,4.2,5.8);
  const leftPedal=cyclingFootPosition(pedalTime,GYM_LEFT_SIDE),rightPedal=cyclingFootPosition(pedalTime,-GYM_LEFT_SIDE);
  // Tuck the boot behind the handlebar uprights, above the wheel, toe included.
  // Both feet start where he stands: neither slides over the floor while he takes hold of the bar.
  const left=new Vector3(lerp(-.38,leftPedal.x,cross),lerp(lerp(.107,.86,lift),leftPedal.y,lower),lerp(lerp(.013,.46,lift),leftPedal.z,lower));
  const rightLift=smooth(time,6,7.3),rightStep=smooth(time,7.3,8.2),rightLower=smooth(time,8.2,8.8),seat=smooth(time,6,9.4);
  const right=new Vector3(lerp(-.58,rightPedal.x,rightStep),lerp(lerp(.107,.70,rightLift),rightPedal.y,rightLower),lerp(lerp(.013,.38,rightLift),rightPedal.z,rightLower));
  return {left,right,seat,rise:smooth(time,6,8.1),settle:smooth(time,8.1,9.4),grip:smooth(time,0,1.1),leftGrip:smooth(time,1,3.5),lean:smooth(time,1,4.2),
    stage:time<1?'ハンドルで支える':time<2.8?'左足を持ち上げる':time<4.2?'左足で車輪の上をまたぐ':time<5.8?'左足を先にステップへ載せる':time<6?'左足で支える':time<8.8?'腰をサドルへ移しながら右足も載せる':time<9.4?'サドルへ腰を下ろす':'着席・両足をステップに置いて保持'};
}

// Which way each knee points, how far the foot is turned out and tilted with its step, and how freely it hangs (0: flat on the floor
// or its step). The left knee goes up and out to his side to bring the boot over the wheel, comes forward
// as he stands on the step, and the foot, set down turned out toward him, straightens as he sits.
const AHEAD=new Vector3(0,0,1),OVER_WHEEL=new Vector3(.9,1,.2).normalize(),ON_STEP=new Vector3(.21,.74,.64),STEPPING=new Vector3(-.15,.3,1).normalize();
function leftStep(time,pedalTime){
  const knee=AHEAD.clone().lerp(OVER_WHEEL,smooth(time,1.3,2.5)).lerp(ON_STEP,smooth(time,4.2,5.4)).lerp(AHEAD,smooth(time,6,9.2));
  return {knee,turned:.42*smooth(time,2.8,5.4)*(1-smooth(time,6.4,9)),tilt:pedalPosition(pedalTime,GYM_LEFT_SIDE).tilt*smooth(time,4.2,5.8),hangs:smooth(time,1.3,2.1)*(1-smooth(time,4.8,5.8))};
}
function rightStep(time,pedalTime){
  const knee=AHEAD.clone().lerp(STEPPING,smooth(time,6,6.8)).lerp(AHEAD,smooth(time,8,9.2));
  return {knee,turned:0,tilt:pedalPosition(pedalTime,-GYM_LEFT_SIDE).tilt*smooth(time,7.3,8.8),hangs:smooth(time,6,6.7)*(1-smooth(time,8,8.8))};
}
// ankle: where it is with the foot flat; the point of the sole under it stays there however the foot is held.
const UNDER=new Vector3(0,-.107,.024),SLACK=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.3);
function placeBikeFoot(rig,ankle,{knee,turned,tilt,hangs}){
  const flat=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),tilt).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),turned)),foot=flat.clone(),shin=new Quaternion(),point=UNDER.clone().add(ankle),at=new Vector3();
  for(let i=0;;i++){
    at.copy(UNDER).applyQuaternion(foot).negate().add(point);
    solveHingeLeg(rig,at,knee);shin.copy(rig.leg.quaternion).multiply(rig.knee.quaternion);
    if(hangs===0||i===3)break;
    foot.copy(shin).multiply(SLACK);foot.slerpQuaternions(flat,foot.clone(),hangs);
  }
  rig.boot.quaternion.copy(shin).invert().multiply(foot);
}

// animateMilo resets the rig before this runs. The root is the bike origin;
// keep all contacts in that frame so no wrist or foot jumps at cycle boundaries.
export function applyGymTransferPose(root,time,pedalTime=0){
  const sample=sampleGymTransfer(time,pedalTime),entry=sample.grip;
  const {body,chest,head,arms,legs}=root.userData;
  const idleHead=head.quaternion.clone();
  body.position.set(lerp(-.48,-.42+lerp(.10*sample.lean,.42,sample.seat),entry),
    -.012*entry*(1-sample.seat)-.022*sample.lean+.182*sample.rise-.06*sample.settle,.06*(1-sample.seat)*entry);
  const pivot=new Vector3(0,1.08,0),forward=lerp(.06*sample.lean,.14,sample.seat),sideLean=-.12*sample.lean*(1-sample.seat);
  chest.rotation.set(forward,0,sideLean);
  chest.position.copy(pivot).sub(pivot.clone().applyQuaternion(chest.quaternion));chest.updateMatrix();
  head.position.fromArray(HEAD_AT).applyMatrix4(chest.matrix);
  head.rotation.set(.07+forward,0,sideLean);head.quaternion.copy(idleHead.slerp(head.quaternion,entry));
  for(const {arm,side}of arms)arm.position.set(side*SHOULDER.x,SHOULDER.y,0).applyMatrix4(chest.matrix);
  for(const rig of legs){
    const left=rig.side===GYM_LEFT_SIDE,ankle=new Vector3(-.48+rig.side*.100,.107,.013).lerp(left?sample.left:sample.right,entry);
    placeBikeFoot(rig,ankle.sub(body.position),left?leftStep(time,pedalTime):rightStep(time,pedalTime));
  }
  root.updateMatrixWorld(true);
  for(const rig of arms){
    const {side}=rig,left=side===GYM_LEFT_SIDE,blend=left?sample.leftGrip:sample.grip;
    if(blend===0)continue;
    const point=new Vector3(left?.14:-.29,BIKE.gripY,BIKE.gripZ).sub(body.position);
    // While he stands beside the bike the right hand reaches across him to the
    // near end of the bar, and takes it at the angle it arrives.
    const rotation=palmDown.clone().premultiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),left?0:.55*(1-sample.seat)));
    const grip=gripArm(rig,{point,axis:new Vector3(1,0,0),held:HANDLEBAR,rotation},new Vector3(side*.45,-1,-.1).lerp(OVER_KNEE,left?smooth(time,1,2.6)*(1-smooth(time,4.8,6)):0),chest);
    moveArm(rig,armPose(rig),grip,blend);
    for(const finger of rig.fingers){finger.rotation.x=.6*blend;for(const link of finger.userData.links)link.rotation.x=1.05*blend;}
  }
}
export function applyCyclingPose(root,pedalTime){
  root.rotation.y=Math.PI/2;applyGymTransferPose(root,GYM_POSE_END,pedalTime);
}
export function applyGymVisitPose(root,visit){
  const pose=visit.pose;
  visit.startYaw??=root.rotation.y;
  const delta=Math.atan2(Math.sin(Math.PI/2-visit.startYaw),Math.cos(Math.PI/2-visit.startYaw));
  root.rotation.y=visit.startYaw+delta*pose.turn;
  if(pose.turn<1)return;
  applyGymTransferPose(root,pose.transferTime,pose.pedalTime);
}
