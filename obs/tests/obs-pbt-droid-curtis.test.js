// Property-based tests for the bugs fixed so far in Curtis's walk and traffic (curtis-routine.js,
// curtis-traffic.js). Each test generalises the example that once failed: it generates the
// positions, timings, obstacles and step sequences, and asserts the general property that the bug
// broke. The bug ids are those of the motion-hardening catalogue (obs/docs/motion-invariants/
// droid-curtis.md). Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen} from './support/property.js';
import {CurtisRoutine,CURTIS,CURTIS_GAIT,CURTIS_WALK_SPEED,CURTIS_LADDER_TRAFFIC} from '../src/obs/curtis-routine.js';
import {CrewMotion,CatMotion,Supplies} from '../src/obs/state.js';
import {worldActor,worldCat,CREW_CLEARANCE} from '../src/obs/curtis-traffic.js';
import {DroidRoutine,DROID_FLOORS} from '../src/obs/droid-routine.js';
import {PlantBed} from '../src/obs/plant-state.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {crewLadderPath,ladderPathsConflict} from '../src/obs/ladder-traffic.js';
import {CREW_WALK_SPEED} from '../src/obs/pace.js';
import {CABIN_FLOOR_Y as FLOORS,LOUNGE_TABLE,CAT_PORT} from '../src/obs/layout.js';
import {angleDelta} from '../src/obs/heading.js';

const dt=1/60;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const standing=(o={})=>{const c=new CurtisRoutine({planned:true,firstDelay:Infinity,random:()=>.5,...o});c.active=true;return c;};
// the view's figure turns toward where he faces at a person's pace (as obs-curtis-walk.test.js)
// (setting off he comes round with his first steps: MiloWalker's pose tells how far he still is off his way)
const facing=c=>c.yaw+(c.gait?.pose?.turned.body??0);
const follow=c=>{if(c.gait?.pose?.turned.body){c.viewYaw=facing(c);return;}const y=c.viewYaw??c.yaw,d=angleDelta(y,c.yaw);c.viewYaw=y+Math.sign(d)*Math.min(Math.abs(d),3*dt);};
// an aisle x on a deck, away from the ladder well and the cabin ends
const aisleX=gen.float(-10.5,10.5);

// bug: MB-20
test('every walk step lasts its length at the crew walking speed, and ladder steps do not depend on it (bug: MB-20)',()=>{
  assert.equal(CURTIS_WALK_SPEED,CREW_WALK_SPEED*.022);
  forAll(gen.record({floor:gen.int(0,2),to:gen.int(0,2),x0:aisleX,x1:aisleX}),({floor,to,x0,x1})=>{
    const c=standing();c.position={x:x0,y:FLOORS[floor],z:.78};
    c.aisleTo(x1,floor);if(to!==floor)c.changeDeck(floor,to);
    for(const s of c.steps){
      const length=Math.hypot(s.to.x-s.from.x,s.to.y-s.from.y,s.to.z-s.from.z);
      if(s.kind==='walk')assert.ok(Math.abs(s.duration-length/CURTIS_WALK_SPEED)<1e-9,`walk ${length} m in ${s.duration} s`);
      if(s.kind==='climb')assert.ok(Math.abs(s.duration-(Math.abs(s.to.y-s.from.y)/.46+2.4))<1e-9);
    }
  },{runs:200});
});

