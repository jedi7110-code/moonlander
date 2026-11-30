// Property-based tests for the crew's station visits and schedule (station-step.js, the visit
// classes, brain.js): every bug fixed so far there, generalised from its original example to
// generated times, durations, interruptions, need vectors and orders. Each test names the bug ids
// it covers ("bug: <id>"). The walk itself is in obs-pbt-crew-walk.test.js.
// PBT_SEED / PBT_RUNS replay or widen a run (tests/support/property.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Vector3} from 'three';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {stationStep,stationVisit,stationWrap,plannedPassage,HARVEST_PLACING} from '../src/obs/station-step.js';
import {CabinBrain} from '../src/obs/brain.js';
import {CrewMotion,Supplies,CatRoutine,getStation} from '../src/obs/state.js';
import {BathroomVisit,BATHROOM_PASSAGE} from '../src/obs/bathroom.js';
import {GymVisit} from '../src/obs/gym-visit.js';
import {HatchRepairVisit,OUTER_HATCH_REPAIR_PHASES} from '../src/obs/hatch-repair.js';
import {SmokingVisit,SMOKING_SECONDS} from '../src/obs/smoking-visit.js';
import {CurtisRoutine,CURTIS} from '../src/obs/curtis-routine.js';
import {loungeWorldPose,loungeActorX} from '../src/obs/lounge-conversation.js';
import {cabinBodies} from '../src/obs/stair-traffic.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {CABIN_AISLE,EVA_PASSAGE,ASHTRAY} from '../src/obs/layout.js';
import {HATCH_REPAIR_DEPTH,HATCH_REPAIR_PHASES} from '../src/obs/hatch-repair.js';
import {GROOMING_WALK,VANITY} from '../src/obs/grooming.js';
import {CREW_WALK_SPEED} from '../src/obs/pace.js';
import {planMiloWalk,miloWalkState} from '../src/obs/milo-gait.js';
import {forAll,gen} from './support/property.js';

await loadMiloBody(`data:application/json;base64,${(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64')}`);
const material=new MeshStandardMaterial(),character=()=>createMilo(new Proxy({},{get:()=>material}));
const WALK=CREW_WALK_SPEED*.022;

// bug: MB-10, SEAM-05 — the planted feet slid (12.3 m in total at the plant shelf) while Milo moved
// in depth in the standing pose. For every station with a step up to its fitting (any visit long
// enough for its steps, as the brain makes them), the harvest hand-over and every short passage of
// a visit (the ashtray, the hatch, the back room), at any moment: the offset moves less than 2 cm
// in 1/120 s, it changes only while a walk state is posed (never in the standing pose), and a foot
// on the floor in both instants does not slide (0.5 mm).
test('bug: MB-10, SEAM-05 — station steps and passages move only while stepping, continuously, without sliding a planted foot',()=>{
  const h=1/120;
  const passages=[[Math.abs(CABIN_AISLE.crewZ-ASHTRAY.standZ),2.8],[Math.abs(CABIN_AISLE.crewZ-HATCH_REPAIR_DEPTH),HATCH_REPAIR_PHASES.approach],[Math.hypot(VANITY.standX,.78-VANITY.z),GROOMING_WALK]];
  const kinds=[...['plant','galley','hydro'].map(id=>({id})),{harvest:true},...passages.map(passage=>({passage}))];
  forAll(gen.record({kind:gen.pick(kinds),work:gen.float(.1,30),u:gen.float(0,1)}),({kind,work,u})=>{
    const wrap=kind.id?stationWrap(kind.id):null,duration=kind.id?wrap.lead+wrap.tail+work:kind.harvest?HARVEST_PLACING.seconds-HARVEST_PLACING.turn:kind.passage[1];
    const at=t=>{
      if(kind.id)return stationVisit(kind.id,t,duration);
      if(kind.harvest)return stationStep(HARVEST_PLACING.approach,t,duration,{delay:0});
      const [distance,seconds]=kind.passage,p=plannedPassage(distance,t,seconds);return {offset:p.fraction*distance,gait:p.gait};
    };
    const t=u*Math.max(0,duration-h),a=at(t),b=at(t+h);
    assert.ok(Math.abs(b.offset-a.offset)<.02,`offset jumps ${Math.abs(b.offset-a.offset).toFixed(4)} m at ${t.toFixed(3)} s`);
    if(!a.gait&&!b.gait)assert.equal(b.offset,a.offset,'standing, he does not move');
    if(a.gait&&b.gait)for(const foot of ['Left','Right']){
      const p=a.gait.feet[foot],q=b.gait.feet[foot];
      if(p.lift<1e-6&&q.lift<1e-6)assert.ok(Math.abs(q.world-p.world)<5e-4,`${foot} planted foot slides ${Math.abs(q.world-p.world).toFixed(5)} m`);
    }
  },{runs:600});
});

