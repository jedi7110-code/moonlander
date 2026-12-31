#!/usr/bin/env node
// Whole-cabin motion soak: runs the cabin headless in its production configuration and checks the
// cross-actor invariants (Milo, Curtis, the droid and Lucy together) on every fixed 60 Hz tick.
//
//   node scripts/motion-soak.mjs --seeds 1..32 --minutes 30            summary table
//   node scripts/motion-soak.mjs --seeds 1..32 --minutes 30 --json     machine-readable result
//   node scripts/motion-soak.mjs --seeds 7 --minutes 40 --trace 2290..2300 [--every .25]
//                                                                       replay one seed and print
//                                                                       every actor in a time window
//   --jobs N   seeds run in N child processes (default: CPU count, at most the number of seeds)
//   --only A,B only report these invariant ids (all are still checked)
//
// The construction and the per-tick order copy obs/src/obs/main.js (lines 58-64, 117, 386-409 and
// the fixed step at 470-484). What the browser supplies is replaced as follows (see
// obs/docs/motion-invariants/cabin.md):
// - Math.random is a seeded generator for the whole run, and the same generator is also injected
//   (CatRoutine, CabinBrain, CurtisRoutine, CabinSoundEvents), so injected and default randomness
//   are one stream, as in production where they all default to Math.random.
// - The visitor is ready at once (no model download) and the startup lighting is done at t=0 (the
//   viewer activates the scene immediately: brain.releaseOpeningSleep()). Lucy's run rig exists
//   from t=0 (view.catRun), so the opening mouse may appear as in production.
// - The renderer's only motion feedback, the facing it reports back (actor.viewYaw at view.js:486,
//   routine.viewYaw at curtis-view.js:103), is replaced by the yaw the figure turns toward
//   (characters.js:248), without the view's smoothing. Pass --no-view-yaw to leave it out.
// - Audio is a silent stub (CabinSoundEvents still runs and draws its random numbers).
import os from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {CrewMotion,Supplies,CatRoutine,advanceCabinTraffic,currentAction} from '../src/obs/state.js';
import {CabinStairs,cabinBodies,STAIR_TRAFFIC} from '../src/obs/stair-traffic.js';
import {worldActor,worldCat} from '../src/obs/curtis-traffic.js';
import {CabinBrain} from '../src/obs/brain.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import {CurtisRoutine} from '../src/obs/curtis-routine.js';
import {AirlockPassage} from '../src/obs/airlock.js';
import {CabinSoundEvents} from '../src/obs/sound-events.js';
import {crewLadderPath,ladderPathsConflict} from '../src/obs/ladder-traffic.js';
import {actorWalkway} from '../src/obs/cabin-walkway.js';
import {loungeWorldPose} from '../src/obs/lounge-conversation.js';
import {FLOORS} from '../src/obs/layout.js';

export const DT=1/60;

// The bounds the invariants are checked against (metres, seconds). Each one is taken from the code
// or a test that documents it; cabin.md gives the source of every number.
export const LIMITS=Object.freeze({
  wait:60,            // s an actor may keep a waiting flag up without a break
  stall:60,           // s an actor with somewhere to go may stay within `stallRadius` of one point
  stallRadius:.05,    // m
  // s two actors may hold each other at once (0: never in the same tick)
  mutual:{'milo-cat':0,'droid-cat':0,'milo-curtis':45,'milo-droid':10,'droid-curtis':45,'cat-curtis':45},
  // centre-to-centre horizontal distance on the same level, at least (m)
  clearance:{'milo-curtis':.45,'milo-droid':.40,'droid-curtis':.63,'milo-cat':.38,'droid-cat':.38,'cat-curtis':.38},
  level:1.0,          // m: two bodies this close in height are on the same level
  // m a body may move in one 1/60 s tick (about twice its fastest authored speed)
  step:{milo:.045,curtis:.045,droid:.035,cat:.075},
  // s a pending trip or visit may take
  visit:{curtis:600,droid:600,milo:300,cat:300},
  stairGapSlack:.05,  // m below STAIR_TRAFFIC.clearance tolerated between walkers in one lane
});

const lcg=seed=>{let s=(seed*2654435761)>>>0||1;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);};
const silentAudio={enabled:true,audible:true,play(){return null;},async loadDeferred(){},setLoop(){},stopVoice(){},positionVoice(){},tone(){}};

