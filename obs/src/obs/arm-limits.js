import {SHOULDER} from './figure-size.js';
import {Quaternion,Vector3} from 'three';

// What a person's arm can do, in degrees, and how each angle is read off the rig.
// Forearm turn is counted from the thumb-up palm (palms in, arm hanging): the
// two forearm bones cross over each other by about 85 degrees either way and no
// further. The wrist folds, but hardly tips sideways.
export const ARM_LIMITS=Object.freeze({
  hyperextension:4,flexion:150,askew:5,  // elbow
  turn:85,                            // forearm, palm down or up
  palmar:75,dorsal:70,sideways:30,    // wrist: toward the palm, toward the back of the hand, toward thumb or little finger
});
// Where the elbow starts to give way. A reach that is being planned looks for an
// easy arm; a pose that is already there is only kept off the limits, and starts
// to move shortly before one, so that it moves gradually.
const EASY={turn:62,palmar:48,dorsal:48,sideways:16,back:38,across:28,roll:62,raise:18,swing:.05};
export const ALLOWED={turn:80,palmar:70,dorsal:65,sideways:26,back:38,across:28,roll:62,raise:18,swing:.004};
const RIBS={wide:.19,deep:.17};
const DEG=180/Math.PI,clamp=x=>Math.max(-1,Math.min(1,x));
const wrap=x=>((x+180)%360+360)%360-180;
const over=(x,limit)=>Math.max(0,x-limit);

function wrist(side,x,y,z,w,out){
  out.turn=wrap(side*2*Math.atan2(y,w)*DEG-90);
  // the direction the elbow lies in, seen from the hand
  const gx=-2*(x*y+w*z),gy=-(1-2*(x*x+z*z)),gz=-2*(y*z-w*x);
  out.palmar=Math.atan2(gz,-gy)*DEG;out.sideways=Math.asin(clamp(gx))*DEG*side;return out;
}
export function measureArm({elbow,hand,side}){
  const e=elbow.quaternion,q=hand.quaternion;
  // A recorded walk turns the forearm a little at the elbow (askew: the elbow
  // bending in a direction in which it has no joint).
  const n=Math.hypot(e.y,e.w)||1,x=(e.x*e.w-e.z*e.y)/n,z=(e.z*e.w+e.x*e.y)/n;
  const m=wrist(side,q.x,q.y,q.z,q.w,{flexion:wrap(-2*Math.atan2(x,n)*DEG),askew:2*Math.asin(clamp(z))*DEG});
  m.turn=wrap(m.turn+elbowTurn(e,side));return m;
}
const elbowTurn=(e,side)=>side*2*Math.atan2(e.y,e.w)*DEG;
// Degrees past the limits, by joint: all zero for an arm a person could hold.
export function armExcess(rig){
  const m=measureArm(rig),L=ARM_LIMITS;
  return{elbow:Math.max(over(-m.flexion,L.hyperextension),over(m.flexion,L.flexion)),askew:over(Math.abs(m.askew),L.askew),turn:over(Math.abs(m.turn),L.turn),
    bend:Math.max(over(m.palmar,L.palmar),over(-m.palmar,L.dorsal)),sideways:over(Math.abs(m.sideways),L.sideways)};
}

const axis=new Vector3(),inner=new Vector3(),down=new Vector3(),wristPoint=new Vector3(),lowerArm=new Quaternion(),spin=new Quaternion(),
  upper=new Quaternion(),held=new Quaternion(),chestInverse=new Quaternion(),swing=new Quaternion(),raised=new Quaternion(-Math.SQRT1_2,0,0,Math.SQRT1_2),
  forward=new Vector3(0,0,1),limb=new Vector3(),towardElbow=new Vector3(),rest=new Vector3(0,-1,0),up=new Vector3(0,1,0),state={},was={},now={};

