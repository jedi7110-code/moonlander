import {MathUtils,Matrix4,Quaternion,Vector3} from 'three';
import {setHeldHandFit} from './cup-hand-fit.js';
import {RESTING_HAND,mixHand,poseHeldHand} from './held-hand.js';

// How he holds the cigarette, each fitted to the skin so that paper and fingers just touch. at: the place on the paper
// CIGARETTE.heldAt from its filter end, in the hand's own frame; tilt: how far the lit end leans from the back of the
// hand toward the fingertips.
export const CIGARETTE_HOLDS=Object.freeze({
  // between index and middle finger, both nearly straight: carried level in front of him
  carried:{at:[.0079,-.1582,-.0204],tilt:.6,fingers:[[.62,.95,.45],[.55,.85,.4],[.14,.0103,.4,.18],[.1413,-.0472,.34,.16]].map(open),thumb:[[.12,.12,0],[.18],[.25]]},
  // and at the lips, where it has tipped back between the same fingers so that the wrist can stay straight
  lips:{at:[.0096,-.1574,-.0215],tilt:-.12,fingers:[[.62,.95,.45],[.55,.85,.4],[.14,.0375,.4,.18],[.1798,-.0107,.34,.16]].map(open),thumb:[[.12,.12,0],[.18],[.25]]},
  // the same two fingers bent over the bowl, the thumb under the filter to flick it
  flick:{at:[.0066,-.1370,-.0436],tilt:1.85,fingers:[[.85,1,.48],[.75,.9,.42],[.5,.0457,.68,.22],[.5221,.0007,.62,.2]].map(open),thumb:[[.2883,-.3715,-.0019],[.1501],[.4546]]},
  // turned down and pinched by thumb, index and middle finger, to put it out
  pinch:{at:[.004,-.1118,-.0687],tilt:2.67,fingers:[[.95,0,1,.5],[.85,0,.9,.45],[.8865,.1014,.7754,.013],[.7375,-.0485,.7687,.0623]],thumb:[[.4239,.429,-.0003],[.3828],[-.0191]]},
});
function open(f){return f.length===3?[f[0],0,f[1],f[2]]:f;}
const mixHold=(a,b,t)=>({...mixHand(a,b,t),at:a.at.map((n,i)=>MathUtils.lerp(n,b.at[i],t)),tilt:MathUtils.lerp(a.tilt,b.tilt,t)});

// lips: how far the hand has gone to the mouth, over: how far the hand has gone to the ashtray, pinch: from flicking to putting it out, flick: the thumb's stroke, -1 to 1.
const holdAt=({lips=0,over=0,pinch=0})=>{
  const {carried,lips:puff,flick:bent,pinch:pinched}=CIGARETTE_HOLDS,hold=mixHold(mixHold(carried,puff,lips),mixHold(bent,pinched,pinch),over);
  return{hold,at:new Vector3(...hold.at),turn:new Quaternion().setFromAxisAngle(new Vector3(1,0,0),hold.tilt)};
};
// Where the cigarette lies in the hand for that, without moving a finger.
export const cigaretteIn=options=>{const {at,turn}=holdAt(options);return{at,turn};};
export function holdCigarette(rig,{pinch=0,over=0,flick=0,reach=1,...rest}){
  const {hold,at,turn}=holdAt({pinch,over,...rest}),stroke=flick*over*(1-pinch);
  hold.thumb[1][0]-=.10*stroke;hold.thumb[2][0]+=.26*stroke;
  poseHeldHand(rig,mixHand(RESTING_HAND,hold,reach));
  return{at,turn};
}

// The lighter stands in his left fist, its hinge to the fingertips, the wheel under the thumb. As for a right hand:
// x toward the thumb.
const LIGHTER_HOLD={centre:[.0032,-.1105,-.0313],up:[.9883,.0897,.1232],wheel:[-.0677,.9828,-.1721],
  fingers:[[1.0134,0,1.4730,.7542],[.6585,0,1.0121,.5154],[.4877,0,1.0015,.8357],[.2668,0,1.2764,.6858]],thumb:[[-.3115,.0647,.3062],[.9000],[.1924]]};
const CASE=new Vector3(0,-.075,-.040); // the middle of the case, where the lighter was drawn (smoking-props.js)
const left=([x,y,z])=>new Vector3(-x,y,z),up=left(LIGHTER_HOLD.up).normalize(),wheel=left(LIGHTER_HOLD.wheel);wheel.addScaledVector(up,-wheel.dot(up)).normalize();
export const LIGHTER_TURN=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(wheel.clone().negate(),up.clone().negate(),wheel.clone().cross(up)));
export const LIGHTER_PLACE=left(LIGHTER_HOLD.centre).sub(CASE.applyQuaternion(LIGHTER_TURN));
export function holdLighter(rig,weight,strike=0){
  const hold=mixHand(RESTING_HAND,LIGHTER_HOLD,weight);
  hold.thumb[1][0]-=.30*(1-strike)*weight; // (raised until it comes down on the wheel)
  poseHeldHand(rig,hold);
}

export const setSmokingHandFit=root=>setHeldHandFit(root,0);