// --- the cabin as main.js builds and steps it --------------------------------------------------
export function createCabin({seed=1,viewYaw=true}={}){
  const random=lcg(seed),originalRandom=Math.random;
  Math.random=random;
  // main.js:58-64
  const care=new Supplies(),stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true}),cat=new CatRoutine(care,{random,turns:true,mouseChase:true});
  actor.stairs=stairs;cat.motion.stairs=stairs;
  let brain=null;
  const crewDepth=a=>brain.smokingVisit?.pose?.depth??worldActor(a).z;
  stairs.bodies=cabinBodies({actor,catMotion:cat.motion,crewDepth});
  const soundEvents=new CabinSoundEvents(silentAudio,{random});
  const airlock=new AirlockPassage();
  let elapsed=0;
  let openingMousePending=random()<.25;
  const timers=[];
  const scene={time:{delayedCall(ms,callback){timers.push({at:elapsed+ms/1000,callback});}},
    sound:{add(){return{play(){},once(_event,callback){callback();},destroy(){}};}},
    obsUI:new Proxy({},{get:()=>()=>{}})};
  brain=new CabinBrain(scene,actor,{care,name:'MILO',random});
  // main.js:386-388, 409, 430
  const droid=new DroidRoutine({care,brain,actor,cat});droid.stairs=stairs;brain.droidRoutine=droid;
  const curtis=new CurtisRoutine({planned:true,random});curtis.ready=true;curtis.stairs=stairs;
  stairs.bodies=cabinBodies({actor,droid,catMotion:cat.motion,curtis,crewDepth});
  droid.visitor=curtis;cat.motion.visitor=curtis;
  brain.catRoutine=cat;
  brain.beginWakeUp({waitForActivation:true});
  brain.releaseOpeningSleep();   // the viewer activates the scene at once
  const cabin={seed,random,originalRandom,care,stairs,actor,cat,brain,droid,curtis,airlock,soundEvents,timers,crewDepth,viewYaw,
    get elapsed(){return elapsed;},
    step(){
      cabin.incident?.gather();
      if(cabin.incident?.active)return;
      // main.js:476 (once per frame; one frame is one tick here)
      if(openingMousePending&&(cat.mouseChase.appearOpening(cat)||!brain.openingWake))openingMousePending=false;
      // main.js:478-481
      const step=DT;elapsed+=step;stairs.update(step);care.update(step);airlock.update(step,actor,brain.environment);
      curtis.update(step,{actor,droid,cat,brain});
      actor.waitingForVisitor=curtis.blocksCrew(actor,step);
      actor.waitingForDroid=droid.blocksCrew(actor,step);advanceCabinTraffic(actor,cat,step,droid);if(!cabin.incident?.walking)brain.update(step);droid.update(step);soundEvents.update(step,{actor,brain,droid,airlock,care,cat,curtis});for(let i=timers.length-1;i>=0;i--)if(timers[i].at<=elapsed){const timer=timers.splice(i,1)[0];timer.callback();}
      if(viewYaw)reportFacing(cabin);
    },
    dispose(){Math.random=originalRandom;},
  };
  return cabin;
}

// The facing the renderer reports back after drawing (view.js:486, curtis-view.js:103): the yaw
// the figure turns toward in characters.js:248, without the view's smoothing.
function reportFacing({actor,brain,curtis}){
  if(!actor.turn){
    const action=actor.busy?null:currentAction(brain),walkYaw=actorWalkway(actor).yaw;
    const waiting=actor.waitingForVisitor||actor.waitingForHatch||actor.waitingForCat||actor.waitingForDroid||actor.waitingForStairs;
    const desired=actor.climbing||(['galley','hydro'].includes(action))?Math.PI:
      actor.gait||waiting?walkYaw??(actor.facing||1)*Math.PI/2:
      ['eva','plant'].includes(action)?Math.PI:['airlock','innerHatch'].includes(action)?Math.PI/2:action==='console'?Math.PI*.84:action?.15:actor.viewYaw;
    if(Number.isFinite(desired))actor.viewYaw=desired;
  }
  if(curtis.active&&!curtis.turn)curtis.viewYaw=curtis.step?.kind==='coffee'?Math.PI:curtis.yaw;
}