// bug: MB-14, WALK-03 — breaking off the plant visit on the way to the shelf (or during the turn)
// snapped Milo to the shelf, because the visit clock jumped. For any moment of the visit at which
// an order arrives: the offset does not change at that instant, he then only walks back (no tick
// forwards, none over 3 cm), ends in the aisle, and nothing is harvested.
test('bug: MB-14, WALK-03 — work at the shelf broken off at any moment turns back from where he is and harvests nothing',()=>{
  const wrap=stationWrap('plant');
  forAll(gen.record({at:gen.float(0,wrap.lead+9+wrap.tail),order:gen.pick(['lounge','console','hydro','gym'])}),({at,order})=>{
    const care=new Supplies(),actor=new CrewMotion({floor:2,x:385});care.supplies.food=0;
    const brain=new CabinBrain({obsUI:{hideWant(){},plantResult(){}}},actor,{care,random:()=>.8});
    brain.plants.update(1000);brain._go(getStation('plant'));actor.update(.1);
    for(let t=0;t<at&&brain.state==='performing';t+=1/60)brain.update(Math.min(1/60,at-t));
    if(brain.state!=='performing')return;
    const offset=()=>stationVisit('plant',brain.curDurSec-brain.performT,brain.curDurSec).offset,before=offset();
    brain._go(getStation(order));
    assert.ok(Math.abs(offset()-before)<1e-9,`the order moved him ${Math.abs(offset()-before).toFixed(3)} m`);
    let last=before;
    for(let i=0;i<600&&brain.state==='performing';i++){brain.update(1/60);const now=offset();assert.ok(now<=last+1e-9&&last-now<.03,'walks back, in step');last=now;}
    assert.notEqual(brain.state,'performing');assert.ok(last<1e-9,'back in the aisle');
    assert.equal(care.supplies.food,0,'nothing harvested');assert.equal(brain.plants.ready,3);
  },{runs:60});
});

// bug: MB-11, SEAM-04 — the toilet and shower passages covered 3.58 m in 2.8 s (1.9 m/s peaks)
// with four pose pops. The passage takes at least as long as walking it at the cabin walk speed,
// and for any frame timing and any moment an exit is requested the root moves in depth at most
// 5 % faster than a free planned walk of that distance ever does (its own peak within a step),
// and the passage walk stands at both ends.
test('bug: MB-11, SEAM-04 — bathroom passages are walked at walking pace, from standing to standing',()=>{
  const free=planMiloWalk(BATHROOM_PASSAGE.distance,WALK);let top=0;
  for(let t=0;t<free.duration;t+=1/240)top=Math.max(top,(miloWalkState(free,t+1/240).x-miloWalkState(free,t).x)*240);
  assert.ok(BATHROOM_PASSAGE.duration>=BATHROOM_PASSAGE.distance/WALK,`${BATHROOM_PASSAGE.distance.toFixed(2)} m in ${BATHROOM_PASSAGE.duration.toFixed(2)} s`);
  forAll(gen.record({frames:gen.array(gen.float(1/144,1/20),1,6),exitAt:gen.float(0,30),id:gen.pick(['toilet','shower'])}),({frames,exitAt,id})=>{
    const visit=new BathroomVisit(id);let t=0,i=0,last=visit.pose,phase=visit.phase;
    while(!visit.done&&t<120){
      const step=frames[i++%frames.length];if(t>=exitAt)visit.requestExit();
      visit.update(step);t+=step;const pose=visit.pose;
      if(!visit.done&&phase===visit.phase&&['enter','leave'].includes(phase))assert.ok(Math.abs(pose.depth-last.depth)/step<=top*1.05+1e-9,`${phase}: ${(Math.abs(pose.depth-last.depth)/step).toFixed(3)} m/s`);
      if(phase!==visit.phase&&['enter','leave'].includes(phase))assert.ok(!last.gait||last.gait.walk<.05,`${phase} ends in stride`);
      last=pose;phase=visit.phase;
    }
    assert.ok(visit.done);
  },{runs:80});
});