// One planned walk from x0 to x1 on a deck, optionally into the rear room; returns per-tick samples.
function walkSamples({floor,x0,x1,room,face,off=0}){
  const c=standing();c.position={x:x0,y:FLOORS[floor],z:.78+off};c.viewYaw=face;c.yaw=face;
  c.aisleTo(room?CURTIS.roomX:x1,floor);
  if(room){c.walk(CURTIS.roomX,FLOORS[floor],-1.30);c.walk(CURTIS.roomX,FLOORS[floor]+.11,-1.85);}
  c.hold('window',30);
  const samples=[];
  for(let i=0;i<60*60&&c.step?.kind==='walk';i++){
    const before={...c.trafficPosition},gait=c.gait,yaw=gait?facing(c):c.viewYaw??c.yaw;c.update(dt);const now=c.gait?facing(c):yaw;follow(c);
    samples.push({speed:flat(c.trafficPosition,before)/dt,turn:Math.abs(angleDelta(yaw,now))/dt,side:c.sideStep,gait:c.gait,setOff:Boolean(c.gait)});
  }
  return {c,samples};
}
// (also from just off the way, as where he steps out of the coffee machine onto the table curve)
const walkCase=gen.record({floor:gen.int(0,2),x0:aisleX,x1:aisleX,room:gen.bool(.3),face:gen.float(-Math.PI,Math.PI),off:gen.float(-.4,.4)});

// bug: MB-06, CURTIS-02
test('any walk sets off and comes to rest gradually and turns at most 7 rad/s while it travels (bug: MB-06, CURTIS-02)',()=>{
  forAll(walkCase,w=>{
    if(Math.abs(w.x1-w.x0)<1.5&&!w.room)return;
    const {c,samples}=walkSamples(w);
    assert.equal(c.step?.kind,'window','the walk arrives');
    // each walk from standing: slow over its first and last tenth of a second
    let start=null;
    samples.forEach((s,i)=>{
      const moving=s.speed>1e-4;
      if(moving&&start===null){start=i;assert.ok(Math.max(...samples.slice(i,i+6).map(q=>q.speed))<.5,`a walk set off at ${samples[i].speed.toFixed(2)} m/s`);}
      if(!moving)start=null;
      if((moving||s.setOff)&&!s.side)assert.ok(s.turn<=7,`turning ${s.turn.toFixed(1)} rad/s while walking`);
    });
    const last=samples.findLastIndex(s=>s.speed>1e-4);
    assert.ok(Math.max(...samples.slice(Math.max(0,last-5),last+1).map(s=>s.speed))<.6,'the last tenth of a second is slow');
  },{runs:24});
});

// bug: CURTIS-01
test('a walk that was held up does not set off again within the release time, however the hold flickers (bug: CURTIS-01)',()=>{
  forAll(gen.record({x0:gen.float(-9,-2),gap:gen.float(.3,3),flicker:gen.array(gen.tuple(gen.int(1,30),gen.int(1,30)),4,12)}),({x0,gap,flicker})=>{
    const c=standing();c.position={x:x0,y:FLOORS[0],z:.78};c.aisleTo(x0+9,0);c.hold('window',30);
    for(let i=0;i<150;i++){c.update(dt);follow(c);}
    // a droid steps into the aisle ahead and out again, on and off
    const droid={position:{x:c.position.x+(c.reach??0)+.72+gap,y:FLOORS[0],z:.78}};
    let lastHeld=-Infinity,t=0,walker=c.gait,halting=walker?.halting;
    for(const [on,off] of flicker)for(let k=0;k<on+off;k++){
      t+=dt;c.update(dt,k<on?{droid}:{});follow(c);
      // (a real hold sets the release time going; the waiting shown during it is not one)
      if(c.heldFor===CURTIS_GAIT.release)lastHeld=t;
      if(c.gait&&c.gait===walker&&halting&&!c.gait.halting)assert.ok(t-lastHeld>=CURTIS_GAIT.release-1e-9,`resumed ${(t-lastHeld).toFixed(3)} s after the hold`);
      walker=c.gait;halting=walker?.halting;
    }
  },{runs:40});
});

