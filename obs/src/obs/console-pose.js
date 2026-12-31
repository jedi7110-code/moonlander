import {MathUtils,Quaternion,Vector3} from 'three';
import {ARM_HANG,HEAD_AT,SHOULDER} from './figure-size.js';
import {applyAuthoredMiloTurn} from './milo-turn.js';
import {relaxMiloHand} from './milo-hands.js';
import {applyThighHands} from './seated-pose.js';
import {armPose,moveArm} from './arm-ik.js';
import {solveStandingLeg} from './leg-ik.js';
import {smooth} from './heading.js';
import {CONSOLE_SEAT} from './layout.js';
import {CONSOLE_BACKING,CONSOLE_SEATING} from './console-visit.js';

// Milo sitting down in the pilot's chair and getting up again (console-visit.js). He comes in the pose animateMilo has
// just given him: standing for the parts on his feet, sitting at the keys for the rest, which is where this one ends.
const LEAN=.46,PIVOT=1.0;          // rad he bends forward half way down, his weight over his feet; and how high he bends
const LIFT=.028;                   // m his feet come off the floor while he turns with the chair
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z),FORWARD=v(0,0,1),turned=yaw=>new Quaternion().setFromAxisAngle(v(0,1,0),yaw);
const {lerp,clamp}=MathUtils;

function hangArms({arms,bodySkin}){
  for(const rig of arms){
    rig.arm.rotation.set(-.05,0,rig.side*ARM_HANG);rig.elbow.rotation.set(-.08,0,0);
    rig.hand.rotation.set(0,bodySkin?rig.side*Math.PI/2:0,0);relaxMiloHand(rig);
  }
}
const fingerJoints=({fingers,thumb})=>[...fingers.flatMap(f=>[f,...f.userData.links]),thumb,thumb.userData.ip];
const fingersNow=rig=>fingerJoints(rig).map(joint=>joint.quaternion.clone());
const fingersFrom=(rig,to,weight)=>fingerJoints(rig).forEach((joint,i)=>joint.quaternion.slerp(to[i],weight));
// The knee's way out from the straight line hip to ankle, as the leg is posed now, and where its ankle is.
function legNow({leg,knee,boot}){
  const thigh=knee.position.clone().applyQuaternion(leg.quaternion),shin=leg.quaternion.clone().multiply(knee.quaternion);
  const ankle=boot.position.clone().applyQuaternion(shin).add(thigh).add(leg.position),axis=ankle.clone().sub(leg.position).normalize();
  return {ankle,pole:thigh.addScaledVector(axis,-thigh.dot(axis)).normalize(),foot:shin.multiply(boot.quaternion)};
}
// Small steps backwards: the feet on the floor stay where they are, the hips come down as far as the legs need.
function backUp(root,{feet,fraction,u}){
  const {body,arms,legs}=root.userData,at=legs.map(({side})=>{const foot=feet.find(f=>f.side===side);return v(side*.100,.110+.042*foot.lift,.013+CONSOLE_BACKING*(fraction-foot.along));});
  // (a leg drawn quite straight snaps at the knee: a trace of slack while he steps, none at either end)
  const slack=.0025*(smooth(u/.16)*smooth((1-u)/.16))**2,length=legs[0].knee.position.length()+legs[0].boot.position.length()-1e-5-slack;
  // (over the foot that stands)
  body.position.x+=.012*(feet[0].lift-feet[1].lift);
  let drop=0;legs.forEach(({leg},i)=>{drop=Math.max(drop,leg.position.y+body.position.y-at[i].y-Math.sqrt(Math.max(.01,length*length-(at[i].x-body.position.x-leg.position.x)**2-(at[i].z-body.position.z)**2)));});
  body.position.y-=Math.max(drop,.012*Math.max(feet[0].lift,feet[1].lift)**2);
  legs.forEach((rig,i)=>solveStandingLeg(rig,at[i].clone().sub(body.position),new Quaternion(),FORWARD,{most:0}));
  for(const {arm,side}of arms)arm.rotation.x+=.10*((feet[(1-side)/2].along-feet[(side+1)/2].along)*1.5);
}
// The trunk bends forward from the hips; shoulders and head go with it, the head a little less.
export function bendTrunk(root,angle){
  const {chest,head,arms}=root.userData;
  chest.rotation.x=angle;chest.position.set(0,PIVOT*(1-Math.cos(angle)),-PIVOT*Math.sin(angle));chest.updateMatrix();
  for(const {arm,side}of arms)arm.position.set(side*SHOULDER.x,SHOULDER.y,0).applyMatrix4(chest.matrix);
  head.position.fromArray(HEAD_AT).applyMatrix4(chest.matrix);head.rotation.x+=angle*.45;
}