// bug: MB-15, SEAM-07 — the gym mount and dismount jumped the root 0.48 m and popped the arm across
// the aisle-to-machine frame change. For any moment an exit is requested and any frame step, the
// world positions of the head, both boots and both hands move at most 3.5 m/s (the 0.48 m jump
// was about 29 m/s; the quickest authored limb motion, the hand in the dismount, is below 3).
test('bug: MB-15, SEAM-07 — the gym visit keeps every limb continuous in the world across the root-frame change',()=>{
  const root=character(),nodes=()=>[root.userData.head,...root.userData.legs.map(r=>r.boot),...root.userData.arms.map(r=>r.hand)].map(n=>n.getWorldPosition(new Vector3()));
  const render=visit=>{root.position.set(0,0,visit.pose.depth);animateMilo(root,{action:'gym',moving:false,facing:1,time:0,dt:0,gymVisit:visit});root.updateMatrixWorld(true);return nodes();};
  forAll(gen.record({exitAt:gen.float(0,8),step:gen.float(1/90,1/40),yaw:gen.float(0,Math.PI)}),({exitAt,step,yaw})=>{
    const visit=new GymVisit();visit.startYaw=yaw;let t=0,last=render(visit),worst=0;
    while(visit.phase!=='done'&&t<30){
      if(t>=exitAt)visit.requestExit();visit.update(step);t+=step;
      if(visit.phase==='done')break;
      const now=render(visit);now.forEach((p,i)=>worst=Math.max(worst,p.distanceTo(last[i])/step));last=now;
    }
    assert.ok(worst<3.5,`a limb moves at ${worst.toFixed(2)} m/s`);
  },{runs:8});
});

// ---- the schedule
function conversation(){
  const actor=new CrewMotion({floor:1,x:loungeActorX(3)}),care=new Supplies();
  const brain=new CabinBrain({obsUI:{hideWant(){},openGame(){}}},actor,{care,random:()=>.8});
  brain.health.nextIncident=Infinity;brain.environment.nextFault=Infinity;
  const curtis=new CurtisRoutine({firstDelay:Infinity});curtis.active=true;
  curtis.position={x:CURTIS.seatX,y:3.392,z:.06};curtis.hold('relax',60);
  curtis.add('stand',{x:CURTIS.seatX,y:3.392,z:.43},2.2);curtis.walk(CURTIS.seatX,3.392,.78);
  brain.droidRoutine={visitor:curtis,reserveForCrew:()=>false};
  const tick=(dt=1/60)=>{curtis.update(dt,{actor,brain});actor.waitingForVisitor=curtis.blocksCrew(actor,dt);if(!actor.waitingForVisitor)actor.update(dt);brain.update(dt);};
  const until=(predicate,seconds=30)=>{for(let i=0;i<seconds*60&&!predicate();i++)tick();return predicate();};
  return {actor,brain,until};
}
// bug: MB-21 — when a shared conversation ended naturally with every need satisfied, _choose()
// picked nothing and Milo stood by the sofa for ever. For any need vector above the autonomous
// threshold and any exercise level that needs no workout: after the natural departure Milo is
// on his way somewhere at once.
test('bug: MB-21 — after a natural conversation departure, Milo always starts a new activity',()=>{
  forAll(gen.record({needs:gen.array(gen.float(66,100),6,6),exercise:gen.float(48,100)}),({needs,exercise})=>{
    const {actor,brain,until}=conversation();
    brain._go(getStation('lounge'));assert.ok(until(()=>brain.isSeatedInLounge()),'sits down beside Curtis');
    Object.keys(brain.needs).forEach((key,i)=>brain.needs[key]=needs[i]);brain.exercise=exercise;
    assert.ok(until(()=>Boolean(brain.loungeExit),40),'the conversation ends');
    assert.ok(until(()=>!brain.loungeExit,10),'he rises');
    assert.ok(brain.state!=='idle'||actor.busy||brain.want,`stands idle (${brain.state})`);
    assert.notEqual(brain.actStation,'lounge');
  },{runs:8});
});

