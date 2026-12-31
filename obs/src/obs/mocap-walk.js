import {SHOULDER,ARM_HANG,NECK_Y} from './figure-size.js';
import * as THREE from 'three';
import {solveHingeLeg} from './leg-ik.js';
import {relaxMiloHand} from './milo-hands.js';
import miloWalkData from './milo-walk-cycle.json' with {type:'json'};
// How much further out the arms swing, in radians, for the bent fingers to pass the thigh.
export const HAND_ROOM=.05;
export {miloWalkData};

const down=new THREE.Vector3(0,-1,0),xAxis=new THREE.Vector3(1,0,0),yAxis=new THREE.Vector3(0,1,0);
const hipPivot=new THREE.Vector3(0,.970,0),neckPivot=new THREE.Vector3(0,NECK_Y,0);
const support=[[-.04,-.107,-.09],[.04,-.107,-.09],[-.055,-.107,.105],[.055,-.107,.105],[-.02,-.107,.175],[.02,-.107,.175]];

function soleSupport(boot){
  if(boot.userData.walkSoleSupport)return boot.userData.walkSoleSupport;
  const sole=boot.getObjectByName('Anatomical combat boot sole');
  if(!sole)return support;
  if(!sole.geometry.boundingBox)sole.geometry.computeBoundingBox();
  const {min,max}=sole.geometry.boundingBox;
  // The continuous treadless sole reaches beyond the old, separate tread
  // contacts at the toe and heel. Include those ends when the foot rolls.
  return boot.userData.walkSoleSupport=[min.x,max.x].flatMap(x=>[min.z,max.z].map(z=>[x,min.y,z]));
}

// Periodic cubic interpolation preserves velocity through the loop boundary.
export function sampleWalk(data,time){
  const phase=((time/data.duration)%1+1)%1*data.count,index=Math.floor(phase),t=phase-index;
  const frames=[-1,0,1,2].map(offset=>data.frames[(index+offset+data.count)%data.count]);
  const out={};
  for(let j=0;j<data.names.length;j++){
    const xyz=[0,1,2].map(axis=>{
      const [a,b,c,d]=frames.map(f=>f[j*3+axis]);
      return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
    });
    out[data.names[j]]=new THREE.Vector3(...xyz);
  }
  return out;
}
function orientation(across,vertical){
  const y=vertical.clone().normalize(),x=across.clone().addScaledVector(y,-across.dot(y)).normalize(),z=new THREE.Vector3().crossVectors(x,y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
}

// `stride` scales how far the feet reach ahead of and behind the hips: a
// walk driven with stride s covers s cycle distances per cycle without the
// planted foot sliding (the stair trips shorten the step this way).
export function applyMocapWalk(root,data,time,stride=1){
  const p=sampleWalk(data,time);
  if(stride!==1)for(const prefix of ['Left','Right']){
    const ankle=p[prefix+'Foot'],knee=p[prefix+'Leg'],shift=(ankle.z-p.Hips.z)*(stride-1);
    ankle.z+=shift;p[prefix+'ToeBase'].z+=shift;knee.z+=(knee.z-p.Hips.z)*(stride-1);
  }
  applyMocapSample(root,data,p);
}

// STANCE_REACH: hip to ankle of a leg bent by 11 degrees. CARRIED: how much higher than in the recording the
// hips go at most. SOFT: how gradually one leg takes over from the other (m).
const STANCE_REACH=.8545,CARRIED=.028,SOFT=.004;
const WALK_GAZE=.05,KNEE_AHEAD=new THREE.Vector3(0,0,.16);
const at0=(frame,data,name)=>new THREE.Vector3().fromArray(frame,data.names.indexOf(name)*3);
// Mean direction of each arm segment over the cycle (the swing is scaled about it).
const armMeans=new WeakMap();
function meanArms(data){
  if(armMeans.has(data))return armMeans.get(data);
  const result={};
  for(const prefix of ['Left','Right']){
    const upper=new THREE.Vector3(),lower=new THREE.Vector3(),at=(frame,name)=>new THREE.Vector3().fromArray(frame,data.names.indexOf(name)*3);
    for(const frame of data.frames){
      upper.add(at(frame,prefix+'ForeArm').sub(at(frame,prefix+'Arm')).normalize());
      lower.add(at(frame,prefix+'Hand').sub(at(frame,prefix+'ForeArm')).normalize());
    }
    result[prefix]={upper:upper.normalize(),lower:lower.normalize()};
  }
  // How far the recorded neck bone leans on average: a neck does, under a head that is held level.
  const neckBone=new THREE.Vector3();for(const frame of data.frames)neckBone.add(at0(frame,data,'Head').sub(at0(frame,data,'Neck')).normalize());
  result.nod=Math.atan2(neckBone.z,neckBone.y);
  result.hipHeight=data.frames.reduce((sum,frame)=>sum+frame[data.names.indexOf('Hips')*3+1],0)/data.frames.length;
  armMeans.set(data,result);return result;
}
// from: share of the leg's length from which it stretches more gently; turned: rad the foot is turned for all of it
const EASE={from:.985,turned:.2},ANKLE_TURN=.05,HANGING=[.1,1]; // (rad; how far its toes point down)
function easeReach(way,length,share){
  const d=way.length(),from=EASE.from*length,room=length-from;
  return d>from?way.multiplyScalar(1+share*((from+room*(1-Math.exp(-(d-from)/room)))/d-1)):way;
}
const upright=new THREE.Quaternion(),standElbow=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.08,0,0));

