import {DROID_GAIT,DROID_WALK_CYCLE_DISTANCE as CYCLE} from './pace.js';

const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const rotate=([x,y,z],yaw)=>[x*Math.cos(yaw)+z*Math.sin(yaw),y,z*Math.cos(yaw)-x*Math.sin(yaw)];
const neutral=side=>[side*.137,.099,.045];
const SET_DOWN=.5; // rad: how far a foot still in the air is turned as it is set down first
const QUARTER=Math.PI/2,STRIDE=CYCLE*DROID_GAIT.stance,LIFT=.075;

// It turns as people do (studies/milo/turn-research.md), not on a dozen little steps: the foot on the inside of the turn opens
// first, by up to a quarter turn; the body comes round over it; the other foot follows.
//
// Where it stands: two steps for each quarter turn.
export function planDroidTurn(from,to){
  const size=Math.abs(to-from),steps=2*Math.max(1,Math.ceil(size/QUARTER-1e-6));
  return {from,to,steps,duration:steps*(.34+.46*size/(steps/2)/QUARTER)};
}

export function sampleDroidTurn(turn,age,entryFeet=[neutral(-1),neutral(1)]){
  if(turn.walk)return sampleOpening(turn,age,entryFeet);
  const {from,to,steps,duration}=turn,way=Math.sign(to-from)||1,increment=(to-from)/(steps/2);
  // The walk before may end with a foot in the air. That one is finished first: where it is the foot on the outside of the turn it is
  // set down beside, a little turned (all the way round it would come down across the other), and the turn begins after it.
  const air=entryFeet[0][1]>.100?-1:entryFeet[1][1]>.100?1:0,early=air===-way&&Math.abs(increment)>SET_DOWN?1:0,count=steps+early;
  const progress=clamp(age/duration)*count,step=Math.min(count-1,Math.floor(progress));
  const phase=progress-step,swing=clamp((phase-.12)/.76),reach=smooth(swing);
  // (the body sets off after the first foot and has come round as the last one stands)
  const yaw=mix(from,to,smooth((progress-.2-.6*early)/(count-.35-.6*early)));
  const lead=early?way:air||way,turning=step-early,moving=turning<0?-way:turning%2===0?lead:-lead,lift=Math.sin(Math.PI*swing);
  const feet=[],footYaws=[];
  for(const side of [-1,1]){
    const index=side<0?0:1,first=early&&side===-way?SET_DOWN*way:0,done=turning<0?0:Math.floor(turning/2)+(turning%2===1&&side===lead?1:0);
    const moved=done>0||first&&turning>=0,oldYaw=done?from+increment*done:from+(turning>=0?first:0),newYaw=turning<0?from+first:from+increment*(done+1);
    const start=rotate(moved?neutral(side):entryFeet[index],moved?oldYaw:from);
    const active=side===moving,heading=active?mix(oldYaw,newYaw,reach):oldYaw;
    // (round the foot it stands on, not across it: from wherever the walk has left it, first in beside that one)
    const point=active?rotate(neutral(side),heading).map((v,i)=>v+(start[i]-rotate(neutral(side),oldYaw)[i])*(1-smooth(swing/.33))):start;
    if(active)point[1]+=.055*lift;
    feet.push(rotate(point,-yaw));footYaws.push(heading-yaw);
  }
  const weight=smooth(phase/.12)*smooth((1-phase)/.12),support=moving<0?1:0;
  return {yaw,feet,footYaws,step,swing,lift,bodyX:feet[support][0]*.18*weight};
}