// bug: MB-22 — rising from the sofa popped the wrist skin, and a sought or paused rise depended on
// the previously rendered arm pose. For any history of rendered rise ages (seeking back and forth,
// pausing) and any seated yaw and conversation state: the pose at an age equals a fresh render at
// that age, and rendering it twice changes nothing.
test('bug: MB-22 — the rise pose is a function of its age and starting state only',()=>{
  const live=character(),fresh=character();
  const render=(root,exit)=>{
    const pose=loungeWorldPose({loungeCompanion:{seatX:7.25},loungeExit:exit});root.position.set(pose.x,3.392,pose.z);
    animateMilo(root,{action:'lounge',moving:false,climbing:false,time:10+exit.age,actionTime:exit.conversation.age,leisure:'conversation',loungeExit:exit});
    root.updateMatrixWorld(true);
    return root.userData.arms.flatMap(rig=>[rig.arm,rig.elbow,rig.hand].map(j=>j.quaternion.clone()));
  };
  forAll(gen.record({history:gen.array(gen.float(0,4),1,6),age:gen.float(0,4),yaw:gen.float(-.6,.2),talk:gen.float(0,8),weight:gen.float(0,1)}),({history,age,yaw,talk,weight})=>{
    // (the cabin keeps one exit object through the rise and changes its age; a fresh figure is
    // given a copy of it, as a seek to that age would)
    const exit={age:0,companion:true,seatedYaw:yaw,conversation:{age:talk,weight}};
    for(const a of history){exit.age=a;render(live,exit);}
    exit.age=age;const a=render(live,exit),b=render(fresh,{...exit}),again=render(live,exit);
    a.forEach((q,i)=>{assert.ok(q.angleTo(b[i])<1e-6,'depends on what was rendered before');assert.ok(q.toArray().every((v,k)=>Math.abs(v-again[i].toArray()[k])<1e-12),'a paused rise drifts');});
  },{runs:25});
});

// bug: MB-23 — a suit-bay (outer hatch) leak sent Milo to the inner hatch, which never fixed it, and
// at the outer hatch the inner hatch's phases turned him and side-stepped. For any moment an exit
// is requested and any frame steps: the outer-hatch visit keeps him facing the door at the aisle
// depth with no turn and no walking; verification never completes while the pressure is unequal;
// and the brain sends a repair to the fault's service station whatever station was asked for.
test('bug: MB-23 — outer-hatch repairs stay at the door, verify only when equalised, and go to the faulty hatch',()=>{
  const total=Object.values(OUTER_HATCH_REPAIR_PHASES).reduce((a,b)=>a+b,0);
  forAll(gen.record({exitAt:gen.float(0,total+2),step:gen.float(1/120,1/15),equalAt:gen.float(0,total*1.5),asked:gen.pick(['eva','airlock','console'])}),({exitAt,step,equalAt,asked})=>{
    const visit=new HatchRepairVisit(1,{hatch:'outer'});visit.startYaw=Math.PI/2;let t=0;
    while(!visit.done&&t<total*3){
      if(t>=exitAt)visit.requestExit();
      const pose=visit.pose;
      assert.equal(pose.depth,CABIN_AISLE.crewZ);assert.equal(pose.yaw,Math.PI/2);assert.equal(pose.turn,null);assert.equal(pose.moving,false);
      const before=visit.repaired;visit.update(step,{canVerify:t>=equalAt});t+=step;
      if(visit.repaired&&!before)assert.ok(t>=equalAt,'verified before the pressure was equal');
    }
    assert.ok(visit.done,'the visit ends');
    const actor=new CrewMotion({floor:EVA_PASSAGE.floor,x:990});
    const brain=new CabinBrain({time:{delayedCall(){}},obsUI:{hideWant(){}}},actor,{care:new Supplies(),random:()=>.5});
    brain.environment.triggerFault();brain._go(getStation(asked));
    if(asked!=='console')assert.equal(brain.cur.id,brain.environment.fault.serviceStation);
    brain.chooseHatchRepair();assert.equal(brain.cur.id,brain.environment.fault.serviceStation);
  },{runs:60});
});

