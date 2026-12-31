import {MathUtils,Matrix4,Quaternion,Euler,Vector3} from 'three';
import {applyBedTransferPose} from './bed-pose.js';
import {BUNK_BED,BUNK_WAY} from './recline.js';
import {placeHand} from './dining.js';
import {bedEntryMotion,flatHand,layHandsFlat} from './bed-entry.js';
import {applyAuthoredMiloTurn} from './milo-turn.js';
import {poseMiloGait} from './milo-gait.js';
import {solveHingeArm} from './arm-ik.js';
import {limitHand,markSettled,settleArms,swivelArm,turnHand} from './arm-limits.js';
import {BLANKET_TAKEN,blanketLed} from './bunk-visit.js';
import {blanketGrip} from './berth-blanket.js';
import {mixHand,poseHeldHand} from './held-hand.js';

const {smoothstep}=MathUtils,X=new Vector3(1,0,0),Y=new Vector3(0,1,0);

// (raise: m further up toward the chest)
export function applySleepingHands(root,recline,raise=0){
  const weight=smoothstep(recline,.35,1);
  if(weight===0)return;
  for(const rig of root.userData.arms){
    const {arm,elbow,hand,side}=rig;
    const rest=[arm,elbow,hand].map(joint=>joint.quaternion.clone());
    // Stagger the palms along the abdomen, with fingers pointing gently inward.
    const target=new Vector3(side*.155,(side<0?1.235:1.145)+raise,.145);
    const rotation=new Quaternion().setFromEuler(new Euler(0,0,-side*1.32));
    placeHand(rig,target,rotation,0);
    [arm,elbow,hand].forEach((joint,i)=>joint.quaternion.slerpQuaternions(rest[i],joint.quaternion.clone(),weight));
    for(const finger of rig.fingers){
      finger.rotation.x=.04*weight;
      finger.userData.links[0].rotation.x=.10*weight;
      finger.userData.links[1].rotation.x=.04*weight;
    }
    rig.thumb.rotation.set(.08*weight,0,side*.10*weight);
    rig.thumb.userData.ip.rotation.x=.10*weight;
  }
}

// Closed on a fold of the blanket, the thumb against the fingers.
const PINCH={fingers:[[1.02,-.02,1.05,.50],[.98,0,1.02,.48],[.92,.01,.98,.46],[.84,.02,.92,.44]],thumb:[[.10,.16,.20],[.34],[.30]]};
const shape=(rig,to,weight)=>{if(rig.held)poseHeldHand(rig,mixHand(flatHand(rig),to,weight));};

// Lying he lets go: the legs roll out a little, the feet sink forward, the head rests on the pillow with the chin in.
const REST=Object.freeze({roll:.16,foot:.62,chin:.13});
function restBody(root,lay){
  const w=smoothstep(lay,.72,1);if(w===0)return;
  for(const {leg,boot,side}of root.userData.legs){
    leg.quaternion.multiply(new Quaternion().setFromAxisAngle(Y,side*REST.roll*w));
    boot.quaternion.multiply(new Quaternion().setFromAxisAngle(X,REST.foot*w));
  }
  root.userData.head.rotation.x+=REST.chin*w;
}

// Where thumb and forefinger meet when they close on something, from the wrist (in the hand's own directions).
function pinchOf(rig){
  if(rig.pinch)return rig.pinch;
  if(!rig.held)return rig.pinch=new Vector3(0,-.15,-.03);
  shape(rig,PINCH,1);
  const {hand}=rig,tip=(joints,length)=>{const at=joints[2].userData.along.clone().multiplyScalar(length);for(let o=joints[2];o!==hand;o=o.parent)at.applyQuaternion(o.quaternion).add(o.position);return at;};
  return rig.pinch=tip(rig.held.fingers[rig.side<0?3:0],.023).lerp(tip(rig.held.thumb,.026),.5).multiply(hand.scale);
}
// One hand at the blanket: out to the place it is held by, along with it, and back. Where the blanket is comes from the
// blanket itself (berth-blanket.js), in the berth's own directions; `from`..`to`: the part of the time this hand has it.
const point=new Vector3(),palm=new Quaternion(),pole=new Vector3(),fingers=new Vector3(),out=new Vector3(),across=new Vector3();
function handAtBlanket(root,rig,grip,u,{from,to,reach=.16,back=.24,way,lying=false}){
  const w=smoothstep(u,from-reach,from)*(1-smoothstep(u,to,Math.min(1,to+back)));if(!(w>0))return;
  const {body}=root.userData;root.updateWorldMatrix(true,false);body.updateWorldMatrix(false,false);
  const into=body.getWorldQuaternion(new Quaternion()).invert(),pinch=pinchOf(rig);
  // (from above: the back of the hand up, the fingers pointing the way he reaches and down)
  body.worldToLocal(point.copy(grip));
  fingers.copy(way).applyQuaternion(into).normalize();out.set(0,1,0).applyQuaternion(into).addScaledVector(fingers,-out.dot(fingers)).normalize();
  fingers.negate();across.crossVectors(fingers,out);palm.setFromRotationMatrix(new Matrix4().makeBasis(across,fingers,out));
  // The elbow keeps to one side all the way: behind him as he sits, out and up as he lies, for there is a mattress under it.
  if(lying)pole.set(rig.side*.75,-.25,.55);else pole.set(rig.side*.55,-.35,-.75);
  let to_=null;
  for(let i=0;i<3;i++){
    // (what the wrist cannot do the hand gives way in, and then the wrist goes to where the fingers still meet the cloth)
    const wrist=point.clone().sub(pinch.clone().applyQuaternion(palm)),{upper,lower}=solveHingeArm(rig,wrist,pole),arm=upper.clone().multiply(lower);
    const pose={hand:{quaternion:arm.clone().invert().multiply(palm)},side:rig.side};limitHand(pose);
    to_={upper,lower,hand:pose.hand.quaternion.clone(),forced:0,wrist};palm.copy(arm).multiply(pose.hand.quaternion);
  }
  // (joint by joint: the arm he comes from was not posed as a hinge, and any other way sets off with a jerk of the elbow)
  rig.arm.quaternion.slerp(to_.upper,w);rig.elbow.quaternion.slerp(to_.lower,w);
  if(w<1)turnHand(rig.hand.quaternion,rig.side,rig.hand.quaternion.clone(),to_.hand,w);else rig.hand.quaternion.copy(to_.hand);
  markSettled(rig);
  shape(rig,PINCH,smoothstep(u,from-reach*.5,from)*(1-smoothstep(u,to,to+back*.45)));
}