// --- where everybody is ----------------------------------------------------------------------
const pick=p=>({x:p.x,y:p.y,z:p.z});
const lounging=(actor,brain)=>Boolean((brain.loungeEntry||brain.loungeExit||brain.loungeStow||brain.actStation==='lounge')&&!actor.busy);
const curtisSeated=c=>c.active&&['sit','relax','stand'].includes(c.step?.kind);
// Each actor's body as the traffic code sees it (a walker on a stair trip: its stair position).
export function bodies(c){
  const {actor,brain,droid,curtis,cat,stairs}=c,m=cat.motion,on=a=>stairs.walker(a);
  const out={};
  {
    const w=on(actor);let p;
    if(w)p=pick(stairs.position(w));
    else{p=worldActor(actor);p.z=c.crewDepth(actor);if(lounging(actor,brain)){const pose=loungeWorldPose(brain);p.x=pose.x;p.z=pose.z;}}
    out.milo={...p,present:true,climbing:actor.climbing,stairs:Boolean(w),lounging:lounging(actor,brain)};
  }
  {
    const w=on(curtis);const p=w?pick(stairs.position(w)):pick(curtis.trafficPosition);
    out.curtis={...p,present:curtis.active,climbing:curtis.active&&curtis.step?.kind==='climb',stairs:Boolean(w),seated:curtisSeated(curtis)};
  }
  {
    const w=on(droid);const p=w?pick(stairs.position(w)):pick(droid.position);
    out.droid={...p,present:!droid.docked,climbing:droid.step?.kind==='climb',stairs:Boolean(w)};
  }
  {
    const w=on(m);let p;
    if(w)p=pick(stairs.position(w));else{p=worldCat(m);p.y+=m.elevation??0;}
    out.cat={...p,present:!m.hidden&&!cat.bunkWake,climbing:false,stairs:Boolean(w),onSofa:m.onSofa&&m.hop?.phase!=='flight'};
  }
  return out;
}
const r3=v=>Math.round(v*1000)/1000;
const fmt=p=>p?`(${r3(p.x)}, ${r3(p.y)}, ${r3(p.z)})`:'-';
function snapshot(c){
  const b=bodies(c),{actor,curtis,droid,cat,brain}=c,m=cat.motion;
  return {
    milo:{at:fmt(b.milo),floor:actor.floor,busy:actor.busy,queue:actor.queue.map(s=>s.type).join('>'),state:brain.state,station:brain.cur?.id??null,
      held:Object.entries({hatch:actor.waitingForHatch,cat:actor.waitingForCat,droid:actor.waitingForDroid,visitor:actor.waitingForVisitor,stairs:actor.waitingForStairs,stairWalk:actor.stairWaiting}).filter(([,v])=>v).map(([k])=>k).join(',')},
    curtis:{at:fmt(b.curtis),active:curtis.active,step:curtis.step?.kind??null,waiting:curtis.waiting,visits:curtis.visits,claim:curtis.ladderClaim},
    droid:{at:fmt(b.droid),job:droid.job,step:droid.step?.kind??null,action:droid.step?.action??null,waiting:Boolean(droid.waiting),claim:droid.ladderClaim},
    cat:{at:fmt(b.cat),floor:m.floor,mode:cat.mode,queue:m.queue.map(s=>s.type).join('>'),hidden:m.hidden,
      held:Object.entries({crew:m.waitingForCrew,droid:m.waitingForDroid,visitor:(m.visitorHold??0)>0,stairWait:m.stairWait!=null}).filter(([,v])=>v).map(([k])=>k).join(',')},
  };
}

