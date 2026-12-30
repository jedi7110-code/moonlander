// Curtis for the observation room: a man who can be made to turn into the creature, and back. The change is the film's
// own (creature-change.js), played forwards and backwards; before and after it he stands about as everybody else there.
import {CONTROL_AT,ease,filmTime,incidentFrame,screenTime} from './curtis-incident.js';
import {armPose,moveArm} from './arm-ik.js';
import {updateMiloNeck} from './milo-neck.js';
import {updateMiloBandage} from './milo-bandage.js';

// Seconds of the film's clock at which it sets in and is over; how long he takes from standing to clutching his arm,
// and how much faster it runs backwards.
export const CHANGE=Object.freeze({from:7.2,to:12.9,lead:.9,back:1.7,takes:screenTime(12.9)-screenTime(7.2)});
const LENGTH={swipe:.88,smash:1.03};

export const snapshot=root=>{const all=[];root.traverse(o=>all.push([o,o.position.clone(),o.quaternion.clone(),o.scale.clone()]));return all;};
const restore=all=>{for(const [o,p,q,s]of all){o.position.copy(p);o.quaternion.copy(q);o.scale.copy(s);}};

// What the creature does when nothing is wanted of it. Returns what CreatureActor.pose() asks for.
export function createCreatureIdle(actor,{pursuitGait,random=Math.random}){
  const frame=incidentFrame(CONTROL_AT),aim=actor.group.position.clone(),eye=aim.clone();aim.set(0,0,0);
  let time=0,menace=0,glare=0,wait=6+random()*8,strike=25+random()*30,act=null,age=0;
  function action(dt,camera,{calm=false}={}){
    time+=dt;age+=dt;
    if(!calm){
      if((wait-=dt)<=0){glare=glare?0:1;wait=glare?5.5:14+random()*18;}
      if((strike-=dt)<=0&&!act){strike=30+random()*40;act=random()<.5?'swipe':'smash';age=0;}
    }
    if(act&&age>=LENGTH[act]+.7)act=null;
    menace+=((act?.6:calm?0:glare)-menace)*(1-Math.exp(-dt*2));
    // It keeps its eyes on whoever is looking, as far as its neck goes; from behind, on the way ahead.
    eye.copy(camera.position);if(eye.z<.6)eye.set(Math.max(-3,Math.min(3,eye.x)),1.5,2.5);
    aim.lengthSq()?aim.lerp(eye,1-Math.exp(-dt*3)):aim.copy(eye);
    actor.group.updateMatrixWorld(true);
    return {clock:time,gait:pursuitGait(frame,CONTROL_AT+time,{curtisStairs:null,side:-1,stepWeight:0,stride:0,time:9}),acts:act&&age<LENGTH[act]?{[act]:age}:{},menace,look:actor.toLocal(aim)};
  }
  return {action,get act(){return act;},get gesture(){return act??(glare?'menace':null);}};
}

// man: {update(dt)} moves him while he is himself. neutral: snapshot(root) from before he first moved.
// loadCreature(): {actor,idle}. createChange(root,actor): creature-change.js. onForm(state): 'becoming', 'returning'.
export function createCurtisForm({stage,root,man,neutral,loadCreature,createChange,onForm=()=>{}}){
  const {arms,head}=root.userData;
  let state='man',t=CHANGE.from,lead=0,held=null,creature=null,change=null,loading=null,leaving=false;
  const frameAt=at=>{const {phase,grip,tear,clock}=incidentFrame(at);return {phase,grip,tear,clock,agony:.8};};
  async function prepare(){
    if(change)return;
    const made=await loadCreature(),now=snapshot(root);
    // The change measures him standing straight, not with a hand on his nose.
    restore(neutral);root.updateMatrixWorld(true);stage.add(made.actor.group);made.actor.group.visible=false;
    change=createChange(root,made.actor);change.calm();restore(now);root.updateMatrixWorld(true);creature=made;
  }
  const hold=()=>({all:snapshot(root),arms:arms.map(armPose)});
  // Between two poses of the man: joints straight across, arms the way arms go.
  function between(from,w){
    const to=arms.map(armPose);
    for(const [o,p,q,s]of from.all){o.position.lerpVectors(p,o.position.clone(),w);o.quaternion.copy(q.clone().slerp(o.quaternion,w));o.scale.lerpVectors(s,o.scale.clone(),w);}
    arms.forEach((rig,i)=>moveArm(rig,from.arms[i],to[i],w));
    root.userData.updateWristTwists?.();updateMiloNeck(root,{attached:true});updateMiloBandage(root);root.updateMatrixWorld(true);
  }
  const lids=w=>head.userData.setBlink?.(.24*w);              // (as the change leaves them, and takes them up)
  function become(){held=hold();lead=0;t=CHANGE.from;state='becoming';onForm(state);}
  function toggle(){
    if(state==='creature'){leaving=true;return Promise.resolve();}
    if(state!=='man')return Promise.resolve();
    return loading??=prepare().then(()=>{if(state==='man')become();}).finally(()=>{loading=null;});
  }
  function update(dt,camera){
    if(state==='man')return man.update(dt);
    const action=creature.idle.action(dt,camera,{calm:state!=='creature'||leaving});
    if(state==='creature'){
      if(leaving&&!creature.idle.act){leaving=false;t=CHANGE.to;lead=0;held=null;state='returning';onForm(state);}
      else{creature.actor.pose(action.clock,action);return {gesture:creature.idle.gesture};}
    }
    if(state==='becoming'){
      if(lead<1){
        lead=Math.min(1,lead+dt/CHANGE.lead);change.render(frameAt(CHANGE.from),CHANGE.from,action);
        const w=ease(0,1,lead);between(held,w);lids(w);
      }else{
        t=Math.min(CHANGE.to,filmTime(screenTime(t)+dt));           // (as slowly as in the film)
        if(t<CHANGE.to)change.render(frameAt(t),t,action);
        else{change.finish();creature.actor.pose(action.clock,action);held=null;state='creature';}
      }
    }else if(held){
      lead=Math.min(1,lead+dt/CHANGE.lead);change.calm();man.update(dt);
      if(lead<1)between(held,ease(0,1,lead));else{held=null;state='man';}
    }else{
      t=Math.max(CHANGE.from,t-dt*CHANGE.back);change.render(frameAt(t),t,action);
      if(t===CHANGE.from){held=hold();lead=0;}
    }
    return {gesture:null};
  }
  return {update,toggle,
    get state(){return state;},get loading(){return Boolean(loading);},get busy(){return Boolean(loading)||leaving||state==='becoming'||state==='returning';},
    // The one it is, or is turning into.
    get creature(){return state==='creature'&&!leaving||state==='becoming';},
    // 0: as large as a man, 1: as large as the creature.
    get grown(){return state==='man'?0:state==='creature'?1:ease(8.6,12.2,t);}};
}