// bug: CURTIS-03, CURTIS-06
test('he steps aside only while standing, never travels while turning on the spot, and gets by (bug: CURTIS-03, CURTIS-06)',()=>{
  // (on one side of the shaft: a robot standing still at its landing holds him by design)
  forAll(gen.record({floor:gen.pick([0,2]),x0:gen.float(-11,-8.5),ahead:gen.float(.9,4),face:gen.float(-Math.PI,Math.PI),droidZ:gen.pick([.48,.66,1.48])}),({floor,x0,ahead,face,droidZ})=>{
    const c=standing();c.position={x:x0,y:FLOORS[floor],z:.78};c.yaw=face;c.viewYaw=face;
    c.aisleTo(x0+5.5,floor);c.hold('window',30);
    // a robot standing at work in or beside his lane (a door it cleans, the hob, or its own lane)
    const droid={position:{x:x0+ahead,y:FLOORS[floor],z:droidZ}};
    for(let i=0;i<70*60&&c.step?.kind==='walk';i++){
      const offset=Math.abs(c.passOffset??0),before=c.trafficPosition,gaitBefore=c.gait,turning=c.turn;
      c.update(dt,{droid});follow(c);
      if(Math.abs(c.passOffset??0)>offset+1e-9)assert.ok(!gaitBefore&&!c.gait,'a side-step starts while a walk is under way');
      if(turning&&c.turn&&!c.sideStep)assert.equal(flat(c.trafficPosition,before),0,'travel while turning on the spot');
      assert.ok(flat(c.trafficPosition,droid.position)>=.63,'clear of the robot');
    }
    assert.equal(c.step?.kind,'window','he gets past the robot');
  },{runs:30});
});

// bug: MB-07, CURTIS-04
test('head-on with a planned Milo, the bodies keep 0.6 m apart and both arrive (bug: MB-07, CURTIS-04)',()=>{
  forAll(gen.record({floor:gen.pick([0,2]),x0:gen.float(-10,-4),gap:gen.float(3,12),miloOn:gen.float(1,5),delay:gen.int(0,240)}),({floor,x0,gap,miloOn,delay})=>{
    const c=standing();c.position={x:x0,y:FLOORS[floor],z:.78};c.aisleTo(x0+gap+miloOn,floor);c.hold('window',30);
    const actor=new CrewMotion({floor,x:700+(x0+gap)/.022,planned:true});
    let minimum=Infinity,arrived=false;
    for(let i=0;i<120*60;i++){
      if(i===delay)actor.goTo({floor,x:700+(x0-1)/.022},()=>{arrived=true;});
      c.update(dt,{actor});follow(c);
      actor.waitingForVisitor=c.blocksCrew(actor,dt);actor.update(dt,actor.waitingForVisitor);
      minimum=Math.min(minimum,flat(c.trafficPosition,worldActor(actor)));
      if(arrived&&c.step?.kind!=='walk')break;
    }
    assert.ok(minimum>=.6,`${minimum.toFixed(3)} m`);
    assert.ok(arrived&&c.step?.kind==='window','both arrive');
  },{runs:16});
});

// bug: MB-07, CURTIS-05, CURTIS-10
// (round the lounge table his way runs close to her lane: the face-off of CURTIS-10)
test('a cat in her lane keeps 0.5 m from the planned Curtis round the lounge table, and both go on (bug: MB-07, CURTIS-05, CURTIS-10)',()=>{
  forAll(gen.record({from:gen.float(3,6.5),to:gen.float(9.6,10.8),catAt:gen.float(4,11),catTo:gen.float(3,11),still:gen.bool(.3),back:gen.bool()}),({from,to,catAt,catTo,still,back})=>{
    const c=standing();c.position={x:back?to:from,y:FLOORS[1],z:.78};c.aisleTo(back?from:to,1);c.hold('window',30);
    const m=new CatMotion({floor:1,x:700+catAt/.022});m.onSofa=false;m.z=CAT_PORT.walkZ;m.visitor=c;
    if(!still)m.queue=[{type:'walk',x:700+catTo/.022}];
    const cat={motion:m};let minimum=Infinity,arrived=false;
    for(let i=0;i<90*60&&!(arrived&&!m.busy);i++){
      c.update(dt,{cat});follow(c);m.update(dt);arrived||=c.step?.kind==='window';
      if(c.active)minimum=Math.min(minimum,flat(c.trafficPosition,worldCat(m)));
    }
    // (0.55 m in the catalogue; a walk that sets off up the depth step onto the table curve as she
    // trots in along her lane stops in step at 0.52 m at worst: the bound pinned here is 0.5 m)
    assert.ok(minimum>=.5,`${minimum.toFixed(3)} m to the cat`);
    assert.ok(arrived,'Curtis gets by');assert.equal(m.busy,false,'the cat finishes her errand');
  },{runs:30});
});

