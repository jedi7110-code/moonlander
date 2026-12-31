// The crew's implicit invariants (CREW-01..22, see docs/motion-invariants/crew.md), each checked
// here as the doc records it: EXHAUSTIVE over a finite domain, PROPERTY-TESTED over generated
// inputs (evidence, not proof), a regression property for a counterexample that was fixed, or a
// pinned bound for one that is accepted. PBT_SEED / PBT_RUNS replay or widen the generated runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MiloWalker,turnsFirst} from '../src/obs/milo-gait.js';
import {CrewMotion,CREW_GAIT,Supplies,CatRoutine,advanceCabinTraffic,ROBOT_DETOUR,FLOORS,getStation} from '../src/obs/state.js';
import {STATIONS,LADDER_X,CABIN_AISLE} from '../src/obs/layout.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {actorWalkway,LOUNGE_TABLE_PASSAGE} from '../src/obs/cabin-walkway.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {CabinBrain} from '../src/obs/brain.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import {BunkVisit,BUNK_PHASE_SECONDS} from '../src/obs/bunk-visit.js';
import {GymVisit} from '../src/obs/gym-visit.js';
import {SmokingVisit,SMOKING_SECONDS,LOUNGE_SMOKING_SECONDS} from '../src/obs/smoking-visit.js';
import {stationStep,stationVisit,stationWrap} from '../src/obs/station-step.js';
import {turnSeconds} from '../src/obs/heading.js';
import {forAll,gen,mulberry32} from './support/property.js';

const dt=1/60,CABIN=54*.022;
const scene=()=>({time:{delayedCall(){}},sound:{add:()=>({play(){},once(){},destroy(){}})},obsUI:new Proxy({},{get:()=>()=>{}})});
// the view reports where Milo faces (view.js); without a view he faces his lane
const face=actor=>{if(!actor.turn)actor.viewYaw=actorWalkway(actor).yaw??actor.facing*Math.PI/2;};

// ---- CREW-01, CREW-02, CREW-03, CREW-04, CREW-19 (PROPERTY-TESTED): any errands, any holds
const target=gen.map(gen.tuple(gen.int(0,STATIONS.length),gen.int(0,2),gen.float(250,1250)),([i,floor,x])=>i<STATIONS.length?STATIONS[i]:{floor,x});
const errand=gen.record({at:gen.float(0,40),target,access:gen.bool(.1)});
test('CREW-01..04, CREW-19: under any errands and holds the planned crew keeps its decks, its queue grammar and its word, never walks back, and arrives',()=>{
  forAll(gen.record({start:gen.int(0,STATIONS.length-1),errands:gen.array(errand,1,5),holds:gen.array(gen.tuple(gen.float(0,60),gen.float(0,4)),0,4)}),({start,errands,holds})=>{
    const s=STATIONS[start],stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true,floor:s.floor,x:s.x});actor.stairs=stairs;
    const list=[...errands].sort((a,b)=>a.at-b.at),calls=list.map(()=>0),firedAt=list.map(()=>null);
    let t=0,i=0,last=null,lastGoal=null,previous={x:actor.x,gait:null};
    while(t<240){
      while(i<list.length&&list[i].at<=t){
        const k=i++,e=list[k],goal=e.access&&e.target.floor===1?{floor:1,x:e.target.x,loungeAccess:true}:e.target;
        actor.goTo(goal,()=>{calls[k]++;firedAt[k]??=t;});last=k;lastGoal=goal;
      }
      if(i===list.length&&!actor.busy)break;
      face(actor);const hold=holds.some(([from,length])=>t>=from&&t<from+length);
      stairs.update(dt);actor.update(dt,hold);t+=dt;
      // CREW-01: three decks; standing or walking on a deck, exactly at its height
      assert.ok([0,1,2].includes(actor.floor),`floor ${actor.floor}`);
      const head=actor.queue[0],between=(head?.type==='stairs'&&head.entered)||head?.type==='climb';
      if(!between)assert.equal(actor.y,FLOORS[actor.floor].y,`off the deck height at ${t.toFixed(2)} s (${head?.type})`);
      // CREW-02: at most one stair trip; an entered one only at the head; a replan only last
      const trips=actor.queue.filter(q=>q.type==='stairs');assert.ok(trips.length<=1,'two stair trips queued');
      actor.queue.forEach((q,k)=>{if(q.type==='stairs'&&q.entered)assert.equal(k,0);if(q.type==='replan')assert.equal(k,actor.queue.length-1);});
      if(actor.gait)assert.ok(!head||head.type==='walk'||(head.type==='stairs'&&!head.entered),`walking with ${head?.type} at the head`);
      // CREW-04: while one walk goes on, the root never goes back along it
      if(actor.gait&&previous.gait===actor.gait)assert.ok((actor.x-previous.x)*actor.gaitDirection>=-1e-9,`back by ${(previous.x-actor.x)*actor.gaitDirection} px`);
      // CREW-19: the lounge's table-access lane is only ever taken on deck 1
      if(actor.loungeTableAccess&&!actor.onStairs)assert.equal(actor.floor,1,'table-access lane on another deck');
      previous={x:actor.x,gait:actor.gait};
    }
    // CREW-03: the newest errand is carried out exactly once, exactly there; an older one only if
    // it was reached before the next was given
    assert.ok(!actor.busy,`still busy after ${t.toFixed(0)} s: ${actor.queue.map(q=>q.type)}`);
    assert.equal(actor.floor,lastGoal.floor);assert.equal(actor.x,lastGoal.x);assert.equal(calls[last],1);
    calls.forEach((n,k)=>{assert.ok(n<=1,'a callback ran twice');if(n&&k<last)assert.ok(firedAt[k]<=list[k+1].at+1e-9,'a replaced errand reported arrival');});
    if(lastGoal.loungeAccess)assert.equal(actor.loungeTableAccess,true,'a lounge-access errand takes the access lane');
  },{runs:70});
});

