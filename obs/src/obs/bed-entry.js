import {MathUtils,Matrix4,Quaternion,Vector3} from 'three';
import {hingeAngles} from './gym.js';
import {armPose,contactArm,moveArm} from './arm-ik.js';
import {ALLOWED,limitHand} from './arm-limits.js';

export const BED_ENTRY_SECONDS=5.4;
// Until then the second foot stands on the floor.
export const BED_FOLLOW=.32;
const smooth=MathUtils.smootherstep,lerp=MathUtils.lerp;
const X=new Vector3(1,0,0),Y=new Vector3(0,1,0);

// Shared by the visit timeline, the body pose and the comparison study. u: 0 sitting on the edge, 1 lying.
// He leans back a little on his hands to bring a leg up, and pivots on his seat as the legs go round.
export function bedEntryMotion(u){
  return {lay:.24*smooth(u,.02,.24)+.76*smooth(u,.46,1),turn:.52*smooth(u,.04,.44)+.48*smooth(u,.36,.84),depth:smooth(u,.46,.86)};
}

// Each foot in its turn, by the side of the body it is on (anatomical left is +X; the imported bone labels use the
// opposite naming). lift: off the floor and over the edge; settle: down on the mattress; rest: out to where it lies.
// ahead: how far the leg points to his left of the way the pelvis faces, while it is up.
const LEGS={
  [1]:{lift:[0,.25],round:[.04,.40],settle:[.23,.41],rest:[.50,1],ahead:.52},
  [-1]:{lift:[BED_FOLLOW,.57],round:[BED_FOLLOW+.03,.68],settle:[.54,.74],rest:[.62,1],ahead:-.30},
};
const UP={reach:.735,high:.200,low:.155};

export function applySequentialBedEntry(root,{entry:u,depth,bedDepth},{top,standingDepth}){
  const {body,head,arms,legs}=root.userData,{lay,turn}=bedEntryMotion(u);
  const angle=-Math.PI/2*lay,c=Math.cos(angle),s=Math.sin(angle),yaw=Math.PI/2*turn;
  root.rotation.set(0,yaw,0);root.position.z=depth;
  body.rotation.set(angle,0,0);
  body.position.set(0,top+Math.hypot(.134*c,.119*s)-c*.988,-s*.988);
  head.rotation.set(-.05*(1-lay),0,0);
  for(const {arm,elbow,hand,side}of arms){
    arm.rotation.set(lerp(.08,-.10,lay),0,side*.07*(1-lay));
    elbow.rotation.set(lerp(-.12,-.18,lay),0,0);hand.rotation.set(0,0,0);
  }
  propOnHands(root,{lay,entry:u},{top});
  // Everything below is in the cabin's directions, measured from the hip joint: which way the leg points
  // (0 out to the aisle, a quarter turn along the bed), how far out the ankle is and how high.
  const {x,y,z}=root.position,facing=new Quaternion().setFromAxisAngle(Y,yaw),pelvis=facing.clone().multiply(body.quaternion),into=pelvis.clone().invert();
  const hip=new Vector3(),polar=(px,py,pz)=>({way:Math.atan2(px-hip.x,pz-hip.z),out:Math.hypot(px-hip.x,pz-hip.z),high:py-hip.y});
  const lying=new Quaternion().setFromAxisAngle(Y,Math.PI/2).multiply(new Quaternion().setFromAxisAngle(X,-Math.PI/2)),flat=new Quaternion();
  let reachError=0;
  for(const rig of legs){
    const {leg,knee,boot,side}=rig,t=LEGS[side],lift=smooth(u,...t.lift),round=smooth(u,...t.round),settle=smooth(u,...t.settle),rest=smooth(u,...t.rest);
    hip.copy(leg.position).applyQuaternion(body.quaternion).add(body.position).applyQuaternion(facing).add(root.position);
    // The foot stands on the floor until its turn comes, whatever the pelvis does meanwhile.
    const floor=polar(x+side*.100,y+.110,standingDepth+.013),bed=polar(x+.878,y+top+.132,bedDepth-side*.100);
    const up=y+top+lerp(UP.high,UP.low,settle)-hip.y;
    const way=lerp(lerp(floor.way,yaw+t.ahead,round),bed.way,rest),out=lerp(lerp(floor.out,UP.reach,lift),bed.out,rest),high=lerp(lerp(floor.high,up,lift),bed.high,rest);
    // The knee is a hinge: thigh and shin stay in the upright plane the leg points along, the kneecap up.
    const a=knee.position.length(),b=Math.hypot(boot.position.y,boot.position.z),bent=hingeAngles(high,out,a,b);
    reachError=Math.max(reachError,Math.hypot(high,out)-(a+b));
    const along=new Quaternion().setFromAxisAngle(Y,way);
    leg.quaternion.copy(into).multiply(along).multiply(new Quaternion().setFromAxisAngle(X,bent.upper));
    knee.rotation.set(bent.lower+Math.atan2(boot.position.z,-boot.position.y),0,0);
    // The foot hangs a little from the ankle while it is up; it stands flat before and points up after.
    const shin=pelvis.clone().multiply(leg.quaternion).multiply(knee.quaternion),hanging=shin.clone().multiply(new Quaternion().setFromAxisAngle(X,.16));
    boot.quaternion.copy(shin).invert().multiply(flat.clone().slerp(hanging,smooth(lift,0,.55)).slerp(lying,rest));
  }
  root.userData.bedEntryReachError=Math.max(0,reachError);
}

// His hands on the mattress beside and behind him, where they carry the trunk while the legs go round: fingers out
// and back, the wrist off the bed. They lift a little to move on with him as he turns.
const LOOSE={...ALLOWED,sideways:16};
const palm=new Quaternion(),point=new Vector3(),elbowBack=new Vector3(),fingers=new Vector3(),across=new Vector3(),up=new Vector3();
export function propOnHands(root,{lay,entry=0},{top},weight=1){
  const {body,chest,arms}=root.userData,w=weight*(1-smooth(lay,.42,.86));if(!(w>0))return;
  const into=body.quaternion.clone().invert(),back=Math.min(1,lay/.24);
  for(const rig of arms){
    const {side}=rig;
    const step=side>0?bump(entry,.10,.30)+bump(entry,.50,.68):bump(entry,.18,.38)+bump(entry,.60,.78);
    point.set(side*lerp(.225,.275,back),top+.078+.035*step,lerp(-.035,-.235,back)).sub(body.position).applyQuaternion(into);
    // the palm faces the bed, tipped towards the finger ends; it comes off the bed as he goes down
    fingers.set(side*.60,-.74-.9*smooth(lay,.24,.62),-.40).normalize();up.set(0,1,0).addScaledVector(fingers,-fingers.y).normalize();fingers.negate();across.crossVectors(fingers,up);
    palm.setFromRotationMatrix(new Matrix4().makeBasis(across,fingers,up)).premultiply(into);
    elbowBack.set(side*.45,-.1,-1).applyQuaternion(into);
    // (the hand holds nothing: where the wrist would fold too far the palm gives way)
    const pose=contactArm(rig,point,palm,elbowBack,chest);limitHand({hand:{quaternion:pose.hand},side},LOOSE);pose.forced=0;
    moveArm(rig,armPose(rig),pose,w);
  }
}
const bump=(u,a,b)=>u<=a||u>=b?0:Math.sin(Math.PI*(u-a)/(b-a))**2;
