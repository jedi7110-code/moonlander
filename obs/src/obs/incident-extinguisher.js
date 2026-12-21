import {Vector3,Quaternion,Euler} from 'three';
import {solveHingeArm} from './arm-ik.js';
import {planMiloWalk,miloWalkState} from './milo-gait.js';
import {ease} from './curtis-incident.js';

const vec=(...v)=>new Vector3(...v);
const handle=vec(.055,.634,0),grip=vec(0,-.071,-.021);
const cradle=vec(-.154,.235,-.016),palm=vec(0,-.056,-.013);
const carry=new Quaternion().setFromEuler(new Euler(-.24,0,1.38,'ZXY'));
// Fingers reach toward the front of the cylinder. The handle hand closes
// over the lever, the supporting palm cups the underside of the tank.
const over=new Quaternion().setFromAxisAngle(vec(1,0,0),-Math.PI/2);
const under=new Quaternion().setFromEuler(new Euler(0,-.16,Math.PI/2,'YZX')).multiply(over);

// Play the approach backwards, ending in the same planted pose from
// which Milo starts his return. Switching the raw walk cycle off mid-step
// would displace both shoulders just as his hand reaches the lever.
const approach=planMiloWalk(2.36,1.18),depart=planMiloWalk(2.45,1.16);
export function pickupGait(t){
  if(t>=12.85&&t<14.86)return miloWalkState(approach,approach.duration*(14.86-t)/(14.86-12.85));
  if(t>=15.68&&t<17.8)return miloWalkState(depart,depart.duration*(t-15.68)/(17.8-15.68));
}

export function poseArm(limb,target,pole,rotation,weight,curl){
  // Keep a bend even on the longest reach. A straight arm has no
  // defined elbow plane, and its twist can flip between adjacent frames.
  const reach=limb.elbow.position.length()+limb.hand.position.length()-.002;
  target.sub(limb.arm.position).clampLength(0,reach).add(limb.arm.position);
  const {upper,lower}=solveHingeArm(limb,target,pole);
  limb.arm.quaternion.slerp(upper,weight);
  limb.elbow.quaternion.slerp(lower,weight);
  const wrist=upper.clone().multiply(lower).invert().multiply(rotation);
  limb.hand.quaternion.slerp(wrist,weight);
  for(const finger of limb.fingers){
    finger.rotation.x+=(curl-finger.rotation.x)*weight;
    for(const link of finger.userData.links)link.rotation.x+=(1.2*curl-link.rotation.x)*weight;
  }
  limb.thumb.rotation.x+=(.64*curl-limb.thumb.rotation.x)*weight;
}
function offset(limb,point,rotation){
  return point.clone().multiply(limb.hand.scale).applyQuaternion(rotation);
}

// Work in the chest rig's coordinate system. A single rigid transform drives
// both contact points through walking, turns, backpedalling and recoil.
export function holdExtinguisher(milo,bottle,{t,grab,held,cock,hit,swing,aim=0,home}){
  const {body,arms}=milo.userData;
  const right=arms.find(a=>a.side<0),left=arms.find(a=>a.side>0);
  const lift=ease(15.25,16.32,t);
  const rest=lift*(1-ease(0,.145,swing)+ease(.34,.55,swing));
  const support=ease(15.48,16.32,t)*(1-ease(0,.09,swing)+ease(.43,.59,swing));
  const rotation=new Quaternion().setFromAxisAngle(vec(1,0,0),-.53*lift-1.82*cock-.72*hit).slerp(carry,rest);
  rotation.slerp(new Quaternion().setFromEuler(new Euler(-.21,0,.24)),aim);
  const handRotation=rotation.clone().multiply(over);
  const target=vec(-.205,1.60,.46).lerp(vec(-.235,1.09,.34),lift);
  target.y+=.59*cock+.13*hit;target.z+=.095*hit-.16*cock;
  target.lerp(vec(-.17,1.41,.32+right.arm.position.z).sub(offset(right,grip,handRotation)),rest);
  target.lerp(vec(-.215,1.22,.285).sub(offset(right,grip,handRotation)),aim);
  if(lift<1){
    const pull=ease(15.25,15.65,t);
    const lever=body.worldToLocal(home.clone().add(handle)).sub(offset(right,grip,over));
    lever.lerp(vec(-.215,1.64,.235),pull);
    lever.y+=.058*Math.sin(Math.PI*pull);
    target.lerp(lever,1-ease(15.49,16.32,t));
  }
  poseArm(right,target,vec(-.7,-.9,-.28),handRotation,grab,.98);
  if(!held)return;

  const contact=right.hand.localToWorld(grip.clone());
  bottle.quaternion.copy(body.getWorldQuaternion(new Quaternion())).multiply(rotation);
  // Turn the label around the cylinder's own axis as it tips. Rotating
  // about world Y here would swing the bottom through the wall.
  if(t<16.12){
    const turn=ease(15.45,16.12,t);
    const yaw=body.getWorldQuaternion(new Quaternion()).invert();
    bottle.quaternion.multiply(yaw.slerp(new Quaternion(),turn));
  }
  bottle.position.copy(contact).sub(handle.clone().applyQuaternion(bottle.quaternion));
  if(support>0){
    const palmRotation=rotation.clone().multiply(under);
    const wrist=body.worldToLocal(contact).add(cradle.clone().sub(handle).applyQuaternion(rotation))
      .sub(offset(left,palm,palmRotation));
    if(lift<1){
      const seat=ease(15.87,16.32,t);
      wrist.lerp(vec(.23,1.11,.28),1-seat);
      palmRotation.copy(carry).multiply(under);
    }
    palmRotation.slerp(new Quaternion().setFromEuler(new Euler(0,1.34,-.22)),aim);
    wrist.lerp(vec(.14,1.36,.46),aim);
    poseArm(left,wrist,vec(.8,-.95,-.27),palmRotation,support,.26+.72*aim);
  }
}