// ---- CREW-19 (COUNTEREXAMPLE-FIXED): a lounge-access errand from another deck, or given on a stair
// trip, takes the access lane on the lounge's deck and only there; also when the stairs are found
// taken at the entrance (walking up to it, or about to step on) or jam once entered, and the
// ladder is taken instead (stairsFallback; the reviewer's case lost the lane there)
test('CREW-19: a lounge-access errand from anywhere arrives on the access lane, never carrying it on another deck, also by the ladder when the stairs jam',()=>{
  forAll(gen.record({floor:gen.pick([0,2]),x:gen.float(100,1300),toX:gen.map(gen.tuple(gen.bool(),gen.float(0,1)),([near,u])=>near?160+100*u:900+200*u),first:gen.bool(),at:gen.float(0,20),
    jam:gen.pick(['none','entrance','stuck']),jamAt:gen.float(0,8)}),({floor,x,toX,first,at,jam,jamAt})=>{
    const stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true,floor,x});actor.stairs=stairs;
    const goal={floor:1,x:toX,loungeAccess:true};let t=0,given=!first;
    if(jam==='entrance'){const blocked=stairs.blockedAtStart.bind(stairs);stairs.blockedAtStart=(a,trip)=>t>=jamAt||blocked(a,trip);}
    // (jammed on the way in: the stair traffic gives up near the entrance, as STAIR_TRAFFIC.stuck does)
    if(jam==='stuck'){const advance=stairs.advance.bind(stairs);stairs.advance=(a,want,step)=>{const r=advance(a,want,step);return t>=jamAt&&stairs.walker(a)?.t<.5?{...r,stuck:true}:r;};}
    if(first)actor.goTo({floor:1,x:200});else actor.goTo(goal);
    while((actor.busy||!given)&&t<180){
      if(!given&&(t>=at||actor.onStairs)){given=true;actor.goTo(goal);}
      face(actor);stairs.update(dt);actor.update(dt);t+=dt;
      if(actor.loungeTableAccess&&!actor.onStairs)assert.equal(actor.floor,1,'access lane on another deck');
    }
    assert.ok(!actor.busy);assert.equal(actor.floor,1);assert.equal(actor.x,toX);assert.equal(actor.loungeTableAccess,true);
  },{runs:60});
});

// ---- CREW-04: within a tick the root is only ever put somewhere other than where the walk took it
// by the arrival snap (x=seg.x when the gait ends within CREW_GAIT.arrive of its end). Each such
// correction is measured on its own, signed along the walk's last move in the tick (moveAlong).
// COUNTEREXAMPLE-FIXED: the replan waypoint (leaving the lounge's table-access lane) put the root
// back onto the waypoint after the step had passed it, up to 0.89 px backwards with the walk going
// on. COUNTEREXAMPLE-ACCEPTED, pinned: the arrival snap is at most CREW_GAIT.arrive (by its guard)
// and is backwards when the walk could not stop short of its end, which happens walking on through
// that waypoint into an end just beyond it (0.45 px seen in 6000 walks).
const PASSAGE_EDGE=700+(LOUNGE_TABLE_PASSAGE.x-LOUNGE_TABLE_PASSAGE.halfWidth)/.022;
test('CREW-04: a waypoint is walked through without a snap, and the arrival snap is at most CREW_GAIT.arrive, backwards only as a walk ends',()=>{
  let snaps=0,largest=0,backwards=0;
  forAll(gen.record({from:gen.float(300,1200),to:gen.map(gen.tuple(gen.bool(.3),gen.float(0,1)),([near,u])=>near?PASSAGE_EDGE+25*u:300+900*u),seat:gen.bool(.5)}),({from,to,seat})=>{
    // leaving the lounge's table-access lane goes by a replan waypoint (the survey's case)
    const actor=new CrewMotion({planned:true,floor:1,x:from});if(seat)actor.loungeTableAccess=true;actor.goTo({floor:1,x:to});
    let t=0,worst=0,last=null;
    const snap=(x,ending)=>{if(!last||x===last.x)return;const size=(x-last.x)*last.direction;snaps++;largest=Math.max(largest,Math.abs(size));
      assert.ok(Math.abs(size)<=CREW_GAIT.arrive+1e-9,`snapped by ${size.toFixed(3)} px`);
      if(size<-1e-9){backwards++;assert.ok(ending,`put back ${(-size).toFixed(3)} px with the walk going on`);}};
    const moveAlong=actor.moveAlong.bind(actor);
    actor.moveAlong=(metres,direction)=>{snap(actor.x,false);moveAlong(metres,direction);last={x:actor.x,direction};};
    while(actor.busy&&t<60){face(actor);const before=actor.x;last=null;actor.update(dt);snap(actor.x,!actor.gait);t+=dt;
      // and no tick moves the root further than the walk's own speed plus one snap
      if(actor.gait||before!==actor.x)worst=Math.max(worst,Math.abs(actor.x-before)-CABIN*1.6*dt/.022);}
    assert.ok(worst<=CREW_GAIT.arrive+1e-9,`a jump of ${worst.toFixed(3)} px beyond the walk's own speed`);
    assert.equal(actor.x,to);
  },{runs:80});
  // (not vacuous: walks do end on a snap)
  assert.ok(snaps>=30,`${snaps} snaps seen`);assert.ok(largest>0);
});