// --- invariants ------------------------------------------------------------------------------
// worse: which way a measured value gets worse ('max': larger is worse, 'min': smaller is worse)
export const INVARIANTS=Object.freeze({
  'EXCEPTION':{worse:'max',unit:'',statement:'No tick throws.'},
  'NAN':{worse:'max',unit:'',statement:'Every position, need and clock stays finite.'},
  'WAIT-60':{worse:'max',unit:'s',statement:'No actor keeps a waiting flag up for more than 60 s in a row.'},
  'STALL-60':{worse:'max',unit:'s',statement:'No actor with somewhere to go stays within 5 cm of one point for more than 60 s.'},
  'MUTUAL-HOLD':{worse:'max',unit:'s',statement:'Two actors never hold each other at the same time for longer than the pair allows.'},
  'CLEARANCE':{worse:'min',unit:'m',statement:'Bodies on the same level keep the pair\'s minimum centre-to-centre distance.'},
  'TELEPORT':{worse:'max',unit:'m',statement:'No body moves further in one tick than its speed allows.'},
  'LADDER-MUTEX':{worse:'max',unit:'m',statement:'Two ladder users\' remaining vertical sweeps never conflict, and nobody climbs without a claim.'},
  'STAIR-SPACING':{worse:'min',unit:'m',statement:'Walkers in one stair lane keep the stair clearance behind each other.'},
  'VISIT-FINISH':{worse:'max',unit:'s',statement:'Every trip, job and visit finishes within its bound.'},
});

class Recorder{
  constructor(seed){this.seed=seed;this.found={};this.open=new Map();this.stats={};}
  // One episode per uninterrupted run of a failing condition under `key`; first and worst kept.
  check(id,key,bad,t,value,detail){
    const k=`${id}|${key}`;
    if(!bad){this.open.delete(k);return;}
    const def=INVARIANTS[id],entry=this.found[id]??={episodes:0,ticks:0,first:null,worst:null,keys:{}};
    entry.ticks++;
    if(!this.open.has(k)){this.open.set(k,true);entry.episodes++;entry.keys[key]=(entry.keys[key]??0)+1;
      if(!entry.first)entry.first={seed:this.seed,t:r3(t),key,value:r3(value),...detail()};}
    const better=entry.worst&&(def.worse==='max'?value<=entry.worst.value:value>=entry.worst.value);
    if(!better)entry.worst={seed:this.seed,t:r3(t),key,value:r3(value),...detail()};
  }
  stat(name,value,mode='max',where=null){
    const s=this.stats[name];
    if(!s||(mode==='max'?value>s.value:value<s.value))this.stats[name]={value:r3(value),...(where?{at:where}:{})};
  }
}

const PAIRS=[['milo','curtis'],['milo','droid'],['droid','curtis'],['milo','cat'],['droid','cat'],['cat','curtis']];
const pairKey=(a,b)=>`${a}-${b}`;