// ---- On its way: the first foot opens and steps out the way it is to go; then it walks, the body coming round, and the other
// foot, left behind, swings straight into its first stride (DroidRoutine: a `turn` step of one foot, and the walk after it).
const LEAD=.10;   // where in the walk's cycle the first foot is as it stands there; the other is half a cycle on, about to leave
// Turning more than a quarter its first foot still stands across the way: that one stands farther out (`out`, m, for a half turn), and
// the other goes round its toes (`past`, m), `heel` m or more beyond its own heel; a foot that comes round is round by `early` of its swing, before it passes the other.
const ROUND={out:.13,past:.16,heel:.30,early:.6};
const beyond=turn=>clamp(1.6*(Math.abs(turn.to-turn.from)/QUARTER-1));
const BODY=.42;   // s of the walk in which the body has come round a quarter turn (a half turn takes .3 s longer)
export function planDroidOpening(from,to){
  const size=Math.abs(to-from);
  return {from,to,walk:true,steps:1,lead:Math.sign(to-from)||1,open:from+Math.sign(to-from)*Math.min(size,QUARTER),duration:.34+.46*Math.min(1,size/QUARTER)};
}
// distance counter of the walk with which it goes on from there
export const droidWalkOn=(turn,distance)=>{const at=LEAD+(turn.lead<0?.5:0),laps=distance/CYCLE;return (Math.floor(laps)+at+(laps-Math.floor(laps)>at?1:0))*CYCLE;};
const bodyYaw=(turn,time)=>{const end=turn.duration+BODY+.3*Math.max(0,Math.abs(turn.to-turn.from)/QUARTER-1);return mix(turn.from,turn.to,smooth((time-.06)/(end-.06)));};
// where the first foot stands, as seen the way it goes (clear of the heel of the other, wherever the walk before has left that)
function opened(turn,entryFeet){
  const wide=beyond(turn),ahead=STRIDE*(.5-LEAD/DROID_GAIT.stance)*(1-.3*wide),[x,y,z]=neutral(turn.lead),[a,,b]=rotate([x,0,0],turn.open-turn.to);
  const other=rotate(entryFeet[turn.lead<0?1:0],turn.from-turn.to)[2];
  return [a+turn.lead*ROUND.out*wide,y,Math.max(z+ahead+b,other+ROUND.heel*wide)];
}
function sampleOpening(turn,age,entryFeet){
  const {from,to,lead,open,duration}=turn,phase=clamp(age/duration),swing=clamp((phase-.1)/.85),reach=smooth(swing),yaw=bodyYaw(turn,age),feet=[],footYaws=[];
  for(const side of [-1,1]){
    const index=side<0?0:1,start=rotate(entryFeet[index],from);
    // (still in the air from the walk before, it comes down first)
    if(side!==lead){start[1]=mix(start[1],.099,smooth(phase/.3));feet.push(rotate(start,-yaw));footYaws.push(from-yaw);continue;}
    // (turning far it goes back past the other foot first, and to its own side only then)
    const goal=opened(turn,entryFeet),at=rotate(entryFeet[index],from-to),far=beyond(turn),heading=mix(from,open,reach);
    const point=rotate([mix(at[0],goal[0],smooth((swing-.45*far)/(1-.45*far))),mix(at[1],goal[1],reach),mix(at[2],goal[2],smooth(swing/(1-.35*far)))],to);
    point[1]+=.055*Math.sin(Math.PI*swing);feet.push(rotate(point,-yaw));footYaws.push(heading-yaw);
  }
  const weight=smooth(phase/.12),support=lead<0?1:0;
  return {yaw,feet,footYaws,step:0,swing,lift:Math.sin(Math.PI*swing),bodyX:feet[support][0]*.18*weight*smooth((1-phase)/.12)};
}
// The walk after it: `walked` m on, `age` s, after `waited` s in which it stood there, held up (its other foot is then set down
// beside it). feet and footYaws are null once both have made their first stride.
export function sampleDroidTurnIn(turn,{walked=0,age=0,waited=0}={},entryFeet=[neutral(-1),neutral(1)]){
  const {from,to,lead,open,duration}=turn,yaw=bodyYaw(turn,duration+waited+age),laps=walked/CYCLE;
  if(laps>1-LEAD)return {yaw,feet:null,footYaws:null};
  const feet=[],footYaws=[],drawn=clamp((waited-.1)/.45),follow=clamp((waited-.75)/.45);
  for(const side of [-1,1]){
    const first=side===lead,index=side<0?0:1,phase=(first?LEAD:LEAD+.5)+laps,swing=clamp((phase-DROID_GAIT.stance)/(1-DROID_GAIT.stance)),reach=smooth(swing);
    // (seen the way it goes: where the foot stood as the walk began)
    const at=first?opened(turn,entryFeet).map((v,i)=>mix(v,[neutral(side)[0],.099,opened(turn,entryFeet)[2]][i],smooth(follow))):rotate(entryFeet[index],from-to).map((v,i)=>mix(v,neutral(side)[i],smooth(drawn)));
    const stood=first?mix(open,to,smooth(follow)):mix(from,to,smooth(drawn)),lifted=.055*Math.sin(Math.PI*(first?follow:drawn));
    const begun=phase>=1?null:[at[0],.099,at[2]-walked],land=[side*.137,.099,.045+STRIDE/2];
    // (the other foot goes to its own side first, round the toes of the first, and only then ahead: turning far, or left behind on that side)
    const far=first?0:Math.max(beyond(turn),clamp(at[0]*lead/.12)),reached=[smooth(swing/(1-.4*far)),reach,smooth((swing-.3*far)/(1-.3*far))];
    const point=begun?begun.map((v,i)=>mix(v,land[i],reached[i])):[side*.137,.099,.045+STRIDE*(.5-(phase-1)/DROID_GAIT.stance)];
    if(begun){point[1]+=LIFT*Math.sin(Math.PI*swing)+(age>0?0:lifted);if(!first)point[0]+=side*ROUND.past*beyond(turn)*Math.sin(Math.PI*reach);}
    feet.push(rotate(point,to-yaw));footYaws.push(mix(stood,to,begun?smooth(swing/ROUND.early):1)-yaw);
  }
  return {yaw,feet,footYaws};
}