// ---- CREW-05 (COUNTEREXAMPLE-FIXED for nearer ends; a farther end given while the feet close is
// accepted and pinned at 1.95 m/s): the root's speed after a new end under way (12000 sampled
// cases peak at 1.726 and 1.850 m/s; a walk left alone peaks at 1.51 m/s)
test('CREW-05: a walk given a nearer end under way never speeds the root up past 1.8 m/s; a farther one past 1.95 m/s',()=>{
  forAll(gen.record({distance:gen.float(.3,9),at:gen.float(0,6),to:gen.float(0,2.5)}),({distance,at,to})=>{
    const walker=MiloWalker.start(distance,CABIN);let t=0,peak=0;
    while(!walker.done&&t<at){walker.step(dt);t+=dt;}
    const nearer=walker.x+to<=walker.target;walker.retarget(to);
    while(!walker.done&&t<40){const m=walker.step(dt);t+=dt;peak=Math.max(peak,m/dt);}
    assert.ok(walker.done);
    assert.ok(peak<(nearer?1.8:1.95),`${nearer?'nearer':'farther'} end: peaks at ${peak.toFixed(3)} m/s (a nearer end surged to 2.22 before)`);
  },{runs:400});
  // and through the cabin's crew (the survey's case: 2.17 m/s)
  const actor=new CrewMotion({planned:true,floor:2,x:200});actor.goTo({floor:2,x:600});
  let t=0,peak=0,previous=actor.x;while(t<1.5){actor.update(dt);t+=dt;}
  actor.goTo({floor:2,x:actor.x+.45/.022});previous=actor.x;
  while(actor.busy&&t<30){actor.update(dt);t+=dt;peak=Math.max(peak,Math.abs(actor.x-previous)*.022/dt);previous=actor.x;}
  assert.ok(peak<1.8,`${peak.toFixed(3)} m/s`);
});

// ---- CREW-06 (COUNTEREXAMPLE-ACCEPTED, EXHAUSTIVE over station pairs): a stair trip that ends
// short of the station walks past it by at most half a metre before it turns back
test('CREW-06: every station-to-station deck change by the production stairs arrives exactly, overshooting at most 0.5 m',()=>{
  let worst=0,turned=0;
  for(const a of STATIONS)for(const b of STATIONS){
    if(a.floor===b.floor)continue;
    const stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true,floor:a.floor,x:a.x});actor.stairs=stairs;
    let arrived=0;actor.goTo(b,()=>arrived++);let t=0,tripDone=false,beyond=0,stairTrip=false;
    while(actor.busy&&t<120){face(actor);stairs.update(dt);actor.update(dt);t+=dt;
      if(actor.onStairs)stairTrip=true;
      if(stairTrip&&!actor.onStairs&&actor.floor===b.floor){tripDone=true;}
      if(tripDone&&actor.gait)beyond=Math.max(beyond,(actor.x-b.x)*actor.gaitDirection*.022);
    }
    assert.equal(arrived,1,`${a.id} -> ${b.id}`);assert.equal(actor.x,b.x);assert.equal(actor.floor,b.floor);
    worst=Math.max(worst,beyond);if(beyond>.03)turned++;
  }
  assert.ok(worst<=.5,`walks ${worst.toFixed(3)} m past a station`);
  assert.ok(turned<=4,`${turned} station pairs overshoot and turn back`);
});