// Swing the elbow around the line from shoulder to wrist until forearm and wrist
// have room. The hand keeps its place and its direction, so whatever it holds
// stays exactly where it is.
function swingElbow(rig,chest,ease,planning){
  const {arm,elbow,hand,side}=rig;
  wristPoint.copy(hand.position).applyQuaternion(elbow.quaternion).add(elbow.position);
  axis.copy(wristPoint).applyQuaternion(arm.quaternion).normalize();
  if(!(axis.lengthSq()>.5))return 0;
  // the same line as the forearm sees it
  inner.copy(wristPoint).normalize().applyQuaternion(lowerArm.copy(elbow.quaternion).invert());
  if(chest)chestInverse.copy(chest.quaternion).invert();else chestInverse.identity();
  const strain=angle=>{
    held.setFromAxisAngle(inner,-angle/DEG).multiply(hand.quaternion);wrist(side,held.x,held.y,held.z,held.w,state);
    return over(Math.abs(state.turn),ease.turn)**2+over(state.palmar,ease.palmar)**2+over(-state.palmar,ease.dorsal)**2+1.6*over(Math.abs(state.sideways),ease.sideways)**2;
  };
  const posture=(angle,out)=>{
    upper.copy(arm.quaternion).premultiply(spin.setFromAxisAngle(axis,angle/DEG)).premultiply(chestInverse);
    down.copy(elbow.position).normalize().applyQuaternion(upper);
    // Roll of the upper arm, counted from an arm held forward: unlike a count
    // from the hanging arm it has no blind spot overhead.
    swing.setFromUnitVectors(forward,limb.set(0,-1,0).applyQuaternion(upper)).multiply(raised).invert().multiply(upper);
    out.roll=Math.abs(wrap(2*Math.atan2(swing.y,swing.w)*DEG));
    out.back=down.y<.2?Math.atan2(-down.z,Math.max(.05,-down.y))*DEG:0;
    out.across=Math.asin(clamp(-down.x*side))*DEG;out.raise=Math.asin(clamp(down.y))*DEG;
    // An elbow in front of the chest is fine, one inside the ribs is not.
    const length=elbow.position.length();
    out.ribs=100*Math.max(0,1-Math.hypot((SHOULDER.x+down.x*side*length)/RIBS.wide,down.z*length/RIBS.deep));return out;
  };
  if(!planning&&strain(0)<1e-9)return 0;
  // A shoulder that is already past its ease was put there on purpose: it may
  // stay, but is not driven further.
  posture(0,was);
  const back=planning?ease.back:Math.max(ease.back,was.back),across=planning?ease.across:Math.max(ease.across,was.across),
    roll=planning?ease.roll:Math.max(ease.roll,was.roll),raise=Math.max(ease.raise,was.raise),ribs=planning?0:was.ribs;
  const cost=angle=>{
    const total=strain(angle)+ease.swing*angle*angle;posture(angle,now);
    return total+over(now.back,back)**2+over(now.across,across)**2+.5*over(now.roll,roll)**2+over(now.raise,raise)**2+4*over(now.ribs,ribs)**2;
  };
  let best=0,least=cost(0);
  // Downhill from where the elbow is, not to the best place anywhere: that one can
  // lie on the other side of the arm and change sides from one frame to the next.
  for(const way of [-4,4])for(let a=way,last=least;Math.abs(a)<=160;a+=way){const c=cost(a);if(c>=last)break;last=c;if(c<least){least=c;best=a;}}
  for(let step=2.5;step>.02;step/=2)for(const a of [best-step,best+step]){const c=cost(a);if(c<least){least=c;best=a;}}
  arm.quaternion.premultiply(spin.setFromAxisAngle(axis,best/DEG));
  hand.quaternion.premultiply(spin.setFromAxisAngle(inner,-best/DEG));
  return best;
}
// Swing the elbow by an angle round the line from shoulder to wrist; the hand keeps its place and its direction.
export function swivelArm({arm,elbow,hand},angle){
  axis.copy(hand.position).applyQuaternion(elbow.quaternion).add(elbow.position).normalize();
  inner.copy(axis).applyQuaternion(lowerArm.copy(elbow.quaternion).invert());axis.applyQuaternion(arm.quaternion);
  arm.quaternion.premultiply(spin.setFromAxisAngle(axis,angle));hand.quaternion.premultiply(spin.setFromAxisAngle(inner,-angle));
}
export const planElbow=(rig,chest=null)=>swingElbow(rig,chest,EASY,true);
export const easeArm=(rig,chest=null)=>swingElbow(rig,chest,ALLOWED,false);