// bug: MB-37 — orders given while the cabin was dark in the opening standby woke or moved the
// sleepers. For any sequence of orders at any times before the release: Milo stays asleep in the
// bunk, does not walk, and his needs do not run down; after the release the latest order is the
// one carried out.
test('bug: MB-37 — orders during the opening standby wait for the release, and the latest one is carried out',()=>{
  const orders=['hydro','galley','console','gym','plant','lounge','smoking'];
  forAll(gen.array(gen.record({at:gen.float(0,60),to:gen.pick(orders)}),1,4),list=>{
    const actor=new CrewMotion(),care=new Supplies(),cat=new CatRoutine(care,{random:()=>.5});
    const brain=new CabinBrain({obsUI:{hideWant(){}}},actor,{care,random:()=>.5});brain.catRoutine=cat;
    brain.health.nextIncident=Infinity;brain.environment.nextFault=Infinity;
    brain.beginWakeUp({waitForActivation:true});const needs={...brain.needs};
    const sorted=[...list].sort((a,b)=>a.at-b.at);let t=0;
    for(const order of sorted){brain.update(order.at-t);cat.update(order.at-t,actor);t=order.at;brain._go(getStation(order.to));}
    brain.update(60-t+1);cat.update(60-t+1,actor);
    assert.equal(brain.bunkVisit?.phase,'sleeping');assert.equal(brain.bunkVisit.exitRequested,false);assert.equal(actor.busy,false);
    for(const key of Object.keys(needs))assert.ok(brain.needs[key]>=needs[key]-1e-9,`${key} ran down in standby`);
    brain.releaseOpeningSleep();
    for(let i=0;i<1800&&brain.bunkVisit;i++){cat.update(1/60,actor);brain.update(1/60);}
    assert.equal(brain.actStation,sorted.at(-1).to,'the latest order');
  },{runs:40});
});

// bug: STAIR-18 — while Milo smoked at the ashtray ledge, the traffic placed him at the aisle depth,
// so the robot and the cat stood waiting 0.9 m from him and Curtis judged trip starts crowded.
// For any moment of a smoking visit (with an exit requested at any moment), the body the stairs'
// traffic sees with the page's own crewDepth (read from main.js) is at the depth the pose puts
// him, within 5 cm.
test('bug: STAIR-18 — the traffic sees a smoking Milo where his pose puts him',async()=>{
  const main=await readFile(new URL('../src/obs/main.js',import.meta.url),'utf8');
  const source=main.match(/const crewDepth=(a=>[^;]+);/)?.[1];assert.ok(source,'main.js defines crewDepth');
  const crewDepthFor=new Function('brain','worldActor',`return ${source};`);
  forAll(gen.record({at:gen.float(0,SMOKING_SECONDS+2),exitAt:gen.float(0,SMOKING_SECONDS+2)}),({at,exitAt})=>{
    const actor=new CrewMotion({floor:getStation('smoking').floor,x:getStation('smoking').x}),brain={smokingVisit:new SmokingVisit()};
    const bodies=cabinBodies({actor,crewDepth:crewDepthFor(brain,worldActor)});
    for(let t=0;t<at&&!brain.smokingVisit.done;t+=1/30){if(t>=exitAt)brain.smokingVisit.requestExit();brain.smokingVisit.update(1/30);}
    const milo=bodies()[0];assert.ok(Math.abs(milo.z-brain.smokingVisit.pose.depth)<.05,`traffic z ${milo.z.toFixed(3)} against the pose's ${brain.smokingVisit.pose.depth.toFixed(3)}`);
  },{runs:120});
});