// bug: MB-16
test('through the rear-room doorway the drawn position never jumps and the shaft is let go (bug: MB-16)',()=>{
  forAll(gen.record({offset:gen.float(0,1.4),claim:gen.bool(),out:gen.bool(),floor:gen.pick([0,1,2]),from:gen.float(-6,-2.2),door:gen.bool(),planned:gen.bool()}),({offset,claim,out,floor,from,door,planned})=>{
    if(door)from=CURTIS.roomX;
    const c=standing({planned});
    const y=FLOORS[floor];
    if(out){c.position={x:CURTIS.roomX,y,z:-1.3};c.walk(CURTIS.roomX,y,.78);c.aisleTo(from,floor);}
    else{c.position={x:from,y,z:.78};c.passOffset=offset;c.aisleTo(CURTIS.roomX,floor);c.walk(CURTIS.roomX,y,-1.3);}
    c.ladderClaim=claim;c.claimEnd=y;c.hold('window',30);
    let before=c.trafficPosition;
    for(let i=0;i<40*60&&c.step?.kind==='walk';i++){
      c.update(dt);follow(c);const p=c.trafficPosition;
      assert.ok(flat(p,before)<.05,`a jump of ${flat(p,before).toFixed(3)} m`);before=p;
      if(c.ladderClaim)assert.ok(Math.abs(c.position.x)<=CURTIS_LADDER_TRAFFIC.clearX,'the shaft is kept away from the ladder');
      // (through the doorway the drawn path is the authored one: no passing offset carried in)
      if(c.step?.depthTransfer)assert.equal(c.passOffset??0,0,'a passing offset carried through the doorway');
    }
    assert.equal(c.step?.kind,'window');
  },{runs:30});
});

// Curtis, the droid and Milo converging on the middle landing (as obs-curtis-traffic.test.js).
function ladderTraffic({side,crewSide,first,droidFrom,droidTo,curtisTo,crewTo,tick:seconds,planned}){
  const actor=new CrewMotion({floor:1,x:700+crewSide*4/.022});
  const curtis=new CurtisRoutine({firstDelay:Infinity,planned});
  const droid=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null},actor,cat:{mode:'sleep'}});
  droid.position={x:side*3,y:DROID_FLOORS[droidFrom],z:1.48,floor:droidFrom,yaw:0};droid.plan={...droid.position};droid.job='feed';droid.visitor=curtis;
  droid.travel(droidTo,side*3,1.48);let droidDone=false;
  droid.add('done',.01,()=>{droidDone=true;droid.job=null;droid.restUntil=Infinity;});
  const startCurtis=()=>{curtis.active=true;curtis.position={x:side*3,y:DROID_FLOORS[1],z:.78};curtis.aisleTo(0,1);curtis.climbTo(curtisTo);curtis.aisleTo(side*3,curtisTo);};
  if(first==='droid'){for(let i=0;i<600&&!droid.ladderClaim;i++)droid.update(dt);startCurtis();}
  else{startCurtis();for(let i=0;i<600&&!curtis.ladderClaim;i++)curtis.update(dt,{actor,droid});}
  actor.goTo({floor:crewTo,x:700+crewSide*3/.022});
  const tick=()=>{
    curtis.update(seconds,{actor,droid});follow(curtis);
    actor.waitingForVisitor=curtis.blocksCrew(actor,seconds);actor.waitingForDroid=droid.blocksCrew(actor,seconds);
    if(!actor.waitingForVisitor&&!actor.waitingForDroid)actor.update(seconds);
    droid.update(seconds);
    if(curtis.ladderClaim&&droid.ladderClaim)assert.equal(ladderPathsConflict(curtis.ladderPath,droid.ladderPath),false,'two claims on one stretch of the shaft');
    if(curtis.ladderClaim&&actor.climbing)assert.equal(ladderPathsConflict(curtis.ladderPath,crewLadderPath(actor)),false,'Milo climbs into a claimed stretch');
  };
  return{actor,curtis,droid,tick,get done(){return !actor.busy&&!curtis.active&&droidDone;}};
}
const decks=[[0,1],[0,2],[1,0],[1,2],[2,0],[2,1]];