// ---- CREW-07 (COUNTEREXAMPLE-FIXED): a brain with a seeded random does not read Math.random
function brainTrace(seed,mathSeed,seconds){
  const original=Math.random;Math.random=mulberry32(mathSeed);
  try{
    const random=mulberry32(seed),actor=new CrewMotion({planned:true}),stairs=new CabinStairs({right:true});actor.stairs=stairs;
    const care=new Supplies(),brain=new CabinBrain(scene(),actor,{care,random});brain.beginWakeUp();
    const chats=['music','smoke','exercise','eat','drink','haircut','hello','medical checkup'],r=mulberry32(seed^0xabc);const trace=[];
    for(let i=0;i<seconds*60;i++){
      // (an order now and then; idle spells between them are where the base brain draws its delays)
      if(i%7200===3600)brain.handleChat(chats[Math.floor(r()*chats.length)]);
      face(actor);stairs.update(dt);care.update(dt);actor.update(dt);brain.update(dt);
      if(i%120===0)trace.push(`${brain.state}:${actor.floor}:${actor.x.toFixed(6)}:${brain.health.value.toFixed(6)}:${Object.values(brain.needs).map(v=>v.toFixed(4)).join(',')}`);
    }
    return trace.join('|');
  }finally{Math.random=original;}
}
test('CREW-07: the cabin brain run is a function of its injected random alone',()=>{
  forAll(gen.int(1,1e6),seed=>{assert.equal(brainTrace(seed,11,240),brainTrace(seed,22,240));},{runs:3});
  // (the health's incident schedule is drawn far beyond such a run: compare it directly)
  const schedule=mathSeed=>{const original=Math.random;Math.random=mulberry32(mathSeed);
    try{const brain=new CabinBrain(scene(),new CrewMotion(),{care:new Supplies(),random:mulberry32(5)});return brain.health.nextIncident;}finally{Math.random=original;}};
  assert.equal(schedule(11),schedule(22));
});
// (the runs above seldom idle the 30 s the 2D base brain waits before it asks for company, where it
// draws play or social from Math.random: a contented Milo left alone asks every minute or so)
function wantTrace(seed,mathSeed,seconds){
  const original=Math.random;Math.random=mulberry32(mathSeed);
  try{
    const actor=new CrewMotion({planned:true}),care=new Supplies(),brain=new CabinBrain(scene(),actor,{care,random:mulberry32(seed)});
    brain.health.nextIncident=Infinity;
    const wants=[];let previous=null;
    for(let i=0;i<seconds*60;i++){
      for(const k of Object.keys(brain.needs))brain.needs[k]=95;brain.exercise=95;
      face(actor);care.update(dt);actor.update(dt);brain.update(dt);
      const kind=brain.want?.kind??null;if(kind!==previous){if(kind)wants.push(`${kind}@${(i/60).toFixed(2)}`);previous=kind;}
    }
    return wants;
  }finally{Math.random=original;}
}
test('CREW-07: the play or social want and the idle delay are drawn from the injected random alone',()=>{
  const kinds=new Set();
  forAll(gen.int(1,1e6),seed=>{
    const a=wantTrace(seed,11,170),b=wantTrace(seed,22,170);
    assert.ok(a.length>=2,`only ${a.length} wants in 170 s`);assert.deepEqual(a,b);
    for(const w of a)kinds.add(w.split('@')[0]);
  },{runs:6});
  assert.deepEqual([...kinds].sort(),['play','social'],'both wants drawn');
  // the idle delay too
  const delay=mathSeed=>{const original=Math.random;Math.random=mulberry32(mathSeed);
    try{const brain=new CabinBrain(scene(),new CrewMotion(),{care:new Supplies(),random:mulberry32(9)});brain._toIdle();return brain.idleDelay;}finally{Math.random=original;}};
  assert.equal(delay(11),delay(22));
});

// ---- CREW-08 (COUNTEREXAMPLE-FIXED): the harvest hand-over to the robot cannot be orphaned
test('CREW-08: a harvest waiting for the robot is always delivered, and an order given meanwhile runs after it',()=>{
  const orders=[b=>b.handleChat('music'),b=>b._go(getStation('galley')),b=>b._go(getStation('console')),b=>b.requestGrooming(),b=>{b.environment.triggerFault();b.chooseHatchRepair();}];
  forAll(gen.record({order:gen.int(0,orders.length-1),delay:gen.float(0,30)}),({order,delay})=>{
    const care=new Supplies(),actor=new CrewMotion({planned:true,floor:2,x:385}),random=mulberry32(7),cat=new CatRoutine(care,{random});
    const brain=new CabinBrain(scene(),actor,{care,random});brain.catRoutine=cat;
    const droid=new DroidRoutine({care,brain,actor,cat});brain.droidRoutine=droid;
    for(const k of Object.keys(brain.needs))brain.needs[k]=95;brain.exercise=95;brain.health.nextIncident=Infinity;
    care.preparedMeals=0;assert.ok(droid.request('cook'));
    brain.cur=getStation('plant');brain.state='harvestDelivery';brain.harvestDelivery={phase:'pickup',age:0,count:2,deposited:false};
    let t=0,given=false,waited=null;
    while(t<600&&!(given&&!brain.harvestDelivery&&!brain.afterActivity)){
      if(brain.harvestDelivery?.phase==='waiting')waited??=t;
      if(!given&&waited!==null&&t>=waited+delay&&brain.harvestDelivery){given=true;orders[order](brain);}
      face(actor);actor.update(dt);brain.update(dt);droid.update(dt);cat.update(dt,actor,droid);t+=dt;
    }
    assert.ok(waited!==null,'the harvest waited for the robot');
    assert.equal(brain.harvestDelivery,null,`still ${brain.harvestDelivery?.phase} after ${t.toFixed(0)} s`);
    assert.equal(brain.kitchenGreens>0||!given,true);assert.equal(brain.afterActivity,null,'the order was dropped');
  },{runs:16});
});