export function applyBunkVisitPose(root,visit){
  const pose=visit.pose,{walk}=pose;
  if(pose.seat===0){
    // On his feet, to it and away from it: animateMilo has him standing already.
    root.rotation.y=walk.yaw;root.position.z=walk.depth;root.userData.body.position.y=0;
    if(walk.gait)poseMiloGait(root,walk.gait);
    if(walk.turn)applyAuthoredMiloTurn(root,walk.turn.from,walk.turn.to,walk.turn.progress);
    return;
  }
  const lay=pose.entry===undefined?pose.recline:bedEntryMotion(pose.entry).lay;
  applyBedTransferPose(root,pose,{...BUNK_WAY,top:BUNK_BED.top,lean:.52,edge:BUNK_BED.edge-.075},0);
  restBody(root,lay);applySleepingHands(root,lay,.058);
  // On their way from the bed to his belly the elbows go out round his waist, not through it.
  const wide=smoothstep(lay,.45,.78)*(1-smoothstep(lay,.86,1));if(wide)for(const rig of root.userData.arms)swivelArm(rig,rig.side*.2*wide);
  layHandsFlat(root,smoothstep(pose.seat,.45,1)*(1-.35*lay));
  // (each arm sets off from where it comes to rest by itself, or the elbow would jump as it starts)
  settleArms(root.userData);
  if(pose.opening===null&&pose.covering===null)return;
  // (anatomical left is +x: the hand on the side of the foot of the bed while he sits, on the side of the wall while he lies)
  const {arms}=root.userData,left=arms.find(rig=>rig.side>0),right=arms.find(rig=>rig.side<0),place=new Vector3();
  const at=(key,base,u,hold)=>blanketGrip(key,base+blanketLed(withIt(u,hold)),place)?place.add(root.userData.berth??ORIGIN):null;
  if(pose.opening!==null){
    const u=pose.opening,turn=smoothstep(u,.04,.26)*(1-smoothstep(u,.62,.98)),{chest,head}=root.userData;
    // He looks round to it and turns his shoulders with the arm.
    head.rotation.y+=.45*turn;chest.rotation.y+=.30*turn;
    const hold={from:BLANKET_TAKEN,to:.45,back:.40,way:new Vector3(.72,-.55,-.40)},grip=at('fold',0,u,hold);if(grip)handAtBlanket(root,left,grip,u,hold);
  }else{
    const u=pose.covering;root.userData.head.rotation.x+=.16*smoothstep(u,.05,.25)*(1-smoothstep(u,.75,1));
    for(const [rig,key,hold]of [[left,'wall',{lying:true,from:BLANKET_TAKEN,to:.40,back:.40,way:new Vector3(.82,-.52,-.10)}],[right,'front',{lying:true,from:.49,to:.82,reach:.26,back:.18,way:new Vector3(.84,-.50,.12)}]]){
      const grip=at(key,1,u,hold);if(grip)handAtBlanket(root,rig,grip,u,hold);
    }
  }
}
const ORIGIN=new Vector3();
// The time by which the hand goes with the blanket: exactly while he holds it. It falls in with it a little before and slows
// down after he has let go, making for where he will take it and not running after what flies on.
const FALL_IN=.06;
function withIt(u,{from,to}){
  const d=FALL_IN;
  if(u<from){const t=Math.max(0,u-from+2*d);return from-d+t*t/(4*d);}
  if(u>to){const t=Math.max(0,to+2*d-u);return to+d-t*t/(4*d);}
  return u;
}