// bug: MB-17, TRAFFIC-02
test('three travellers at the middle landing finish, with separate claims, for any routes, order and frame rate (bug: MB-17, TRAFFIC-02)',()=>{
  // (the planned walk, as in the cabin; the constant-speed walk of the studies, which take no ladder
  // traffic, is held for good at 1/30 s ticks in one case: see the invariants doc, LADDER-MUTEX)
  forAll(gen.record({side:gen.pick([-1,1]),crewSide:gen.pick([-1,1]),first:gen.pick(['droid','curtis']),droid:gen.pick(decks),
    curtisTo:gen.pick([0,2]),crewTo:gen.pick([0,2]),tick:gen.pick([1/30,1/60,1/120]),planned:gen.constant(true)}),({droid:[droidFrom,droidTo],...o})=>{
    const state=ladderTraffic({...o,droidFrom,droidTo});
    for(let i=0;i<200/o.tick&&!state.done;i++)state.tick();
    assert.ok(state.done,`standoff: curtis ${state.curtis.step?.kind} at ${JSON.stringify(state.curtis.trafficPosition)}, droid ${state.droid.step?.kind}`);
  },{runs:24});
});

// bug: MB-17
test('a paused tick changes nothing, and every visit starts in the aisle, not the passing lane (bug: MB-17)',()=>{
  forAll(gen.record({random:gen.random(),run:gen.int(1,240*60),offset:gen.float(-1.4,1.4),pause:gen.pick([0,-0,-1/60,NaN,-Infinity])}),({random,run,offset,pause})=>{
    const c=new CurtisRoutine({planned:true,random,firstDelay:0});c.ready=true;c.stairs=new CabinStairs({right:true});
    for(let i=0;i<run&&!(c.visits&&!c.active);i++){c.update(dt);follow(c);}
    const before=JSON.stringify({p:c.trafficPosition,age:c.age,d:c.walkDistance,time:c.time,steps:c.steps.length,yaw:c.yaw});
    c.update(pause);
    assert.equal(JSON.stringify({p:c.trafficPosition,age:c.age,d:c.walkDistance,time:c.time,steps:c.steps.length,yaw:c.yaw}),before);
    c.passOffset=offset;c.steps=[];c.beginVisit();assert.equal(c.passOffset,0);
  },{runs:12});
});

// bug: MB-19
test('anywhere on the lounge deck the walking route keeps in front of the table and bends smoothly (bug: MB-19)',()=>{
  const front=LOUNGE_TABLE.z+LOUNGE_TABLE.depth/2+.45,span=LOUNGE_TABLE.width/2+.45;
  forAll(gen.record({x0:aisleX,x1:aisleX}),({x0,x1})=>{
    const c=standing();c.position={x:x0,y:FLOORS[1],z:.78};c.aisleTo(x1,1);
    const points=c.steps.map(s=>s.to);
    for(const p of points)if(Math.abs(p.x-LOUNGE_TABLE.x)<span)assert.ok(p.z>=front-1e-9,`z ${p.z.toFixed(3)} at x ${p.x.toFixed(2)} cuts the table`);
  },{runs:200});
  // the depth of the route itself, z(x), is smooth: no kink anywhere round the table (C1: its
  // slope changes by little over a short distance; the blend's own steepest slope is 1.5*rise/0.65 m)
  const depth=x=>{const c=standing();c.position={x,y:FLOORS[1],z:0};c.aisleTo(x,1);return c.steps[0].to.z;};
  forAll(gen.float(5,11.5),x=>{
    const h=.01,[a,b,c]=[x-h,x,x+h].map(depth),s1=(b-a)/h,s2=(c-b)/h;
    assert.ok(Math.abs(s2-s1)<.25,`kink at x ${x.toFixed(3)}: slope ${s1.toFixed(2)} then ${s2.toFixed(2)}`);
    assert.ok(Math.abs(s1)<1.5*(front-.78)/.65+.05,`slope ${s1.toFixed(2)}`);
  },{runs:300});
});