// ---- CREW-09, CREW-10 (PROPERTY-TESTED): one visit at a time, and every need in range
const VISITS=['bunkVisit','gymVisit','grooming','smokingVisit','hatchRepair','harvestDelivery','loungeEntry','loungeExit','loungeStow','reclineExit','bathroom'];
test('CREW-09, CREW-10: under random orders the brain runs one visit at a time and keeps its needs in 0..100',()=>{
  const chats=['medical checkup','smoke','smoke in the lounge','haircut','harvest the plants','music','repair the hatch','airlock','chess','exercise','order supplies','eat','drink','hello'];
  forAll(gen.record({seed:gen.int(1,1e6),orders:gen.array(gen.tuple(gen.float(0,600),gen.int(0,chats.length+1)),0,8)}),({seed,orders})=>{
    const random=mulberry32(seed),actor=new CrewMotion({planned:true}),stairs=new CabinStairs({right:true});actor.stairs=stairs;
    const care=new Supplies(),brain=new CabinBrain(scene(),actor,{care,random});brain.beginWakeUp();
    const list=[...orders].sort((a,b)=>a[0]-b[0]);let t=0,k=0;
    while(t<600){
      while(k<list.length&&list[k][0]<=t){const [,o]=list[k++];if(o<chats.length)brain.handleChat(chats[o]);else if(o===chats.length)brain.requestGame();else brain.clickLounge();}
      if(brain.state==='playingGame'&&random()<1/600)brain.finishGame();
      face(actor);stairs.update(dt);care.update(dt);actor.update(dt);brain.update(dt);t+=dt;
      const live=VISITS.filter(v=>brain[v]);assert.ok(live.length<=1,`${live.join('+')} at ${t.toFixed(1)} s`);
      if(brain.state==='performing')assert.ok(brain.cur,'performing nothing');
      for(const [key,v]of Object.entries({...brain.needs,exercise:brain.exercise}))assert.ok(v>=0&&v<=100,`${key}=${v}`);
    }
  },{runs:5});
});

// ---- CREW-11 (EXHAUSTIVE over phase × flags for termination; grid for continuity)
test('CREW-11: a bunk visit with an exit requested in any phase ends once, never enters after the request, and moves continuously',()=>{
  const phases=Object.keys(BUNK_PHASE_SECONDS);
  for(const sequential of [true,false])for(const startAsleep of [false,true])for(const requestIn of [...phases,'never'])for(const share of [0,.5,.999]){
    let entered=0,exited=0,enteredAfterExit=false,requested=false;
    const visit=new BunkVisit({sequential,startAsleep,entered:()=>{entered++;if(requested)enteredAfterExit=true;},exited:()=>exited++});
    let last=visit.pose,t=0;
    while(visit.phase!=='done'&&t<200){
      if(!requested&&requestIn!=='never'&&visit.phase===requestIn&&visit.age>=share*(visit.seconds[requestIn]??0)){requested=true;visit.requestExit();}
      // (the phases after the bed are reached only through a request: asked for in them, or never,
      // the request comes in the bed, which otherwise holds him for ever)
      if(!requested&&visit.phase==='sleeping'){requested=true;visit.requestExit();}
      visit.update(dt);t+=dt;const pose=visit.pose;
      for(const key of ['seat','recline','depth','blanket','asleep','light'])assert.ok(Math.abs(pose[key]-last[key])<.2,`${key} jumps in ${pose.phase}`);
      last=pose;
    }
    assert.equal(visit.phase,'done',`stuck in ${visit.phase}`);assert.equal(exited,1);assert.ok(entered<=1);assert.ok(!enteredAfterExit);
  }
});

