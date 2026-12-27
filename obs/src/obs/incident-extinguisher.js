import {Vector3,Quaternion,Euler} from 'three';
import {armPose,contactArm,gripArm,moveArm} from './arm-ik.js';
import {planMiloWalk,miloWalkState} from './milo-gait.js';
import {ease} from './curtis-incident.js';

const vec=(...v)=>new Vector3(...v);
const handle=vec(.055,.634,0),grip=vec(0,-.071,-.021);
const cradle=vec(-.154,.235,-.016),palm=vec(0,-.056,-.013);
const carry=new Quaternion().setFromEuler(new Euler(.24,.5,1.4,'ZXY')),spraying=new Quaternion().setFromEuler(new Euler(-.21,0,.24));
// Fingers reach toward the front of the cylinder. The handle hand closes
// over the lever, the supporting palm cups the underside of the tank.
const over=new Quaternion().setFromAxisAngle(vec(1,0,0),-Math.PI/2);
// While he carries it the knuckles of the handle hand lie further round the lever.
const CARRY_ROLL=-.6;
// The hose's nozzle runs slantwise through the fist, at the height of the belt:
// held square, or up in front of the chest, it would turn the palm past its end.
const nozzle=vec(0,-.061,-.018),nozzleHand=new Quaternion().setFromEuler(new Euler(0,Math.PI/2,-.7));
const under=new Quaternion().setFromAxisAngle(vec(1,0,0),-.6).multiply(new Quaternion().setFromEuler(new Euler(0,-.16,Math.PI/2,'YZX'))).multiply(over);

// Play the approach backwards, ending in the same planted pose from
// which Milo starts his return. Switching the raw walk cycle off mid-step
// would displace both shoulders just as his hand reaches the lever.
const approach=planMiloWalk(2.36,1.18),depart=planMiloWalk(2.45,1.16);
export function pickupGait(t){
  if(t>=12.85&&t<14.86)return miloWalkState(approach,approach.duration*(14.86-t)/(14.86-12.85));
  if(t>=15.68&&t<17.8)return miloWalkState(depart,depart.duration*(t-15.68)/(17.8-15.68));
}

export function poseArm(limb,target,pole,rotation,weight,curl,chest=null){
  takeHold(limb,contactArm(limb,target,rotation,pole,chest),weight,curl);
}
function takeHold(limb,pose,weight,curl){
  moveArm(limb,armPose(limb),pose,weight);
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
  const {body,chest,arms}=milo.userData;
  const right=arms.find(a=>a.side<0),left=arms.find(a=>a.side>0),shoulder=vec(0,0,right.arm.position.z);
  const lift=ease(15.25,16.32,t);
  const rest=lift*(1-ease(0,.145,swing)+ease(.34,.55,swing));
  const support=ease(15.48,16.32,t)*(1-ease(0,.09,swing)+ease(.43,.59,swing));
  // The lever at a point, the bottle turned a given way, the knuckles rolled round
  // it. inHand is how the bottle then sits in the fist.
  const hold=(lever,rotation,roll=0)=>{
    const pose=gripArm(right,{point:lever,axis:vec(1,0,0).applyQuaternion(rotation),held:grip,
      rotation:rotation.clone().multiply(new Quaternion().setFromAxisAngle(vec(1,0,0),roll)).multiply(over)},vec(-.7,-.9,-.28),chest);
    return{...pose,inHand:pose.upper.clone().multiply(pose.lower).multiply(pose.hand).invert().multiply(rotation)};
  };
  const idle=armPose(right),raised=new Quaternion().setFromAxisAngle(vec(1,0,0),-.53*lift-1.82*cock-.72*hit);
  const lever=vec(-.205,1.60,.46).lerp(vec(-.235,1.09,.34),lift);
  lever.y+=.59*cock+.13*hit;lever.z+=.095*hit-.16*cock;
  lever.add(offset(right,grip,raised.clone().multiply(over)));
  if(lift<1){
    const pull=ease(15.25,15.65,t),mounted=body.worldToLocal(home.clone().add(handle));
    mounted.lerp(vec(-.215,1.64,.235).add(offset(right,grip,over)),pull);
    mounted.y+=.058*Math.sin(Math.PI*pull);
    lever.lerp(mounted,1-ease(15.49,16.32,t));
  }
  // From one hold to the next the bottle goes with the fist. Turned on its own it
  // would wring the wrist, and flip the arm half-way.
  const action=hold(lever,raised),inHand=action.inHand;let tank=null;
  moveArm(right,action,action,1);
  for(const [weight,toSpray,point,rotation,roll]of [[rest,false,vec(-.265,1.41,.43).add(shoulder),carry,CARRY_ROLL],[aim,true,vec(-.215,1.22,.285),spraying,0]]){
    if(!(weight>0))continue;
    // (where the tank was before it came round to spray: from there the other hand goes to the hose)
    if(toSpray&&support>0){
      const pose=armPose(right),rotation=pose.upper.clone().multiply(pose.lower).multiply(pose.hand).multiply(inHand);
      body.updateWorldMatrix(true,true);tank={rotation,contact:body.worldToLocal(right.hand.localToWorld(grip.clone()))};
    }
    const next=hold(point,rotation,roll);
    moveArm(right,armPose(right),next,weight);inHand.slerp(next.inHand,weight);
  }
  const holding=armPose(right),rotation=holding.upper.clone().multiply(holding.lower).multiply(holding.hand).multiply(inHand);
  moveArm(right,idle,idle,1);takeHold(right,holding,grab,.98);
  if(!held)return;

  body.updateWorldMatrix(true,true);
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
    const idle=armPose(left),pole=vec(.8,-.95,-.27);
    tank??={rotation,contact:body.worldToLocal(contact.clone())};
    const palmRotation=(lift<1?carry.clone():tank.rotation.clone()).multiply(under);
    const wrist=tank.contact.clone().add(cradle.clone().sub(handle).applyQuaternion(tank.rotation))
      .sub(offset(left,palm,palmRotation));
    if(lift<1)wrist.lerp(vec(.23,1.11,.28),1-ease(15.87,16.32,t));
    let pose=contactArm(left,wrist,palmRotation,pole,chest);
    if(aim>0){
      moveArm(left,pose,contactArm(left,vec(.14,1.16,.38).sub(offset(left,nozzle,nozzleHand)),nozzleHand,vec(.7,-.9,0),chest),aim);
      pose=armPose(left);moveArm(left,idle,idle,1);
    }
    takeHold(left,pose,support,.26+.72*aim);
  }
}