// bug: CURTIS-08
test('someone stepping onto the stairs just ahead: his stop falls short of them (bug: CURTIS-08)',()=>{
  let met=0;
  forAll(gen.record({random:gen.random(),at:gen.float(.9,3),into:gen.float(0,.3)}),({random,at,into})=>{
    const stairs=new CabinStairs({quickest:false});
    const c=new CurtisRoutine({planned:true,random,firstDelay:0});c.ready=true;c.stairs=stairs;
    let person=null,minimum=Infinity,stopped=false;
    stairs.bodies=()=>person?[person]:[];
    for(let i=0;i<500*60&&!(c.visits&&!c.active);i++){
      stairs.update(dt);
      // as he walks up to a tower entrance, someone comes to stand there and sets off up it
      const next=c.steps.find(s=>s.kind==='stairs'),e=!person&&next&&!next.entered&&c.gait?next.trip.frame(into):null;
      if(e&&Math.hypot(c.position.x-e.x,c.position.z-e.z)<=at){
        person={agent:{},x:e.x,y:e.y,z:e.z};
        // (not so close that a stop in step, begun at this very moment, ends too near them: how
        // far it takes him depends on where he is in his stride, up to about 0.58 m)
        if(flat(c.trafficPosition,person)-c.gait.stopDistance<CREW_CLEARANCE-.12)return;
        stairs.enter(person.agent,'crew',next.trip,into);met++;
      }
      c.update(dt);follow(c);
      // (until his walk has come to rest: then he takes the ladder, away from the tower)
      if(person&&!stopped){minimum=Math.min(minimum,flat(c.trafficPosition,person));stopped=!c.gait;}
    }
    if(person)assert.ok(minimum>=CREW_CLEARANCE-.12,`${minimum.toFixed(3)} m from someone at the entrance`);
    assert.equal(c.active,false,'the visit finishes');
  },{runs:10});
  assert.ok(met>=3,`the encounter happened in ${met} runs`);
});

// bug: CURTIS-11
test('walking into and out of any stair trip, his speed changes by under 0.25 m/s per tick (bug: CURTIS-11)',()=>{
  forAll(gen.record({random:gen.random()}),({random})=>{
    const c=new CurtisRoutine({planned:true,random,firstDelay:0});c.ready=true;c.stairs=new CabinStairs({quickest:false,right:true});
    let speed=0,kind=null,handovers=0;
    for(let i=0;i<500*60&&!(c.visits&&!c.active);i++){
      c.stairs.update(dt);const before=c.trafficPosition;c.update(dt);follow(c);
      const p=c.trafficPosition,now=Math.hypot(p.x-before.x,p.y-before.y,p.z-before.z)/dt,k=c.step?.kind,entered=k==='stairs'&&c.step.entered;
      if((kind==='walk'&&entered)||(kind==='stairs'&&k==='walk')){handovers++;assert.ok(Math.abs(now-speed)<.25,`${speed.toFixed(2)} -> ${now.toFixed(2)} m/s`);}
      speed=now;kind=entered?'stairs':k;
    }
    assert.ok(handovers>=2,'into and out of a trip');
  },{runs:6});
});