export function createChecker(c,limits=LIMITS){
  const rec=new Recorder(c.seed),{actor,brain,droid,curtis,cat,stairs}=c,m=cat.motion;
  let previous=null;const stairT=new WeakMap();   // each stair walker's t at the last tick
  const waitFor={milo:0,curtis:0,droid:0,cat:0},anchor={},mutual=Object.fromEntries(PAIRS.map(([a,b])=>[pairKey(a,b),0]));
  const busyFor={milo:0,curtis:0,droid:0,cat:0};
  const walkerWaiting=a=>(stairs.walker(a)?.waiting??0)>0;
  return {
    recorder:rec,
    exception(t,error){rec.check('EXCEPTION','throw',true,t,1,()=>({message:String(error?.stack??error).split('\n').slice(0,4).join(' | ')}));},
    tick(t){
      const b=bodies(c),pos=b,detail=()=>snapshot(c);
      // NAN
      const numbers={...Object.fromEntries(Object.entries(pos).flatMap(([k,p])=>[[`${k}.x`,p.x],[`${k}.y`,p.y],[`${k}.z`,p.z]])),
        ...Object.fromEntries(Object.entries(brain.needs).map(([k,v])=>[`needs.${k}`,v])),
        'cat.hunger':cat.hunger,'cat.energy':cat.energy,'curtis.time':curtis.time,'droid.time':droid.time,'droid.battery':droid.battery,
        'milo.heading':actor.viewYaw??0,'cat.heading':m.heading??0,'droid.yaw':droid.position.yaw??0};
      for(const [k,v] of Object.entries(numbers))rec.check('NAN',k,!Number.isFinite(v),t,1,detail);
      // WAIT-60: a waiting flag kept up without a break
      const waiting={
        milo:actor.busy&&Boolean(actor.waitingForHatch||actor.waitingForCat||actor.waitingForDroid||actor.waitingForVisitor||actor.waitingForStairs||actor.stairWaiting||walkerWaiting(actor)),
        curtis:curtis.active&&Boolean(curtis.waiting||walkerWaiting(curtis)),
        droid:!droid.docked&&Boolean(droid.waiting||walkerWaiting(droid)),
        cat:!m.hidden&&Boolean(m.waitingForCrew||m.waitingForDroid||(m.visitorHold??0)>0||m.stairWait!=null||walkerWaiting(m)),
      };
      for(const k of Object.keys(waitFor)){waitFor[k]=waiting[k]?waitFor[k]+DT:0;rec.stat(`longest wait ${k} (s)`,waitFor[k],'max',`seed ${c.seed} t=${r3(t)}`);rec.check('WAIT-60',k,waitFor[k]>limits.wait,t,waitFor[k],detail);}
      // STALL-60: somewhere to go, but no progress
      const pending={
        milo:actor.busy,
        curtis:curtis.active&&['walk','stairs','climb'].includes(curtis.step?.kind),
        droid:!droid.docked&&['walk','stairs','climb'].includes(droid.step?.kind),
        cat:m.busy&&!m.hidden&&!cat.bunkWake,
      };
      for(const k of Object.keys(pending)){
        const p=pos[k],a=anchor[k];
        if(!pending[k]||!a||Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)>limits.stallRadius)anchor[k]={...p,t};
        const still=t-anchor[k].t;rec.stat(`longest stall ${k} (s)`,still,'max',`seed ${c.seed} t=${r3(t)}`);
        rec.check('STALL-60',k,still>limits.stall,t,still,detail);
      }
      // MUTUAL-HOLD (who holds whom, as each pair's code attributes it)
      const visitorHoldsDroid=curtis.active&&droid.waiting&&curtis.blocksDroid(droid,DT);
      const holds={
        'milo-cat':actor.waitingForCat&&m.waitingForCrew,
        'droid-cat':droid.waitingForCat&&m.waitingForDroid,
        'milo-curtis':actor.busy&&actor.waitingForVisitor&&curtis.active&&curtis.waiting,
        'milo-droid':actor.busy&&(actor.waitingForDroid||(actor.robotWait??0)>0)&&droid.waiting&&(droid.crewWait??0)>0,
        'droid-curtis':visitorHoldsDroid&&curtis.waiting,
        'cat-curtis':(m.visitorHold??0)>0&&curtis.active&&curtis.waiting,
      };
      for(const [k,held] of Object.entries(holds)){
        mutual[k]=held?mutual[k]+DT:0;rec.stat(`longest mutual hold ${k} (s)`,mutual[k],'max',`seed ${c.seed} t=${r3(t)}`);
        rec.check('MUTUAL-HOLD',k,held&&mutual[k]>(limits.mutual[k]??0)+1e-9,t,mutual[k],detail);
      }
      // CLEARANCE
      for(const [a,bn] of PAIRS){
        const p=b[a],q=b[bn],key=pairKey(a,bn);
        if(!p.present||!q.present||p.climbing||q.climbing)continue;
        if(Math.abs(p.y-q.y)>=limits.level)continue;
        // seated together on the sofa is the lounge's purpose
        if((a==='milo'||a==='cat')&&bn==='curtis'&&q.seated)continue;
        if(a==='milo'&&bn==='cat'&&p.lounging&&q.onSofa)continue;
        const d=Math.hypot(p.x-q.x,p.z-q.z);
        rec.stat(`closest ${key} (m)`,d,'min',`seed ${c.seed} t=${r3(t)}`);
        rec.check('CLEARANCE',key,d<limits.clearance[key],t,d,()=>({distance:r3(d),...detail()}));
      }
      // TELEPORT (bodies; not across appearing or hiding, nor where a pose, not the body position,
      // carries the motion: Milo's and Curtis's ladder climbs, Curtis's seat steps)
      if(previous){
        const seat=s=>['sit','relax','stand','climb'].includes(s);
        const skip={milo:actor.climbing||previous.miloClimbing,curtis:!b.curtis.present||!previous.b.curtis.present||seat(curtis.step?.kind)||seat(previous.curtisStep),
          droid:false,cat:!b.cat.present||!previous.b.cat.present};
        for(const k of Object.keys(skip)){
          if(skip[k])continue;
          const p=b[k],q=previous.b[k],d=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
          rec.stat(`largest step ${k} (m/tick)`,d,'max',`seed ${c.seed} t=${r3(t)}`);
          rec.check('TELEPORT',k,d>limits.step[k],t,d,()=>({from:fmt(q),to:fmt(p),...detail()}));
        }
      }
      // LADDER-MUTEX: Milo holds no claim (the others keep off his path); he is on the ladder from
      // when he may set off up or down it. Curtis and the droid climb only with a claim.
      const users=[];
      const miloOn=actor.climbing&&(actor.y!==FLOORS[actor.floor].y||!(actor.waitingForVisitor||actor.waitingForDroid));
      if(miloOn)users.push(['milo',crewLadderPath(actor)]);
      if(curtis.ladderClaim)users.push(['curtis',curtis.ladderPath]);
      if(droid.ladderClaim)users.push(['droid',droid.ladderPath]);
      rec.check('LADDER-MUTEX','curtis climbs unclaimed',curtis.active&&curtis.step?.kind==='climb'&&curtis.age>0&&!curtis.ladderClaim,t,1,detail);
      rec.check('LADDER-MUTEX','droid climbs unclaimed',droid.step?.kind==='climb'&&droid.age>0&&!droid.ladderClaim,t,1,detail);
      for(let i=0;i<users.length;i++)for(let j=i+1;j<users.length;j++){
        const [a,pa]=users[i],[bn,pb]=users[j];
        const conflict=ladderPathsConflict(pa,pb);
        rec.check('LADDER-MUTEX',`${a}+${bn}`,conflict,t,1,()=>({paths:{[a]:pa,[bn]:pb},...detail()}));
      }
      // STAIR-SPACING: walkers in one lane, going the same way, on the same tower. It is broken
      // when the gap is closed: the follower walked into it (its t grew this tick) or the walker
      // in front stepped back into it (its t fell, as when giving the stairs up). A follower
      // standing still while an earlier walker's way crosses in front of it (an exit or entry
      // stretch meeting its entry) is passed, not closed on; that pass is held to CLEARANCE.
      const walkers=[...stairs.walkers.values()];
      const moved=w=>w.t-(stairT.get(w)??w.t);
      const closing=(w,o)=>moved(w)>1e-9||moved(o)< -1e-9;
      for(const w of walkers)for(const o of walkers){
        if(o===w||(o.trip.side??-1)!==(w.trip.side??-1)||o.trip.direction!==w.trip.direction)continue;
        const me=stairs.position(w),p=stairs.position(o);if(Math.abs(p.y-me.y)>STAIR_TRAFFIC.height)continue;
        const dx=p.x-me.x,dz=p.z-me.z,along=dx*me.dx+dz*me.dz,across=Math.abs(dx*me.dz-dz*me.dx);
        if(along<=0||across>=STAIR_TRAFFIC.width)continue;   // o is not in front of w in its lane
        const clearance=w.kind==='cat'||o.kind==='cat'?STAIR_TRAFFIC.clearance.cat:STAIR_TRAFFIC.clearance.default;
        const exempt=w.waiting>=STAIR_TRAFFIC.patience||o.waiting>=STAIR_TRAFFIC.patience;
        const name=x=>x.agent===actor?'milo':x.agent===curtis?'curtis':x.agent===droid?'droid':'cat';
        rec.stat('closest stair lane gap (m)',along,'min',`seed ${c.seed} t=${r3(t)}`);
        rec.check('STAIR-SPACING',`${name(w)} behind ${name(o)}`,!exempt&&closing(w,o)&&along<clearance-limits.stairGapSlack,t,along,()=>({gap:r3(along),clearance,...detail()}));
      }
      for(const w of walkers)stairT.set(w,w.t);
      // VISIT-FINISH
      const ongoing={milo:actor.busy,curtis:curtis.active,droid:!droid.docked,cat:m.busy&&!cat.bunkWake};
      for(const k of Object.keys(busyFor)){
        busyFor[k]=ongoing[k]?busyFor[k]+DT:0;rec.stat(`longest ${k==='curtis'?'visit':k==='droid'?'job':'trip'} ${k} (s)`,busyFor[k],'max',`seed ${c.seed} t=${r3(t)}`);
        rec.check('VISIT-FINISH',k,busyFor[k]>limits.visit[k],t,busyFor[k],detail);
      }
      previous={b,miloClimbing:actor.climbing,curtisStep:curtis.step?.kind};
    },
  };
}

