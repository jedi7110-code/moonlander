import {MathUtils,Matrix4,Quaternion,Vector3} from 'three';
import {hingeAngles} from './gym.js';
import {armPose,contactArm,moveArm,solveHingeArm} from './arm-ik.js';
import {ALLOWED,limitHand} from './arm-limits.js';
import {HAND_JOINTS,RESTING_HAND,mixHand,poseHeldHand} from './held-hand.js';
import {setHeldHandFit} from './cup-hand-fit.js';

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

export function applySequentialBedEntry(root,{entry:u,depth,bedDepth},{top,standingDepth,edge,surface=top}){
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
  propOnHands(root,{lay,entry:u},{top:surface,edge});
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
const palm=new Quaternion(),point=new Vector3(),elbowBack=new Vector3(),fingers=new Vector3(),across=new Vector3(),up=new Vector3(),reach=new Vector3(),hand=new Quaternion(),wrist=new Vector3(),wrist2=new Vector3(),shift=new Vector3();
// edge: how far out (z in the cabin) there is a bed to lean on. With it the whole hand stays on the bed: the fingers turn
// back rather than out over the edge, bend back at the knuckles to lie flat, and the wrist is as high as that takes.
export function propOnHands(root,{lay,entry=0},{top,edge=Infinity},weight=1){
  const {body,chest,arms}=root.userData,w=weight*(1-smooth(lay,.42,.86));for(const rig of arms)rig.propped=0;if(!(w>0))return;
  const into=body.quaternion.clone().invert(),back=Math.min(1,lay/.24),flat=Number.isFinite(edge);
  for(const rig of arms){
    const {side}=rig;
    const step=side>0?bump(entry,.10,.30)+bump(entry,.50,.68):bump(entry,.18,.38)+bump(entry,.60,.78);
    point.set(side*lerp(.225,.275,back),top+.078+.035*step,lerp(-.035,-.235,back));
    const over=root.position.z+point.z*Math.cos(root.rotation.y)-point.x*Math.sin(root.rotation.y)-edge;
    if(over>0){point.x+=over*Math.sin(root.rotation.y);point.z-=over*Math.cos(root.rotation.y);}
    if(flat){
      const yaw=root.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw),z=root.position.z+point.z*c-point.x*s;
      reach.set(side*.83*c-.55*s,0,-side*.83*s-.55*c);const most=Math.max(-1,(edge+.068-z)/.18);reach.z=Math.max(-1,most-gently(most-reach.z,.2));
      reach.x=Math.sign(reach.x)*Math.sqrt(Math.max(0,1-reach.z*reach.z));
      reach.set(reach.x*c-reach.z*s,0,reach.x*s+reach.z*c);
    }
    point.sub(body.position).applyQuaternion(into);
    // the palm faces the bed, tipped towards the finger ends; it comes off the bed as he goes down
    if(flat)fingers.copy(reach).multiplyScalar(.90).setY(-.43).normalize();else fingers.set(side*.60,-.74-.9*smooth(lay,.24,.62),-.40).normalize();
    up.set(0,1,0).addScaledVector(fingers,-fingers.y).normalize();fingers.negate();across.crossVectors(fingers,up);
    palm.setFromRotationMatrix(new Matrix4().makeBasis(across,fingers,up)).premultiply(into);
    elbowBack.set(side*.45,-.1,flat?-1.4:-1).applyQuaternion(into);
    // (the hand holds nothing: where the wrist would fold too far the palm gives way)
    const pose=flat?hingeArm(rig,point,palm,elbowBack):contactArm(rig,point,palm,elbowBack,chest);limitHand({hand:{quaternion:pose.hand},side},LOOSE);pose.forced=0;
    const from=armPose(rig);if(!flat){moveArm(rig,from,pose,w);continue;}
    // (never quite straight: an elbow that comes to the end of its stretch snaps shut)
    const way=wristOf(rig,new Vector3()).lerp(point,w),carry=arc=>moveArm(rig,from,pose,w,withinReach(rig,arc.add(way)).sub(way));carry(shift.set(0,0,0));
    // (once he is about to put it down: as high as lets it lie on the mattress, and as far in as keeps the finger ends on
    // it; it turns a little with the forearm, so look again)
    const yaw=root.rotation.y,near=smooth(w,0,.75);let lift=0,inward=0;
    for(let i=0;i<4;i++){
      hand.copy(body.quaternion).multiply(rig.arm.quaternion).multiply(rig.elbow.quaternion).multiply(rig.hand.quaternion);
      wristOf(rig,wrist).applyQuaternion(body.quaternion).add(body.position);
      const down=-reach.set(0,-1,0).applyQuaternion(hand).y;rig.propped=w*MathUtils.clamp(Math.asin(MathUtils.clamp(down,-1,1)),0,.70);
      // how much it would take from where the hand was going, all in all; both set in gently, or the elbow would start with a jerk
      const sunk=top+.035*step-(wrist.y+lowestOf(rig,hand,rig.propped,yaw))+lift*near;
      const out=root.position.z+wrist.z*Math.cos(yaw)-wrist.x*Math.sin(yaw)+lowestOf.out-edge-.068+inward*near;
      lift=Math.max(-.05,sunk*w*w+gently(sunk)*(1-w*w));inward=gently(out);
      carry(shift.set(inward*Math.sin(yaw),lift,-inward*Math.cos(yaw)).multiplyScalar(near).applyQuaternion(into));
    }
  }
}
const wristOf=({arm,elbow,hand},out)=>out.copy(hand.position).applyQuaternion(elbow.quaternion).add(elbow.position).applyQuaternion(arm.quaternion).add(arm.position);
// The last few centimetres of his reach are used up slowly.
function withinReach({arm,elbow,hand},at){
  const full=elbow.position.length()+hand.position.length(),easy=full*.955,rest=full*.04;at.sub(arm.position);const far=at.length();
  if(far>easy)at.multiplyScalar((easy+rest*(1-Math.exp((easy-far)/rest)))/far);
  return at.add(arm.position);
}
// The arm with its elbow where the pole has it, out to the side all the way: looked for, it lies now behind his back and now
// beside him, and goes from one to the other in a frame.
function hingeArm(rig,wrist,rotation,pole){
  const {upper,lower}=solveHingeArm(rig,wrist,pole);
  return{upper,lower,hand:upper.clone().multiply(lower).invert().multiply(rotation),wrist:wrist.clone()};
}
// The lowest place of a hand turned like this, from the wrist, the fingers bent back at the knuckles by an angle: ball and
// heel of the hand, finger ends. (.out: how far those reach out toward the aisle, he himself turned by yaw)
function lowestOf({hand:{scale},side},turned,back,yaw){
  const c=Math.cos(back),s=Math.sin(back);let least=Infinity;lowestOf.out=-Infinity;
  const see=(x,y,z,thick)=>{const p=wrist2.set(-side*x*scale.x,y*scale.y,z*scale.z).applyQuaternion(turned);least=Math.min(least,p.y-thick);};
  see(0,-.02,-.006,.018);
  for(const [knuckle,,,tip]of HAND_JOINTS.fingers){
    see(knuckle[0],knuckle[1],knuckle[2]-.012,.010);
    const y=tip[1]-knuckle[1],z=tip[2]-knuckle[2];see(tip[0],knuckle[1]+y*c+z*s,knuckle[2]+z*c-y*s,.008);
    lowestOf.out=Math.max(lowestOf.out,wrist2.z*Math.cos(yaw)-wrist2.x*Math.sin(yaw)+.008);
  }
  return least;
}
// Nothing below zero and all of it above, with a round corner between.
const gently=(x,corner=.03)=>(x+Math.sqrt(x*x+corner*corner))/2;
const bump=(u,a,b)=>u<=a||u>=b?0:Math.sin(Math.PI*(u-a)/(b-a))**2;