// ---- CREW-12 (PROPERTY-TESTED)
test('CREW-12: a gym visit ends once whenever the exit comes, enters at most once and never after an exit during the mount, and pedals forward at most 1 s per s',()=>{
  forAll(gen.record({exitAt:gen.float(0,20),step:gen.float(1/240,1/10),pedal:gen.float(0,100)}),({exitAt,step,pedal})=>{
    let entered=0,exited=0,requestedIn=null;const visit=new GymVisit({pedalTime:pedal,entered:()=>entered++,exited:()=>exited++});
    let t=0,last=visit.pedalTime;
    while(visit.phase!=='done'&&t<60){
      if(t>=exitAt&&!visit.exitRequested){requestedIn=visit.phase;visit.requestExit();}
      visit.update(step);t+=step;assert.ok(visit.pedalTime>=last-1e-12&&visit.pedalTime-last<=step+1e-9);last=visit.pedalTime;
    }
    assert.equal(visit.phase,'done');assert.equal(exited,1);assert.ok(entered<=1);
    if(requestedIn==='mount')assert.equal(entered,0,'entered after an exit during the mount');
  },{runs:300});
});

// ---- CREW-13 (COUNTEREXAMPLE-FIXED): the smoking gestures are continuous through an early exit
test('CREW-13: smoking gestures move continuously whenever the exit is asked for, standing or seated',()=>{
  const channels=g=>g?[...g.hand,g.reach,g.lighter,g.lid??0,g.extinguish??0]:null;
  forAll(gen.record({seated:gen.bool(),exitAt:gen.float(0,SMOKING_SECONDS)}),({seated,exitAt})=>{
    const visit=new SmokingVisit({seated});let t=0,last=channels(visit.pose.gesture),worst=0;
    while(!visit.done&&t<80){
      if(t>=exitAt)visit.requestExit();visit.update(dt);t+=dt;
      const now=channels(visit.pose.gesture);
      if(now&&last)now.forEach((v,i)=>worst=Math.max(worst,Math.abs(v-last[i])));
      last=now;
    }
    assert.ok(worst<.1,`a gesture channel jumps ${worst.toFixed(3)} in one frame (it jumped 0.96 before)`);
  },{runs:300});
});

// ---- CREW-14 (PROVED; checked here): the step is 0 at both ends, and breaking off leaves it where it is
test('CREW-14: a station step starts and ends in the aisle, and breaking it off moves nothing',()=>{
  forAll(gen.record({id:gen.pick(['plant','galley','hydro']),work:gen.float(.1,30),u:gen.float(0,1)}),({id,work,u})=>{
    const wrap=stationWrap(id),duration=wrap.lead+wrap.tail+work,time=u*duration;
    assert.equal(stationVisit(id,0,duration).offset,0);assert.ok(Math.abs(stationVisit(id,duration,duration).offset)<1e-12);
    // the brain's abort: performT=min(performT, walked); the visit's time is duration-performT
    const performT=duration-time,walked=stationVisit(id,time,duration).walked,after=Math.min(performT,walked);
    assert.ok(Math.abs(stationVisit(id,duration-after,duration).offset-stationVisit(id,time,duration).offset)<1e-9);
  },{runs:2000});
});

// ---- CREW-15 (COUNTEREXAMPLE-FIXED): the robot's bend never slides a standing Milo sideways
test('CREW-15: standing in a robot bend while the robot moves on, Milo\'s lane depth does not change',()=>{
  const cat={motion:{blocksCrew:()=>false},update(){}};
  forAll(gen.record({offset:gen.float(-1.2,1.2),dz:gen.float(-.5,.5),dx:gen.float(-1.2,1.2),walk:gen.bool(.3)}),({offset,dz,dx,walk})=>{
    const a=new CrewMotion({planned:true,floor:2,x:400}),ax=(a.x-700)*.022,floorY=(870-FLOORS[2].y)*.016;
    a.loungeAvoidance={robot:true,floor:2,x:ax+offset,halfWidth:ROBOT_DETOUR.halfWidth,depth:CABIN_AISLE.crewZ-.3+ROBOT_DETOUR.clear};
    const droid={position:{x:ax+offset+dx,y:floorY,z:Math.min(CABIN_AISLE.crewZ+.5,CABIN_AISLE.crewZ+dz)},step:{kind:'work'},docked:false,onStairTrip:()=>false,waiting:false};
    if(walk)a.goTo({floor:2,x:a.x+80});
    let z=worldActor(a).z,x=a.x;
    for(let i=0;i<120;i++){
      advanceCabinTraffic(a,cat,dt,droid);const nz=worldActor(a).z;
      if(a.x===x)assert.ok(Math.abs(nz-z)<1e-12,`standing, the lane slid ${(nz-z).toFixed(4)} m`);
      z=nz;x=a.x;
    }
  },{runs:200});
});

