import {Vector3,Quaternion,Euler,MathUtils} from 'three';
import {applyLoungeSpine,updateMiloSpine} from './milo-spine.js';
import {updateMiloNeck} from './milo-neck.js';
import {solveHingeArm} from './arm-ik.js';

const vec=(...v)=>new Vector3(...v);
const palmDown=new Quaternion().setFromEuler(new Euler(-Math.PI/2,-Math.PI/2,0,'YXZ'));
const tuckedFist=new Quaternion().setFromEuler(new Euler(-1.35,1.80,0,'YXZ'));
const smooth=MathUtils.smoothstep;
function aim(limb,wrist,pole,weight,orientation){
  const reach=limb.elbow.position.length()+limb.hand.position.length()-.003;
  wrist.sub(limb.arm.position).clampLength(0,reach).add(limb.arm.position);
  const {upper,lower}=solveHingeArm(limb,wrist,pole);
  limb.arm.quaternion.slerp(upper,weight);limb.elbow.quaternion.slerp(lower,weight);
  // Interpolate towards the solved wrist orientation, independent of
  // how far the shoulder has already blended on this frame.
  if(orientation)limb.hand.quaternion.slerp(upper.multiply(lower).invert().multiply(orientation),weight);
}

function clench(limb,curl,weight){
  for(const finger of limb.fingers){
    finger.rotation.x=MathUtils.lerp(finger.rotation.x,.96*curl,weight);
    for(const link of finger.userData.links)link.rotation.x=MathUtils.lerp(link.rotation.x,1.2*curl,weight);
  }
  limb.thumb.rotation.x=MathUtils.lerp(limb.thumb.rotation.x,.63*curl,weight);
}

// The same injured forearm as in the transformation. In ordinary life
// Curtis catches his breath, cradles the dressing and lets go slowly.
export function clutchInjury(root,t,amount,{onset=false}={}){
  const {body,arms,head}=root.userData;
  const right=arms.find(a=>a.side<0),left=arms.find(a=>a.side>0);
  const spasm=amount*(onset ? .07*Math.sin(7*t)+.024*Math.sin(31*t):.022*Math.sin(5*t));
  const lean=onset ? .15:.11,curl=onset ? .28:.18;
  const pitch=onset ? .25+.33*amount:MathUtils.lerp(head.rotation.x,.53,amount);
  applyLoungeSpine(root,lean*amount,curl*amount+spasm,pitch);
  updateMiloSpine(root);
  if(onset){
    const offer=smooth(t,0,.86)*(1-amount);
    right.arm.rotation.x-=.58*offer;right.elbow.rotation.x-=.35*offer;
  }
  const target=onset?vec(.035,1.18+spasm*.34,.435):vec(.04,1.232+spasm*.4,.305);
  aim(right,target,onset?vec(-1,-.7,0):vec(-1,-.9,.38),amount,onset?null:tuckedFist);
  const press=onset?amount:smooth(t,.20,.95)*(1-smooth(t,2.04,2.87));
  if(press>0){
    // Follow the live elbow and wrist as the torso bends.
    const band=right.elbow.getWorldPosition(vec()).lerp(right.hand.getWorldPosition(vec()),onset ? .67:.54);
    const wrist=body.worldToLocal(band).add(onset?vec(.067,.06,.04):vec(.078,.068,.021));
    // Lift over the clenched fist before settling on the gauze.
    if(!onset)wrist.addScaledVector(vec(.14,.14,.14),Math.sin(Math.PI*press));
    aim(left,wrist,onset?vec(1,-.7,.1):vec(.8,0,.62),press,onset?null:palmDown);
  }
  clench(left,onset ? .62:.50,press);clench(right,onset ? .84:.69,amount);
  head.rotation.y=MathUtils.lerp(head.rotation.y,-.20,amount);
  root.userData.updateWristTwists?.();
  updateMiloNeck(root,{attached:true});
}

export const PAIN_DURATION=3.45;
export function idleArmPain(root,t){
  if(!(t>0&&t<PAIN_DURATION))return;
  const weight=smooth(t,0,.68)*(1-smooth(t,2.52,PAIN_DURATION));
  clutchInjury(root,t,weight);
}
