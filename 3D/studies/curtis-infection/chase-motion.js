import {knuckleWalk,knuckleRun,scaleGait,RUN_SPEED} from './gait.js';

export const CHASE_DURATION=10;
export const CHASE_BEATS={notice:1.8,turn:2.45,brace:3.1,launch:3.65,run:4.5};
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;

// Integral of a smooth acceleration; distance and foot cadence share this clock.
export function acceleratedTravel(time,start,speed,duration=.85){
  const age=Math.max(0,time-start),u=Math.min(1,age/duration);
  return {distance:speed*(duration*(u**3-.5*u**4)+Math.max(0,age-duration)),
    speed:speed*u*u*(3-2*u)};
}

export function sampleChase(time){
  const t=Math.max(0,Math.min(CHASE_DURATION,time)),b=CHASE_BEATS;
  const walkSpeed=.22/(.74*1.85),walkEnd=b.notice-.30;
  // Ease the last step down before the head snaps toward Milo.
  const slow=smooth(walkEnd,b.notice,t),walkDistance=walkSpeed*(Math.min(t,walkEnd)+
    .30*((u)=>u-u**3+.5*u**4)(clamp((t-walkEnd)/.30)));
  const stopZ=-1.1+walkSpeed*(walkEnd+.15),miloStart=[1.2,1.3];
  const yaw=Math.atan2(miloStart[0]+1.1,miloStart[1]-stopZ),direction=[Math.sin(yaw),Math.cos(yaw)];
  const bodyTurn=smooth(b.turn,b.brace,t),headTurn=smooth(b.notice,b.turn,t);
  const brace=smooth(b.brace,b.brace+.25,t)*(1-smooth(b.launch,b.run,t));
  const travel=acceleratedTravel(t,b.launch,RUN_SPEED),runWeight=smooth(b.launch,b.run,t);
  let gait=t<b.notice?scaleGait(knuckleWalk(walkDistance/walkSpeed),1-slow):scaleGait(knuckleRun(travel.distance/RUN_SPEED),runWeight);
  gait={...gait,bob:gait.bob-.055*brace,forward:(gait.forward??0)+.07*brace,hip:(gait.hip??0)+.025*brace,
    headYaw:yaw*(headTurn-bodyTurn),headPitch:-.48*headTurn+.28*runWeight};
  if(t>=b.turn&&t<b.launch){
    const lift=(a,z,height)=>t>a&&t<z?height*Math.sin((t-a)/(z-a)*Math.PI)**2:0;
    // Replant one support at a time while the shoulders and hips turn.
    gait.hands[1].lift=lift(2.45,2.80,.085);gait.feet[0].lift=lift(2.60,2.95,.065);
    gait.hands[0].lift=lift(2.80,3.10,.065);gait.feet[1].lift=lift(2.95,3.20,.055);
    for(const limb of [...gait.hands,...gait.feet])limb.planted=limb.lift===0;
  }
  const escape=acceleratedTravel(t,3.05,1.18,.65);
  const miloYaw=mix(yaw+Math.PI,yaw,smooth(2.65,3.25,t));
  const curtisPosition=[-1.1+direction[0]*travel.distance,0,
    (t<b.notice?-1.1+walkDistance:stopZ)+direction[1]*travel.distance];
  const miloPosition=[miloStart[0]+direction[0]*escape.distance,0,miloStart[1]+direction[1]*escape.distance];
  const stage=t<b.notice?'歩行':t<b.turn?'マイロを発見':t<b.brace?'マイロへ向き直る':t<b.launch?'腰を沈めてためる':t<b.run?'床を蹴って加速':'走って追いかける';
  return {time:t,stage,done:t===CHASE_DURATION,gait,curtisPosition,curtisYaw:yaw*bodyTurn,
    miloPosition,miloYaw,miloDistance:escape.distance,miloSpeed:escape.speed,
    runSpeed:travel.speed,gap:Math.hypot(miloPosition[0]-curtisPosition[0],miloPosition[2]-curtisPosition[2])};
}