export function applyConsolePose(root,visit){
  const pose=visit.pose,{body,arms,legs}=root.userData,part=pose.part;
  root.rotation.y=pose.yaw;root.position.x=pose.x;root.position.z=pose.z;
  if(part==='turn'||part==='back'){
    hangArms(root.userData);
    // (no breathing up and down on straight legs meanwhile: a hair's breadth of it bends a planted knee by a hand's)
    body.position.y=0;if(pose.steps)backUp(root,pose.steps);
    if(pose.turn)applyAuthoredMiloTurn(root,pose.turn.from,pose.turn.to,pose.turn.progress);
    return;
  }
  if(pose.reach>=1)return;
  // How he ends up: hips on the cushion, hands on the keys.
  const desk=arms.map(armPose),keys=arms.map(fingersNow);
  const end=legs.map(legNow),low=body.position.y,u=pose.sitting;
  // The hips go back first and then down; never so high that a leg would have to stretch.
  const back=CONSOLE_SEAT.z+CONSOLE_SEATING.stand-pose.z,length=legs[0].knee.position.length()+legs[0].boot.position.length()-1e-5;
  const reach=legs[0].leg.position.y-.110-Math.sqrt(Math.max(.01,length*length-(back+.013)**2));
  // (squared: a straight leg's knee comes forward with the root of what the hips come down)
  body.position.y=Math.min(low*smooth(u)**2,-Math.max(0,reach));
  bendTrunk(root,LEAN*Math.sin(Math.PI*smooth(u))**1.4);
  // Feet: where he stood while he sits down; off the floor and drawn to their place before the seat while the chair turns.
  const w=smooth(pose.swinging/.35),lift=LIFT*Math.min(smooth(pose.swinging/.16),smooth((1-pose.swinging)/.16)),open=smooth((u-.15)/.85);
  legs.forEach((rig,i)=>{
    const planted=v(rig.side*.100,.110-body.position.y,back+.013),foot=new Quaternion().slerp(end[i].foot,w);
    planted.lerp(end[i].ankle,w).y+=lift;
    solveStandingLeg(rig,planted,foot,FORWARD.clone().lerp(end[i].pole,open),{most:0});
  });
  hangArms(root.userData);
  for(const {arm,side}of arms)if(u<1){arm.position.set(side*SHOULDER.x,SHOULDER.y,0).applyMatrix4(root.userData.chest.matrix);}
  // Hands go to the thighs as he sits down, stay there while the chair turns, and from there up on to the keys.
  // (the arm is carried there from the way it hangs: solved for the way between, it would roll over at the first moment)
  const hanging=arms.map(armPose),loose=arms.map(fingersNow),down=smooth((u-.02)/.76);
  applyThighHands(root,1);
  if(down<1)arms.forEach((rig,i)=>{moveArm(rig,hanging[i],armPose(rig),down);fingersFrom(rig,loose[i],1-down);});
  if(pose.reach>0)arms.forEach((rig,i)=>{
    moveArm(rig,armPose(rig),desk[i],pose.reach,v(0,.09*Math.sin(Math.PI*pose.reach),-.05*Math.sin(Math.PI*pose.reach)));
    fingersFrom(rig,keys[i],pose.reach);
  });
}