// The elbow only hinges: what bends it backwards, too far or sideways is taken off.
// (The hand goes with it: a reach that needs such an elbow is a wrong reach.)
export function limitElbow({elbow,hand,side},L=ARM_LIMITS){
  const m=measureArm({elbow,hand,side}),flexion=Math.max(-L.hyperextension,Math.min(L.flexion,m.flexion)),askew=Math.max(-L.askew,Math.min(L.askew,m.askew));
  const forced=Math.abs(flexion-m.flexion)+Math.abs(askew-m.askew);if(forced<1e-6)return 0;
  const {y,w}=elbow.quaternion,n=Math.hypot(y,w),f=flexion/DEG/2,a=askew/DEG/2;
  spin.set(0,n?y/n:0,0,n?w/n:1);
  elbow.quaternion.set(-Math.cos(a)*Math.sin(f),0,Math.sin(a),Math.cos(a)*Math.cos(f)).premultiply(spin);return forced;
}
// Bring a hand that is still out of reach of its wrist back inside the limits.
// Only a free hand may be turned like this; a grip that needs it is a wrong grip.
// Returns by how many degrees it had to.
export function limitHand(rig,L=ARM_LIMITS){
  const {elbow,hand,side}=rig,q=hand.quaternion,turned=elbow?elbowTurn(elbow.quaternion,side):0;
  const m=wrist(side,q.x,q.y,q.z,q.w,state);m.turn=wrap(m.turn+turned);
  const turn=Math.max(-L.turn,Math.min(L.turn,m.turn)),palmar=Math.max(-L.dorsal,Math.min(L.palmar,m.palmar)),sideways=Math.max(-L.sideways,Math.min(L.sideways,m.sideways));
  const forced=Math.abs(turn-m.turn)+Math.abs(palmar-m.palmar)+Math.abs(sideways-m.sideways);if(forced<1e-6)return 0;
  setHand(q,side,turn-turned,palmar,sideways);return forced;
}
// (turn: how far the forearm is turned palm up from thumb up, palmar: the wrist folded toward the palm, in degrees)
export function setHand(q,side,turn,palmar,sideways){
  const p=palmar/DEG,s=sideways*side/DEG;
  towardElbow.set(Math.sin(s),-Math.cos(s)*Math.cos(p),Math.cos(s)*Math.sin(p));
  return q.setFromAxisAngle(up,side*(turn+90)/DEG).multiply(spin.setFromUnitVectors(towardElbow,rest));
}
// Turn a hand from one way it hangs on its forearm to another, forearm and wrist
// each by its own angle. The straight way from one to the other (a slerp) swings
// the wrist far out to the side when the forearm turns over at the same time.
export function turnHand(q,side,from,to,weight){
  const a=wrist(side,from.x,from.y,from.z,from.w,state),{turn,palmar,sideways}=a,b=wrist(side,to.x,to.y,to.z,to.w,state),at=(x,y)=>x+(y-x)*weight;
  return setHand(q,side,at(turn,b.turn),at(palmar,b.palmar),at(sideways,b.sideways));
}

// The last word on both arms, once a frame's pose is complete: every motion ends
// here, whatever it asked for. A pose that is shown again is left as it is.
export const markSettled=rig=>{rig.settled=[rig.arm,rig.elbow,rig.hand].map(joint=>joint.quaternion.clone());};
export function settleArms({arms,chest}){
  for(const rig of arms){
    if(rig.settled&&[rig.arm,rig.elbow,rig.hand].every((joint,i)=>joint.quaternion.equals(rig.settled[i])))continue;
    const bent=limitElbow(rig);easeArm(rig,chest);rig.forced=bent+limitHand(rig);markSettled(rig);
  }
}
