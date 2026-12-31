import {Vector3,Quaternion,Matrix4,Euler,MathUtils} from 'three';
import {applyLoungeSpine,updateMiloSpine} from './milo-spine.js';
import {updateMiloNeck} from './milo-neck.js';
import {armPose,contactArm,moveArm,solveHingeArm} from './arm-ik.js';
import {setHand} from './arm-limits.js';
import {updateForearm} from './milo-forearm.js';
import {setHeldHandFit} from './cup-hand-fit.js';
import {RESTING_HAND,mixHand,poseHeldHand} from './held-hand.js';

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

// ---- what his hands do in the film, on the joints of the hand one sees (held-hand.js); fingers from the little one to the index
// The left hand round the right forearm, its thumb to the elbow, the end of the dressing free beside it: where it lies on the
// arm (in the elbow's own frame), and the fingers closed until each of them lies on the skin. Once round the arm as it is,
// once round the arm swollen by SWOLLEN (a hand does not grow with it).
const SWOLLEN=.11;
export const WOUND_HOLD=[
  {at:[.0359,-.1321,.1156],turn:[.3747,-.1235,-.6512,.6483],fingers:[[.688,-.068,.381,.250],[.819,-.025,.430,.293],[.806,.029,.449,.318],[.575,.060,.419,.269]],thumb:[[.028,-.450,.611],[.181],[.781]]},
  {at:[.0392,-.1326,.1035],turn:[.3357,-.0820,-.6654,.6616],fingers:[[.656,-.068,.344,.225],[.806,-.028,.380,.249],[.800,.027,.418,.293],[.613,.051,.375,.231]],thumb:[[.155,-.558,.381],[.169],[.900]]}];
// (reaching for it, and flung off it when the arm tears)
const REACHING={fingers:[[.20,-.16,.45,.25],[.14,-.05,.40,.22],[.10,.05,.38,.20],[.10,.16,.38,.20]],thumb:[[-.10,-.42,0],[.10],[.18]]};
// The right one: a cramp draws the end joints in while the knuckles stay back, and he can neither open nor close it;
// it shuts into a fist when the pain takes him, and is thrown open, every finger stiff, when he screams.
const CRAMP={fingers:[[.34,-.12,1.30,.78],[.22,-.05,1.38,.84],[.18,.04,1.36,.82],[.24,.14,1.22,.74]],thumb:[[-.06,-.34,.05],[.34],[.62]]}; // (the thumb stands off: closed on the finger it would be a ring)
const FIST={fingers:[[1.42,-.03,1.62,.80],[1.40,0,1.66,.84],[1.36,.01,1.66,.84],[1.32,.03,1.62,.82]],thumb:[[.40,.30,.25],[.66],[.86]]};
const SPLAY={fingers:[[-.10,-.24,.46,.24],[-.16,-.09,.40,.20],[-.16,.06,.38,.20],[-.12,.21,.44,.22]],thumb:[[-.16,-.40,0],[.06],[.14]]};
// (on his thigh, and shut on the deck)
export const HANDS={cramp:CRAMP,splay:SPLAY,brace:{fingers:[[.34,-.16,.36,.20],[.30,-.05,.36,.20],[.28,.05,.36,.20],[.26,.17,.34,.18]],thumb:[[-.10,-.50,0],[.16],[.22]]},
  fist:{fingers:[[1.02,-.02,1.34,.74],[1.00,0,1.38,.78],[.98,.01,1.38,.78],[.94,.03,1.32,.74]],thumb:[[.24,.30,.12],[.50],[.62]]}};
const shiver=(hand,clock,much)=>({fingers:hand.fingers.map((f,k)=>f.map((n,j)=>j===1?n:n+much*(.6*Math.sin(53*clock+1.9*k)+.4*Math.sin(37*clock+2.6*k+j)))),thumb:hand.thumb.map(f=>f.map((n,j)=>j?n:n+.6*much*Math.sin(47*clock)))});