// ---- CREW-16 (COUNTEREXAMPLE-ACCEPTED): the robot holds a walk up for at most its patience, unless
// it stands within the room a first step takes; then Milo's patience never runs out (pinned below)
// and the robot's own patience ends the standoff (droid-routine.js crewWait; soak: under 27 s)
test('CREW-16: a walk held up by a robot beyond the first step\'s room goes on after ROBOT_DETOUR.limit (or .moment when the robot waits)',()=>{
  const cat={motion:{blocksCrew:()=>false},update(){}};
  forAll(gen.record({ahead:gen.float(CREW_GAIT.startRoom+.05,1.2),dz:gen.float(-.3,.3),waiting:gen.bool()}),({ahead,dz,waiting})=>{
    const a=new CrewMotion({planned:true,floor:2,x:400}),floorY=(870-FLOORS[2].y)*.016;a.viewYaw=Math.PI/2;
    a.goTo({floor:2,x:700});const p={x:(a.x-700)*.022+ahead,y:floorY,z:CABIN_AISLE.crewZ+dz};
    const droid={position:p,step:{kind:'idle'},docked:false,onStairTrip:()=>false,waiting};
    const patience=waiting?ROBOT_DETOUR.moment:ROBOT_DETOUR.limit;let t=0,longest=0,run=0;
    while(a.busy&&t<60){advanceCabinTraffic(a,cat,dt,droid);t+=dt;run=a.waitingForStairs&&a.robotWait>0?run+dt:0;longest=Math.max(longest,run);}
    assert.ok(!a.busy,'walks on and arrives');assert.ok(longest<=patience+2*dt,`held ${longest.toFixed(2)} s`);
  },{runs:60});
});
test('CREW-16 (pinned counterexample): a robot standing within the first step\'s room holds a standing Milo in a start/halt flicker that resets his wait',()=>{
  const cat={motion:{blocksCrew:()=>false},update(){}},floorY=(870-FLOORS[2].y)*.016;
  const a=new CrewMotion({planned:true,floor:2,x:400});a.viewYaw=Math.PI/2;a.goTo({floor:2,x:700});
  const droid={position:{x:(a.x-700)*.022+.2,y:floorY,z:CABIN_AISLE.crewZ-.3},step:{kind:'idle'},docked:false,onStairTrip:()=>false,waiting:false};
  let most=0;for(let i=0;i<30*60;i++){advanceCabinTraffic(a,cat,dt,droid);most=Math.max(most,a.robotWait);}
  assert.equal(a.x,400,'he has not moved in 30 s');assert.ok(most<=dt+1e-12,'his wait never counts up');
});

// ---- CREW-17 (COUNTEREXAMPLE-FIXED): on the stair tower only the stair traffic holds the crew
test('CREW-17: no hold from the aisle stops a stair trip under way',()=>{
  // (errands by the left stair tower, where the stairs are the quicker way)
  let trips=0;
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),x:gen.float(160,320),toX:gen.float(160,320),which:gen.pick(['cat','visitor','droid','hatch'])}),({from,to,x,toX,which})=>{
    if(from===to)return;
    const stairs=new CabinStairs({right:true}),a=new CrewMotion({planned:true,floor:from,x});a.stairs=stairs;
    const always=()=>true,never=()=>false,cat={motion:{blocksCrew:never},update(){}};
    a.goTo({floor:to,x:toX});let t=0,onTrip=0;
    while(a.busy&&t<120){
      face(a);stairs.update(dt);
      if(a.onStairs){onTrip++;if(which==='cat')cat.motion.blocksCrew=always;if(which==='visitor')a.waitingForVisitor=true;if(which==='droid')a.waitingForDroid=true;if(which==='hatch')a.waitingForHatch=true;}
      const before=a.onStairs?.t;advanceCabinTraffic(a,cat,dt);t+=dt;
      if(a.onStairs&&before!==undefined&&!a.stairWaiting)assert.ok(a.onStairs.t>before,'frozen on the stairs');
      a.waitingForVisitor=a.waitingForDroid=a.waitingForHatch=false;cat.motion.blocksCrew=never;
      if(!a.onStairs&&onTrip&&a.floor===to)break;
    }
    if(onTrip){trips++;assert.equal(a.floor,to,'the trip reaches the other deck');}
  },{runs:40});
  assert.ok(trips>=10,`only ${trips} runs took the stairs`);
});

// ---- CREW-18 (COUNTEREXAMPLE-FIXED): putting Milo in the bunk takes nothing of a walk along
test('CREW-18: beginWakeUp at any moment of any walk leaves no walk, turn, stair registration or lounge lane behind',()=>{
  forAll(gen.record({to:gen.int(0,STATIONS.length-1),at:gen.float(0,25)}),({to,at})=>{
    const stairs=new CabinStairs({right:true}),actor=new CrewMotion({planned:true,floor:1,x:400});actor.stairs=stairs;
    const brain=new CabinBrain(scene(),actor,{care:new Supplies(),random:mulberry32(3)});
    actor.loungeTableAccess=STATIONS[to].floor===1;actor.goTo(STATIONS[to]);
    for(let t=0;t<at&&actor.busy;t+=dt){face(actor);stairs.update(dt);actor.update(dt);}
    brain.beginWakeUp();
    assert.equal(actor.gait,null);assert.equal(actor.turn,null);assert.equal(actor.busy,false);
    assert.equal(stairs.walker(actor),null,'still registered on the stairs');assert.equal(actor.loungeTableAccess,false);
    assert.equal(actor.y,FLOORS[actor.floor].y);
  },{runs:60});
});