// --- one seed --------------------------------------------------------------------------------
export function soakSeed({seed=1,minutes=30,limits=LIMITS,viewYaw=true,trace=null,every=.25,onTrace=line=>console.log(line)}={}){
  const started=Date.now(),c=createCabin({seed,viewYaw});
  const checker=createChecker(c,limits);
  const ticks=Math.round(minutes*60/DT);let t=0,i=0;
  try{
    for(;i<ticks;i++){
      try{c.step();}catch(error){checker.exception(c.elapsed,error);break;}
      t=c.elapsed;checker.tick(t);
      if(trace&&t>=trace[0]-1e-9&&t<=trace[1]+1e-9&&Math.abs(t/every-Math.round(t/every))<DT/every/2)onTrace(`t=${t.toFixed(3)} ${JSON.stringify(snapshot(c))}`);
    }
  }finally{c.dispose();}
  const rec=checker.recorder;
  return {seed,minutes,seconds:r3(t),ticks:i,runtime:r3((Date.now()-started)/1000),visits:c.curtis.visits,
    droidJobs:Object.values(c.droid.completed??{}).reduce((a,v)=>a+(typeof v==='number'?v:0),0),
    violations:rec.found,stats:rec.stats};
}

// --- many seeds ------------------------------------------------------------------------------
export function mergeResults(results){
  const byId={};
  for(const r of results)for(const [id,f] of Object.entries(r.violations)){
    const s=byId[id]??={seeds:[],episodes:0,first:null,worst:null,keys:{}};
    s.seeds.push(r.seed);s.episodes+=f.episodes;
    for(const [k,n] of Object.entries(f.keys))s.keys[k]=(s.keys[k]??0)+n;
    if(!s.first||f.first.seed<s.first.seed||(f.first.seed===s.first.seed&&f.first.t<s.first.t))s.first=f.first;
    const worse=INVARIANTS[id].worse;
    if(!s.worst||(worse==='max'?f.worst.value>s.worst.value:f.worst.value<s.worst.value))s.worst=f.worst;
  }
  const stats={};
  for(const r of results)for(const [k,v] of Object.entries(r.stats)){
    const mode=k.startsWith('closest')?'min':'max';
    if(!stats[k]||(mode==='max'?v.value>stats[k].value:v.value<stats[k].value))stats[k]=v;
  }
  return {byId,stats};
}

