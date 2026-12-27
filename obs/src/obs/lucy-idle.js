// Lucy left to herself in the character viewer: she stands and looks about, flicks an ear, sits down,
// washes, stretches. Only the plan is here - which clip of the cabin's cat runs, how far it has come and
// when she has to be back on her feet. lucy-cabin.js and lucy-ginger.js do the moving.
import {APPROVED_RESTS} from './cat-approved-rest.js';

export const LUCY_GESTURES=Object.freeze(['look','sit','groom','stretch']);
const RISE=1.6,{duration:STRETCH,exit:STRETCH_EXIT}=APPROVED_RESTS.stretch;
// How long she keeps at it (seconds), and how much of her looking about goes with it. rise: how long before the end she starts to get up;
// leave: how long she still needs when she is called away.
const PLAN={
  look:{mode:'idle',hold:[14,32],gaze:1},
  sit:{mode:'look',hold:[16,34],gaze:.8,rise:RISE,leave:()=>RISE},
  groom:{mode:'groom',hold:[10,16],gaze:0,rise:RISE,leave:()=>RISE},
  stretch:{mode:'stretch',hold:[STRETCH,STRETCH],gaze:0,rise:STRETCH_EXIT,leave:t=>Math.max(0,STRETCH-t)},
};
// What may follow what: between two poses she stands for a while.
const NEXT={look:['sit','groom','sit','stretch'],sit:['look'],groom:['look'],stretch:['look']};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function createLucyIdle({random=Math.random}={}){
  const between=([a,b])=>a+(b-a)*random();
  let name='look',time=0,hold=between([6,16]),leaving=Infinity,asked=null,settled=1;
  const gaze={yaw:0,pitch:0,toYaw:0,toPitch:0,vYaw:0,vPitch:0,wait:1};
  const ear={age:9,wait:3,strength:0};
  function begin(next){name=next;time=0;leaving=Infinity;hold=between(PLAN[next].hold);}
  function advance(dt){
    time+=dt;
    const plan=PLAN[name];
    if(leaving===Infinity&&(asked&&asked!==name||time>=hold-(plan.rise??0)))leaving=plan.leave?.(time)??0;
    if(leaving!==Infinity&&(leaving-=dt)<=0){
      const next=NEXT[name];begin(asked??next[Math.floor(random()*next.length)%next.length]);asked=null;
    }
    if(asked===name&&leaving===Infinity)asked=null;         // (on her way up from it already: down again)
  }
  // A cat turns her head at once and then holds it: a quick, well damped spring towards the next thing.
  function look(dt){
    if((gaze.wait-=dt)<=0){
      gaze.wait=between([1.8,6.5]);const ahead=random()<.3;
      gaze.toYaw=ahead?0:clamp((random()*2-1)*.95,-.75,.75);gaze.toPitch=between([-.12,.16]);
    }
    const w=PLAN[name].gaze;settled+=(w-settled)*(1-Math.exp(-dt*2.2));
    const pull=(at,to,v)=>(to-at)*46-v*13;
    gaze.vYaw+=pull(gaze.yaw,gaze.toYaw*settled,gaze.vYaw)*dt;gaze.yaw+=gaze.vYaw*dt;
    gaze.vPitch+=pull(gaze.pitch,gaze.toPitch*settled,gaze.vPitch)*dt;gaze.pitch+=gaze.vPitch*dt;
  }
  function flick(dt){
    ear.age+=dt;
    if((ear.wait-=dt)<=0){ear.wait=random()<.35?.32:between([4,13]);ear.age=0;ear.strength=between([.35,.7]);}
    return ear.strength*(ear.age<.24?Math.sin(Math.PI*ear.age/.24):0);
  }
  return {
    ask(next){if(!PLAN[next])throw new Error(`Unknown gesture: ${next}`);asked=next;if(next===name&&leaving===Infinity&&next==='look')gaze.wait=0;},
    // The options for animateCabinLucy and the dress, and what is laid over them.
    update(dt){
      advance(dt);look(Math.min(dt,.05));
      return {gesture:name,pose:{mode:PLAN[name].mode,actionTime:time,remaining:leaving===Infinity?60:leaving,moving:false},yaw:gaze.yaw,pitch:gaze.pitch,ears:flick(dt)};
    }
  };
}