// Where the wrist of the bad arm is held (from between the shoulders, and it goes half the way with them as he doubles over)
// and how the hand hangs on it (degrees, arm-limits.js): before his chest, clutched to him, and lifted before his face as he screams.
export const WOUNDED={held:{at:[.055,-.170,.330],hand:[38,22,4]},hugged:{at:[.050,-.175,.290],hand:[26,40,6]},lifted:{at:[.020,-.085,.390],hand:[48,-26,-6]},pole:[-1,-1.1,-.10],along:.5};
const between=(a,b,t)=>a.map((n,i)=>MathUtils.lerp(n,b[i],t));
const LOCAL=new Quaternion(),ARM=new Quaternion();
const local=new Matrix4(),place=new Matrix4(),inBody=new Matrix4(),size=vec(),facing=new Quaternion();
function clutch(root,right,left,{clock,amount,agony,shout,tear,swell,spasm,shake}){
  const {body,chest}=root.userData;setHeldHandFit(root,0);
  // (a fist or a claw, never long anything between: he clenches it, and it cramps open again)
  const pain=agony*(1-shout),lift=agony*shout,fist=pain*smooth(Math.sin(2.3*clock+.6),-.75,-.05),come=smooth(amount,0,.8),press=smooth(amount,.2,1);
  // ---- the bad arm, held out of the way of everything
  const {held,hugged,lifted,pole,along}=WOUNDED,follow=new Quaternion().slerp(chest.quaternion,along),wrist=between(between(held.at,hugged.at,pain),lifted.at,lift),bent=between(between(held.hand,hugged.hand,pain),lifted.hand,lift);
  const from=armPose(right),{upper,lower}=solveHingeArm(right,vec(...wrist).add(vec(.004*shake,.10*spasm+.003*shake,0)).applyQuaternion(follow).add(right.arm.position).setX(0).add(vec(wrist[0],0,0)),vec(...pole).applyQuaternion(follow));
  const hand=setHand(new Quaternion(),right.side,bent[0]+4*shake,bent[1]+5*shake,bent[2]);
  moveArm(right,from,{upper,lower,hand},come);
  poseHeldHand(right,mixHand(RESTING_HAND,shiver(mixHand(mixHand(mixHand(RESTING_HAND,CRAMP,.72+.28*agony),FIST,fist),SPLAY,Math.max(lift,tear)),clock,.035*agony+.012),come));
  // The forearm fills out under the dressing, and beats: the hand round it is pushed out with it.
  const grown=swell*(.075+.035*Math.max(0,Math.sin(clock*2*Math.PI*2.5))**4),[slim,thick]=WOUND_HOLD,full=grown/SWOLLEN;
  if(grown)right.elbow.scale.multiplyScalar(1+grown);
  // ---- the good one, round it
  if(press>0){
    // (goes with the arm whatever that does, to where the skin of it lies; torn off it, the hand flies back)
    if(right.forearm)updateForearm(right);root.updateMatrixWorld(true);
    local.compose(vec(...between(slim.at,thick.at,full)),new Quaternion(...slim.turn).slerp(new Quaternion(...thick.turn),full).normalize(),vec(1,1,1));
    place.multiplyMatrices(inBody.copy(body.matrixWorld).invert(),(right.skinElbow??right.elbow).matrixWorld).multiply(local);
    const at=vec();place.decompose(at,facing,size);if(right.skinElbow)facing.slerp(ARM.copy(right.arm.quaternion).multiply(right.elbow.quaternion).multiply(LOCAL.setFromRotationMatrix(local)),.3); // (turned not quite as far as the skin leans: his wrist has no more)
    at.add(vec(.15,.09,.07).multiplyScalar(tear));
    const before=armPose(left),hold=contactArm(left,at,facing,vec(1,-.85,-.15).applyQuaternion(follow),chest);
    moveArm(left,before,hold,press,vec(.03,.05,.09).multiplyScalar(Math.sin(Math.PI*press)));
    const closed=smooth(press,.80,1)*(1-tear);
    poseHeldHand(left,shiver(mixHand(mixHand(RESTING_HAND,REACHING,Math.max(smooth(press,0,.6),tear)),mixHand(slim,thick,full),closed),clock,.03*tear));
  }else poseHeldHand(left,RESTING_HAND);
}

// The same injured forearm as in the transformation. In ordinary life
// Curtis catches his breath, cradles the dressing and lets go slowly.
// clock, agony, shout, swell, tear (onset only): time that runs on while the film stands still, how far the pain has hold of him,
// how hard he is screaming (he doubles over it, shakes, and throws his head up to scream), the arm filling out, and bursting.
export function clutchInjury(root,t,amount,{onset=false,clock=t,agony=0,shout=0,swell=0,tear=0}={}){
  const {body,arms,head}=root.userData;
  const right=arms.find(a=>a.side<0),left=arms.find(a=>a.side>0);
  const shake=agony*(.55*Math.sin(41*clock)+.45*Math.sin(29*clock+1.3)),heave=agony*Math.sin(2.7*clock);
  const spasm=amount*(onset ? .07*Math.sin(7*clock)+.024*Math.sin(31*clock)+.024*shake+.10*heave:.022*Math.sin(5*t));
  const lean=onset ? .15+.24*agony-.27*agony*shout:.11,curl=onset ? .28+.27*agony-.34*agony*shout:.18;
  const pitch=onset ? .25+.33*amount-.88*agony*shout+.022*shake:MathUtils.lerp(head.rotation.x,.53,amount);
  applyLoungeSpine(root,lean*amount,curl*amount+spasm,pitch);
  updateMiloSpine(root);
  if(onset)clutch(root,right,left,{clock,amount,agony,shout,tear,swell,spasm,shake});
  else{
    aim(right,vec(.04,1.232+spasm*.4,.305),vec(-1,-.9,.38),amount,tuckedFist);
    const press=smooth(t,.20,.95)*(1-smooth(t,2.04,2.87));
    if(press>0){
      // Follow the live forearm, as the skin of it lies, as the torso bends.
      if(right.forearm)updateForearm(right);const band=(right.skinElbow??right.elbow).localToWorld(right.hand.position.clone().multiplyScalar(.54)),wrist=body.worldToLocal(band).add(vec(.078,.068,.021));
      // Lift over the clenched fist before settling on the gauze.
      wrist.addScaledVector(vec(.14,.14,.14),Math.sin(Math.PI*press));
      aim(left,wrist,vec(.8,0,.62),press,palmDown);
    }
    clench(left,.50,press);clench(right,.69,amount);
  }
  head.rotation.y=MathUtils.lerp(head.rotation.y,-.20,amount)+agony*(.20*Math.sin(3.9*clock)+.17*shout*Math.sin(9.7*clock))+.018*shake;
  if(agony)head.rotation.z+=agony*(.13*Math.sin(3.1*clock+.8)+.015*shake);
  root.userData.updateWristTwists?.();
  updateMiloNeck(root,{attached:true});
}

export const PAIN_DURATION=3.45;
export function idleArmPain(root,t){
  if(!(t>0&&t<PAIN_DURATION))return;
  const weight=smooth(t,0,.68)*(1-smooth(t,2.52,PAIN_DURATION));
  clutchInjury(root,t,weight);
}