export function summaryTable({results,limits=LIMITS,only=null}){
  const {byId,stats}=mergeResults(results),lines=[];
  const seeds=results.map(r=>r.seed),minutes=results[0]?.minutes;
  lines.push(`Cabin motion soak: ${seeds.length} seeds (${seeds[0]}..${seeds.at(-1)}) x ${minutes} min, production configuration, fixed 1/60 s step`);
  lines.push('');
  const head=['invariant','status','seeds','episodes','worst (seed, t)','per key'];
  const rows=Object.keys(INVARIANTS).filter(id=>!only||only.includes(id)).map(id=>{
    const s=byId[id],u=INVARIANTS[id].unit;
    if(!s)return [id,'PASS','0','0','-','-'];
    return [id,'FAIL',`${s.seeds.length}`,`${s.episodes}`,`${s.worst.value}${u} (${s.worst.seed}, ${s.worst.t}) ${s.worst.key}`,
      Object.entries(s.keys).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${k}:${n}`).join(' ')];
  });
  const width=head.map((h,i)=>Math.max(h.length,...rows.map(r=>String(r[i]).length)));
  const row=r=>r.map((v,i)=>i===r.length-1?v:String(v).padEnd(width[i])).join('  ');
  lines.push(row(head));lines.push(width.map(w=>'-'.repeat(Math.min(w,60))).join('  '));
  for(const r of rows)lines.push(row(r));
  lines.push('');
  lines.push('Extremes over all seeds:');
  for(const [k,v] of Object.entries(stats).sort())lines.push(`  ${k.padEnd(32)} ${String(v.value).padStart(9)}  ${v.at??''}`);
  lines.push('');
  lines.push(`Limits: clearance ${JSON.stringify(limits.clearance)}; step ${JSON.stringify(limits.step)}; mutual ${JSON.stringify(limits.mutual)}; visit ${JSON.stringify(limits.visit)}`);
  lines.push('');
  lines.push('Per seed: seed  visits  violations(episodes)  runtime');
  for(const r of results)lines.push(`  ${String(r.seed).padStart(4)}  ${String(r.visits).padStart(6)}  ${String(Object.values(r.violations).reduce((a,f)=>a+f.episodes,0)).padStart(5)}  ${r.runtime}s`);
  const failing=Object.keys(byId).filter(id=>!only||only.includes(id));
  if(failing.length){
    lines.push('');lines.push('First counterexample per failing invariant (replay: node scripts/motion-soak.mjs --seeds S --minutes M --trace T0..T1):');
    for(const id of failing){const f=byId[id].first;lines.push(`  ${id} [${f.key}] seed ${f.seed} t=${f.t}s value ${f.value}${INVARIANTS[id].unit}`);
      lines.push(`    replay: node scripts/motion-soak.mjs --seeds ${f.seed} --minutes ${Math.ceil((f.t+5)/60)} --trace ${Math.max(0,Math.floor(f.t-2))}..${Math.ceil(f.t+1)}`);}
  }
  return lines.join('\n');
}

// --- CLI -------------------------------------------------------------------------------------
function parseSeeds(text){
  return text.split(',').flatMap(part=>{
    const m=part.match(/^(\d+)\.\.(\d+)$/);if(m){const a=+m[1],b=+m[2];return Array.from({length:b-a+1},(_,i)=>a+i);}
    return [Number(part)];
  }).filter(Number.isFinite);
}
function parseArgs(argv){
  const args={seeds:[1,2,3],minutes:30,json:false,jobs:null,trace:null,every:.25,only:null,viewYaw:true,worker:false};
  for(let i=0;i<argv.length;i++){
    const a=argv[i],next=()=>argv[++i];
    if(a==='--seeds')args.seeds=parseSeeds(next());
    else if(a==='--minutes')args.minutes=Number(next());
    else if(a==='--json')args.json=true;
    else if(a==='--jobs')args.jobs=Number(next());
    else if(a==='--trace'){const [x,y]=next().split('..').map(Number);args.trace=[x,y];}
    else if(a==='--every')args.every=Number(next());
    else if(a==='--only')args.only=next().split(',');
    else if(a==='--no-view-yaw')args.viewYaw=false;
    else if(a==='--worker')args.worker=true;
    else throw new Error(`unknown argument ${a}`);
  }
  return args;
}
function runWorker(seed,args){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[fileURLToPath(import.meta.url),'--worker','--seeds',String(seed),'--minutes',String(args.minutes),...(args.viewYaw?[]:['--no-view-yaw'])],{stdio:['ignore','pipe','inherit']});
    let out='';child.stdout.on('data',d=>{out+=d;});
    child.on('close',code=>{if(code!==0)reject(new Error(`seed ${seed} exited with ${code}`));else resolve(JSON.parse(out));});
  });
}
async function main(){
  const args=parseArgs(process.argv.slice(2));
  if(args.worker){process.stdout.write(JSON.stringify(soakSeed({seed:args.seeds[0],minutes:args.minutes,viewYaw:args.viewYaw})));return;}
  if(args.trace){
    const r=soakSeed({seed:args.seeds[0],minutes:args.minutes,viewYaw:args.viewYaw,trace:args.trace,every:args.every});
    console.log(args.json?JSON.stringify(r,null,1):summaryTable({results:[r],only:args.only}));return;
  }
  const jobs=Math.max(1,Math.min(args.jobs??os.cpus().length,args.seeds.length));
  const queue=[...args.seeds],results=[];
  await Promise.all(Array.from({length:jobs},async()=>{
    while(queue.length){const seed=queue.shift();const r=jobs===1?soakSeed({seed,minutes:args.minutes,viewYaw:args.viewYaw}):await runWorker(seed,args);results.push(r);
      if(!args.json)process.stderr.write(`seed ${seed}: ${Object.values(r.violations).reduce((a,f)=>a+f.episodes,0)} episodes, ${r.runtime}s\n`);}
  }));
  results.sort((a,b)=>a.seed-b.seed);
  if(args.json){const {byId,stats}=mergeResults(results);console.log(JSON.stringify({limits:LIMITS,seeds:args.seeds,minutes:args.minutes,invariants:byId,stats,results},null,1));}
  else console.log(summaryTable({results,only:args.only}));
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])await main();
