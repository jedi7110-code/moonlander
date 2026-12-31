import * as THREE from 'three';
import {solveHingeArm} from './arm-ik.js';
import {solveStandingLeg} from './leg-ik.js';
import {layMiloHand} from './milo-hands.js';

// Externally rotate each thigh around its hip-to-ankle axis. The knees open
// without sliding the feet, stretching a limb or adding a sideways knee hinge.
export function applySeatedLegSpread(root,weight=1){
  for(const {leg,knee,boot,side}of root.userData.legs){
    const ankle=boot.position.clone().applyQuaternion(knee.quaternion).add(knee.position).applyQuaternion(leg.quaternion);
    const spread=new THREE.Quaternion().setFromAxisAngle(ankle.normalize(),-side*.42*weight);
    leg.quaternion.premultiply(spread);
    const toeOut=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),side*.12*weight);
    boot.quaternion.copy(leg.quaternion).multiply(knee.quaternion).invert().multiply(toeOut);
  }
}

// Reaching over a table he slides forward on the seat. His feet stay where they stand and his knees halfway behind the hips; where
// an ankle folds no further the heel comes up, and where it tips no further sideways he stands on the edge of his sole.
const TIP=.345,EDGE=new THREE.Vector3(.055,-.107,.105),FORWARD=new THREE.Vector3(0,0,1);
export function keepSeatedFeet({userData:{body,legs}}){
  const {x,z}=body.position;if(!x&&!z)return;
  const slid=new THREE.Vector3(x,0,z);
  for(const rig of legs){
    const {leg,knee,boot,side}=rig,shin=leg.quaternion.clone().multiply(knee.quaternion);
    const ankle=boot.position.clone().applyQuaternion(shin).add(knee.position.clone().applyQuaternion(leg.quaternion)).add(leg.position);
    const foot=shin.multiply(boot.quaternion),pole=FORWARD.clone().applyQuaternion(leg.quaternion).normalize().lerp(new THREE.Vector3(side*.2-x/2,0,1),THREE.MathUtils.smoothstep(slid.length(),0,.2));ankle.sub(slid);
    solveStandingLeg(rig,ankle,foot,pole);
    // (how the foot sits on the shin: folded about the ankle's own axis, and what it is tipped by besides)
    const fold=new THREE.Quaternion(boot.quaternion.x,0,0,boot.quaternion.w).normalize(),tip=boot.quaternion.clone().multiply(fold.clone().invert()),over=2*Math.acos(Math.min(1,Math.abs(tip.w)))-TIP;
    if(over<=0)continue;
    const way=Math.sign(tip.z*tip.w),roll=new THREE.Quaternion().setFromAxisAngle(FORWARD,-way*over),edge=EDGE.clone();edge.x*=way;
    solveStandingLeg(rig,ankle.add(edge.clone().sub(edge.clone().applyQuaternion(roll)).applyQuaternion(foot)),foot.multiply(roll),pole);
  }
}

// Place the whole palm on the matching thigh, following the actual hip and
// knee rotations. Fixed arm angles leave downward fingers inside the trousers.
// The thigh gets thinner toward the knee and falls away to the inside: a hand laid along its bone touched with the heel alone
// and held the fingers 5 to 7 cm in the air. It is tipped and leant to the cloth (numbers from studies/lap-hands-fit.mjs).
export const THIGH_HAND=Object.freeze({x:0,y:-.20,z:.1553,tip:.36,lean:.20});
const lie=side=>new THREE.Quaternion().setFromEuler(new THREE.Euler(THIGH_HAND.tip,side*THIGH_HAND.lean,0,'YXZ'));
export function applyThighHands(root,weight=1,handWeights=null){
  const {arms,legs}=root.userData;
  for(const [index,rig]of arms.entries()){
    const w=THREE.MathUtils.clamp(weight*(handWeights?.[index]??1),0,1);if(w<=0)continue;
    const thigh=legs.find(leg=>leg.side===rig.side).leg;
    const normal=new THREE.Vector3(0,0,1).applyQuaternion(thigh.quaternion);
    const rest=new THREE.Vector3(-rig.side*THIGH_HAND.x,THIGH_HAND.y,THIGH_HAND.z).applyQuaternion(thigh.quaternion).add(thigh.position);
    const lower=rig.arm.quaternion.clone().multiply(rig.elbow.quaternion);
    const wrist=rig.hand.position.clone().applyQuaternion(lower).add(rig.elbow.position.clone().applyQuaternion(rig.arm.quaternion)).add(rig.arm.position);
    const rotation=lower.clone().multiply(rig.hand.quaternion).slerp(thigh.quaternion.clone().multiply(lie(rig.side)),w);
    wrist.lerp(rest,w).addScaledVector(normal,.018*Math.sin(Math.PI*w));
    const pose=solveHingeArm(rig,wrist,new THREE.Vector3(rig.side*.10,-.7,-.20));
    rig.arm.quaternion.copy(pose.upper);rig.elbow.quaternion.copy(pose.lower);
    rig.hand.quaternion.copy(pose.upper).multiply(pose.lower).invert().multiply(rotation);
    layMiloHand(rig,w);
  }
}