// ---- CREW-20 (COUNTEREXAMPLE-FIXED) and CREW-21 (PROVED; checked): the walker ends, stays in
// range, and the traffic look-ahead is never shorter than the walk's own stop
test('CREW-20, CREW-21: under any halts and new ends a walk ends standing where it says, in range, and reach covers its stop',()=>{
  const command=gen.record({at:gen.float(0,6),halt:gen.bool(.4),to:gen.float(0,7),open:gen.bool(.15)});
  forAll(gen.record({distance:gen.float(.01,9),open:gen.bool(.15),events:gen.array(command,0,4)}),({distance,open,events})=>{
    const walker=MiloWalker.start(distance,CABIN,{open});let t=0,u=walker.u,step=0;
    const list=events.map(e=>({...e}));
    while(!walker.done&&t<60){
      for(const e of list)if(!e.done&&t>=e.at){e.done=true;if(e.halt)walker.halt();else walker.retarget(e.to,{open:e.open});}
      if(walker.open&&walker.remaining<=0&&t>=Math.max(0,...list.map(e=>e.at)))walker.halt();
      assert.ok(walker.stopReach>=walker.stopDistance-1e-12,'reach shorter than the stop');
      walker.step(dt);t+=dt;const p=walker.pose;
      assert.ok(walker.u>=u-1e-12,'the cycle runs back');u=walker.u;
      for(const v of [p.x,p.walk,...Object.values(p.feet).flatMap(f=>[f.world,f.lift,f.pitch])])assert.ok(Number.isFinite(v));
      for(const v of [p.walk,...Object.values(p.feet).flatMap(f=>[f.lift,f.pitch])])assert.ok(v>=0&&v<=1);
      step++;
    }
    assert.ok(walker.done,`not done after ${t.toFixed(0)} s`);
    assert.ok(Math.abs(walker.remaining)<1e-9,`done ${walker.remaining} m short of its target`);
  },{runs:300});
});

// ---- CREW-23 (discovered; COUNTEREXAMPLE-ACCEPTED, pinned): while one walk goes on, its
// look-ahead front x+reach steps forward by at most 0.2 m more than the walk's own travel in a tick
// (where a foot lands while the walk gets going again, the stop it needs grows by a step)
test('CREW-23: while a walk goes on, the planned crew\'s look-ahead never steps forward by more than 0.2 m in a tick',()=>{
  forAll(gen.record({to:gen.float(320,1000),holds:gen.array(gen.tuple(gen.float(0,8),gen.float(0,1)),0,5)}),({to,holds})=>{
    const a=new CrewMotion({planned:true,floor:2,x:300});a.viewYaw=Math.PI/2;a.goTo({floor:2,x:to});let t=0,front=a.x+a.reach,worst=0;
    while(a.busy&&t<40){const g=a.gait;a.update(dt,holds.some(([s,l])=>t>=s&&t<s+l));t+=dt;
      const now=a.x+a.reach;if(g&&a.gait===g)worst=Math.max(worst,(now-front)*.022-CABIN*1.6*dt);front=now;}
    assert.ok(worst<=.2,`steps up ${worst.toFixed(3)} m`);
  },{runs:300});
});

// ---- CREW-22 (PROVED; checked): the turn before a walk ends on time and does not move him
test('CREW-22: facing away, the crew sets off at once and comes round as it goes; only half round into little room it first turns on the spot for turnSeconds(delta)+settle',()=>{
  forAll(gen.record({yaw:gen.float(-Math.PI,Math.PI),dir:gen.pick([1,-1]),far:gen.pick([200,35,10])}),({yaw,dir,far})=>{
    const a=new CrewMotion({planned:true,floor:2,x:600});a.viewYaw=yaw;a.goTo({floor:2,x:600+dir*far});
    const way=dir*Math.PI/2,delta=Math.atan2(Math.sin(way-yaw),Math.cos(way-yaw));let t=0;
    while(!a.gait&&t<10){a.update(dt);t+=dt;assert.equal(a.x,600);}
    const expected=turnsFirst(delta,far*.022)?turnSeconds(delta)+CREW_GAIT.turnSettle:0;
    assert.ok(Math.abs(t-expected)<=dt+1e-9||(expected===0&&t<=dt+1e-9),`${t.toFixed(3)} s against ${expected.toFixed(3)} s`);
    if(!expected)assert.ok(Math.abs(a.walkPose.turned.body+(Math.abs(delta)>CREW_GAIT.turnFrom?delta:0))<1e-9,'as far short of the way as he faces off it');
  },{runs:200});
});