// Flat on the bed, or on himself.
const FLAT={fingers:[[.10,-.05,.10,.05],[.07,-.02,.08,.04],[.05,.01,.08,.04],[.05,.04,.08,.04]],thumb:[[0,.02,0],[.05],[.05]]};
// (leaning on it, the fingers bend back at the knuckles to lie on the sheet, the thumb out beside them)
export const flatHand=({flat=0,propped=0,aside=0})=>{
  const {fingers,thumb:[root,...ends]}=mixHand(RESTING_HAND,FLAT,flat),out=Math.max(aside,Math.min(1,propped/.35));
  return{fingers:fingers.map(([knuckle,...rest])=>[knuckle-propped,...rest]),thumb:[[root[0]-.45*out,...root.slice(1)],...ends]};
};
// On the way from leaning on them to where they lie beside him the hands go over the bed, not through it. `lie`: how far
// they have come to lie on it by themselves.
export function keepHandsOut(root,top,lie=0){
  const {body,arms}=root.userData,into=body.quaternion.clone().invert(),yaw=root.rotation.y;
  for(const rig of arms)for(let i=0;i<3;i++){
    hand.copy(body.quaternion).multiply(rig.arm.quaternion).multiply(rig.elbow.quaternion).multiply(rig.hand.quaternion);
    const sunk=top-(wristOf(rig,wrist).applyQuaternion(body.quaternion).add(body.position).y+lowestOf(rig,hand,rig.propped??0,yaw)),by=sunk>0?sunk:sunk*lie;if(Math.abs(by)<1e-4)break;
    const now=armPose(rig);moveArm(rig,now,now,0,shift.set(0,by,0).applyQuaternion(into));
  }
}
// Both hands as they lie at the moment (propOnHands says how far the fingers bend back), `flat`: how far opened from rest,
// `aside`: how far the thumb is at least laid out beside them.
export function layHandsFlat(root,flat,aside=0){
  setHeldHandFit(root,0);
  for(const rig of root.userData.arms){rig.flat=flat;rig.aside=aside;if(rig.held)poseHeldHand(rig,flatHand(rig));}
}