// Pose the figure from one sample of joint positions (root space).
//   walk  0..1: 0 is the standing pose (upright, arms at rest, feet flat), 1 the sample
//   sway  scales the rotation of pelvis and trunk away from upright
//   arms  scales the arm swing about its mean
//   lift  raises the hips (m); bob scales their rise and fall within a step
//   centre  sideways position of the walking line in the sample; sideSway scales the
//           hips' sway about it, aside shifts them (m); forward: the hips ahead of the root (m, with feet)
//   feet  {Left,Right}: {x,z} of the ankle in root space, `lift` 0..1 scaling its height over the
//         floor, `pitch` 0..1 scaling the roll of the foot (default: lift), `turnout` 0..1
//         scaling how far the toes point outward, `stride` the local scale of the step (for the knee),
//         `rest` 0..1 how far the leg is simply the standing leg (only where the foot stands at rest),
//         `bend` (x,z) => {x,z,yaw}: where that place is, and how the foot is turned, on a bent way (lane-walk.js),
//         `ahead` how far the knee's aim is put forward of the measured one (m, default .30)
//   tight  0..1, a bend as tight as beside the stairs, a foot on it turned by as much as 60 degrees against the hips: the leg stretches
//         gently towards one out of its reach, instead of the knee snapping straight (some millimetres short of the place),
//         and what an ankle cannot turn the thigh does
// Without options this is the plain mocap pose.
export function applyMocapSample(root,data,p,{walk=1,sway=1,arms:armSwing=1,lift=0,bob=1,centre=0,sideSway=1,aside=0,forward=0,feet=null,tight=0}={}){
  const {body,chest,head,arms,legs}=root.userData,plain=walk===1&&sway===1;
  const pelvis=orientation(p.RightUpLeg.clone().sub(p.LeftUpLeg),p.Spine.clone().sub(p.Hips));
  const torso=orientation(p.RightArm.clone().sub(p.LeftArm),p.Neck.clone().sub(p.Hips));
  const skull=orientation(p.RightArm.clone().sub(p.LeftArm),p.Head.clone().sub(p.Neck));
  // Level, the eyes on the way a few metres ahead.
  skull.multiply(new THREE.Quaternion().setFromAxisAngle(xAxis,WALK_GAZE-meanArms(data).nod));
  if(!plain){for(const q of [pelvis,torso])q.copy(upright.clone().slerp(q,walk*sway));skull.copy(upright.clone().slerp(skull,walk));}
  const inversePelvis=pelvis.clone().invert(),hip=p.Hips.clone();
  hip.y+=.107-data.ankleHeight+.006;
  if(feet){hip.x=(hip.x-centre)*sideSway;hip.z=forward;}
  if(bob!==1){const mean=meanArms(data).hipHeight+.107-data.ankleHeight+.006;hip.y=mean+(hip.y-mean)*bob;}
  if(walk!==1)hip.lerpVectors(hipPivot,hip,walk);
  hip.y+=lift;hip.x+=aside;
  // The feet first: how high the hips are carried depends on where they stand.
  const stood=new Map(),reaches=[];
  for(const {leg,knee,boot,side} of legs){
    const prefix=side<0?'Left':'Right',ankle=p[prefix+'Foot'],toe=p[prefix+'ToeBase'],placed=feet?.[prefix],raise=placed?placed.lift:1,roll=placed?placed.pitch??raise:1;
    const forward=toe.clone().sub(ankle);if(placed?.turnout!==undefined)forward.x*=placed.turnout;forward.normalize();
    const right=xAxis.clone().addScaledVector(forward,-forward.x).normalize();
    const foot=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,new THREE.Vector3().crossVectors(forward,right),forward));
    // The BVH toe offset slopes downward even in a flat-footed rest pose.
    foot.multiply(new THREE.Quaternion().setFromAxisAngle(xAxis,Math.atan2(-1.39921,5.47975)));
    if(roll!==1)foot.copy(upright.clone().slerp(foot,roll));
    const bottom=Math.min(...soleSupport(boot).map(a=>new THREE.Vector3(...a).applyQuaternion(foot).y));
    // How far the recorded foot is off the floor: at the ball, or, toes up, at the heel (an ankle over a
    // foot set down on its heel is higher than over a flat one, and still the foot is down).
    const toesUp=new THREE.Vector3(0,0,1).applyQuaternion(foot).y,heel=ankle.y-data.ankleHeight*Math.sqrt(1-toesUp**2)-.075*Math.max(0,toesUp);
    const clearance=Math.max(0,Math.min(heel,toe.y-data.toeHeight)-.003)*raise;
    const target=ankle.clone();target.y=.006+clearance-bottom;
    if(placed){
      // Standing, the ankle is exactly where the straight leg puts it (a few millimetres of error
      // would bend the knee visibly): the standing rig's soles are 3 mm lower than the walk's.
      // `turnout` is also how far the footfall is a walking one.
      const rest=leg.position.clone().add(knee.position).add(boot.position);
      target.x=placed.x;target.z=placed.z+rest.z*(1-(placed.turnout??1));target.y-=.003*(1-walk);
    }
    const turned=placed?.bend?.(target.x,target.z);
    // (hanging toes down as it swings, it goes with the leg: turned about the upright then, the ankle would be wrung)
    if(turned&&tight)turned.yaw*=1-tight*THREE.MathUtils.smoothstep(-new THREE.Vector3(0,0,1).applyQuaternion(foot).y,...HANGING);
    if(turned){target.x=turned.x;target.z=turned.z;foot.premultiply(new THREE.Quaternion().setFromAxisAngle(yAxis,turned.yaw));}
    stood.set(side,{foot,target,placed,turned:turned?.yaw??0});
    const joint=leg.position.clone().sub(hipPivot).applyQuaternion(pelvis).add(hip),x=target.x-joint.x,z=target.z-joint.z;
    reaches.push(target.y-joint.y+Math.sqrt(Math.max(.01,STANCE_REACH**2-x*x-z*z))+4*Math.max(0,clearance-.015));
  }
  // Nobody walks on bent knees: the leg he stands on carries the hips as high as it reaches, all but straight.
  const rise=-SOFT*Math.log([CARRIED,...reaches].reduce((sum,v)=>sum+Math.exp(-v/SOFT),0));
  hip.y+=Math.max(-.04,rise)*walk;
  body.quaternion.copy(pelvis);body.position.copy(hip).sub(hipPivot.clone().applyQuaternion(pelvis));
  chest.scale.set(1,1,1);chest.quaternion.copy(inversePelvis).multiply(torso);
  chest.position.copy(hipPivot).sub(hipPivot.clone().applyQuaternion(chest.quaternion));chest.updateMatrix();
  head.quaternion.copy(inversePelvis).multiply(skull);
  head.position.copy(neckPivot).applyMatrix4(chest.matrix).sub(new THREE.Vector3(0,-.030,.009).applyQuaternion(head.quaternion));
  for(const {arm,elbow,hand,side,fingers,thumb} of arms){
    const prefix=side<0?'Left':'Right';
    let upperDirection=p[prefix+'ForeArm'].clone().sub(p[prefix+'Arm']).normalize(),lowerDirection=p[prefix+'Hand'].clone().sub(p[prefix+'ForeArm']).normalize();
    if(armSwing!==1){const mean=meanArms(data)[prefix];upperDirection=mean.upper.clone().lerp(upperDirection,armSwing).normalize();lowerDirection=mean.lower.clone().lerp(lowerDirection,armSwing).normalize();}
    const upper=new THREE.Quaternion().setFromUnitVectors(down,upperDirection),lower=new THREE.Quaternion().setFromUnitVectors(down,lowerDirection);
    // The recorded walker held his elbows well out (20 to 40 degrees). Bring them in to the ten or so of
    // an easy walk, in chest space and without touching the swing, and let the forearms hang under them.
    const inChest=torso.clone().invert(),ahead=new THREE.Vector3(0,0,1).applyQuaternion(torso);
    for(const [segment,keep]of [[upper,.34],[lower,.42]]){
      const direction=down.clone().applyQuaternion(segment).applyQuaternion(inChest);
      segment.premultiply(new THREE.Quaternion().setFromAxisAngle(ahead,(keep-1)*Math.atan2(direction.x,-direction.y)+side*HAND_ROOM));
    }
    if(walk!==1){
      const rest=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.05,0,side*ARM_HANG,'XYZ')),restLower=rest.clone().multiply(standElbow);
      upper.copy(rest.slerp(upper,walk));lower.copy(restLower.slerp(lower,walk));
    }
    arm.position.set(side*SHOULDER.x,SHOULDER.y,0).applyMatrix4(chest.matrix);
    // The recording gives points, not joints: roll the upper arm until the elbow,
    // a hinge, bends the way the forearm goes. The hand goes along half
    // the way: turned only at the forearm, the palms would face forward.
    const bend=down.clone().applyQuaternion(lower).applyQuaternion(upper.clone().invert());
    upper.multiply(new THREE.Quaternion().setFromAxisAngle(yAxis,Math.atan2(bend.x,bend.z)));
    arm.quaternion.copy(inversePelvis).multiply(upper);elbow.rotation.set(-Math.atan2(Math.hypot(bend.x,bend.z),-bend.y),0,0);
    hand.rotation.set(0,side*Math.PI/2,0);hand.quaternion.premultiply(upper.multiply(elbow.quaternion).invert().multiply(lower).slerp(upright,.5));
    relaxMiloHand({fingers,thumb,side});
  }
  for(const {leg,knee,boot,side} of legs){
    const prefix=side<0?'Left':'Right',{foot,target,placed,turned}=stood.get(side);
    target.sub(body.position).applyQuaternion(inversePelvis);
    if(tight&&turned)easeReach(target.sub(leg.position),knee.position.length()+boot.position.length(),tight*Math.min(1,Math.abs(turned)/EASE.turned)).add(leg.position);
    const pole=p[prefix+'Leg'].clone();pole.y+=.107-data.ankleHeight+.006;
    if(placed){
      // the knee keeps its place relative to the hips; standing, it points straight ahead
      // (and well ahead of the leg, so that it never bends backward where the steps shrink to nothing)
      const offset=p[prefix+'Leg'].clone().sub(p.Hips);offset.z=offset.z*(placed.stride??1)+(placed.ahead??.30);
      pole.copy(hip).add(offset).lerp(new THREE.Vector3(side*.100,.535,.30),1-walk);
    }
    pole.sub(body.position).applyQuaternion(inversePelvis);
    // The recorded knee says which way it bends. Off a nearly straight leg that is a matter of millimetres:
    // there it points ahead, a little out, and the thigh is not wrung by them.
    const along=target.clone().sub(leg.position).normalize(),way=pole.sub(leg.position);way.addScaledVector(along,-way.dot(along));
    way.add(KNEE_AHEAD);if(turned)way.applyAxisAngle(yAxis,turned/2+tight*Math.sign(turned)*Math.max(0,Math.abs(turned)/2-ANKLE_TURN));   // (the knee between the hips and the foot)
    solveHingeLeg({leg,knee,boot},target,way);
    if(placed?.rest>0){leg.quaternion.slerp(upright,placed.rest);knee.quaternion.slerp(upright,placed.rest);}
    boot.quaternion.copy(pelvis).multiply(leg.quaternion).multiply(knee.quaternion).invert().multiply(foot);
  }
  root.userData.updateWristTwists?.();
}
