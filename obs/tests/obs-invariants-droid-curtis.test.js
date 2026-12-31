// Invariants of the droid and Curtis (droid-routine.js, droid-turn.js, curtis-routine.js,
// curtis-traffic.js, curtis-coffee.js, sound-events.js). Each test names its invariant id; the
// status of each (proved, exhaustive, property-tested, counterexample fixed or accepted) and the
// written proofs are in obs/docs/motion-invariants/droid-curtis.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {forAll,gen} from './support/property.js';
import {CurtisRoutine,CURTIS,CURTIS_GAIT,CURTIS_LADDER_TRAFFIC,stepStart} from '../src/obs/curtis-routine.js';
import {DroidRoutine,DROID_FLOORS,DROID_LANE,DROID_HOME} from '../src/obs/droid-routine.js';
import {planDroidTurn,sampleDroidTurn} from '../src/obs/droid-turn.js';
import {curtisCoffeePose,CURTIS_COFFEE} from '../src/obs/curtis-coffee.js';
import {CrewMotion,Supplies} from '../src/obs/state.js';
import {PlantBed} from '../src/obs/plant-state.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {angleDelta} from '../src/obs/heading.js';
import {CABIN_FLOOR_Y as FLOORS,CABIN_AISLE} from '../src/obs/layout.js';
import {LADDER_ENTRY,DROID_LADDER_LANDING} from '../src/obs/pace.js';

const dt=1/60;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const follow=c=>{const y=c.viewYaw??c.yaw,d=angleDelta(y,c.yaw);c.viewYaw=y+Math.sign(d)*Math.min(Math.abs(d),3*dt);};
const brain=()=>({plants:new PlantBed(),actStation:null});

// A planned visit with random holds: a droid that steps into the aisle ahead of him now and then.
// flicker: [seconds clear, seconds blocked] in turn
function visit({random,stairs,flicker,each}){
  const c=new CurtisRoutine({planned:true,random,firstDelay:0});c.ready=true;c.stairs=stairs;
  let droid=null,k=0,next=flicker.length?Math.round(flicker[0][0]*60):Infinity;
  for(let i=0;i<700*60&&!(c.visits&&!c.active);i++){
    stairs?.update(dt);
    if(i>=next){const [clear,blocked]=flicker[k%flicker.length];droid=droid?null:c.active&&c.step?.kind==='walk'?{position:{...c.ahead(c.reach+.9)}}:null;next=i+Math.round((droid?blocked:clear)*60);if(!droid)k++;}
    const before={p:c.trafficPosition,kind:c.step?.kind,steps:c.steps.length};c.update(dt,droid?{droid}:{});follow(c);
    each(c,before);
  }
  return c;
}
const visitCase=gen.record({random:gen.random(),stairs:gen.pick(['none','quickest','stairs']),flicker:gen.array(gen.tuple(gen.float(3,30),gen.float(.2,4)),0,6)});
const stairsFor=mode=>mode==='none'?null:new CabinStairs({right:true,quickest:mode==='quickest'});

// CUR-STOP-BOUND, CUR-STEP-CHAIN, CUR-PASSZ, CUR-CONT
test('CUR-STOP-BOUND, CUR-STEP-CHAIN, CUR-PASSZ, CUR-CONT: over whole visits with holds, stops are short, the schedule chains, the side-step stays in its lane and the body never jumps',()=>{
  forAll(visitCase,({random,stairs,flicker})=>{
    let stops=0;
    const c=visit({random,stairs:stairsFor(stairs),flicker,each:(c,before)=>{
      const s=c.step,p=c.trafficPosition;
      // CUR-STOP-BOUND: a stopping walk is at most a stride's stop (MiloWalker never needs 1 m)
      for(const q of c.steps)if(q.stopping){const l=Math.hypot(q.to.x-q.from.x,q.to.z-q.from.z);assert.ok(l<1,`a stopping walk of ${l.toFixed(2)} m`);}
      if(s?.stopping&&s!==before.stop)stops++;
      // ... so he stays on the deck (outside the rear room, whose floor runs back to roomZ)
      if(c.active&&s?.kind==='walk'&&Math.abs(c.position.x-CURTIS.roomX)>.3)assert.ok(p.z<=CABIN_AISLE.deckFront&&p.z>=CABIN_AISLE.deckBack-.01,`off the deck at z ${p.z.toFixed(2)}`);
      // CUR-STEP-CHAIN: each step starts where the one before ends, but after a stopping walk
      for(let i=0;i+1<c.steps.length;i++){const a=c.steps[i],b=c.steps[i+1];if(!a.stopping&&b.from&&a.to)assert.ok(Math.hypot(a.to.x-b.from.x,a.to.y-b.from.y,a.to.z-b.from.z)<1e-6,`steps ${i}/${i+1} (${a.kind}, ${b.kind}) do not chain`);}
      // CUR-PASSZ
      assert.ok(p.z<=CURTIS_LADDER_TRAFFIC.passZ+1e-9,`side-step out to z ${p.z.toFixed(3)}`);
      // CUR-CONT: outside the ladder and the seat the drawn body moves at most 4 cm in a tick
      if(!['climb','sit','relax','stand'].includes(before.kind)&&!['climb','sit','relax','stand'].includes(s?.kind)&&c.active)
        assert.ok(Math.hypot(p.x-before.p.x,p.y-before.p.y,p.z-before.p.z)<.04,`a jump of ${Math.hypot(p.x-before.p.x,p.y-before.p.y,p.z-before.p.z).toFixed(3)} m (${before.kind} > ${s?.kind})`);
    }});
    assert.equal(c.active,false,'CUR-LIVENESS-VISIT: the visit finishes');
  },{runs:10});
});

// CUR-STOP-BOUND (the counterexample), CUR-STEP-CHAIN
test('CUR-STOP-BOUND, CUR-STEP-CHAIN: from anywhere near the start of a step, however far off it, he walks it and the rest, staying on the deck',()=>{
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(-9,9),dz:gen.float(-.4,.4),len:gen.float(0,.4),to:gen.float(-10,10)}),({floor,x,dz,len,to})=>{
    const y=FLOORS[floor];
    const c=new CurtisRoutine({planned:true,random:()=>.5,firstDelay:Infinity});c.active=true;
    // (a short step whose start is off where he stands, as a stopping walk leaves it)
    c.position={x,y,z:.78+dz};c.steps=[{kind:'walk',from:{x,y,z:.78-len},to:{x,y,z:.78},duration:len/1.2+.01}];
    c.aisleTo(to,floor);c.hold('window',5);
    for(let i=0;i<60*40&&c.step?.kind==='walk';i++){
      c.update(dt);follow(c);
      assert.ok(c.position.z<=CABIN_AISLE.deckFront&&c.position.z>=-.5,`off the deck at z ${c.position.z.toFixed(2)}`);
    }
    assert.equal(c.step?.kind,'window','he gets there');
  },{runs:150});
  // the heading of a step is taken from where the walk reaches it
  forAll(gen.record({ax:gen.float(-1,1),az:gen.float(-1,1),bx:gen.float(-1,1),bz:gen.float(-1,1),u:gen.float(-.5,1.5),off:gen.float(0,.5)}),({ax,az,bx,bz,u,off})=>{
    const s={from:{x:ax,y:0,z:az},to:{x:bx,y:0,z:bz}},l=Math.hypot(bx-ax,bz-az);
    const on={x:ax+(bx-ax)*Math.max(0,Math.min(1,u)),y:0,z:az+(bz-az)*Math.max(0,Math.min(1,u))};
    assert.equal(stepStart(s,on),s.from,'on the step: its own start');
    const n=l>1e-6?{x:-(bz-az)/l,z:(bx-ax)/l}:{x:1,z:0},away={x:on.x+n.x*(off+.002),y:0,z:on.z+n.z*(off+.002)};
    assert.equal(stepStart(s,away),away,'off it: where he is');
  },{runs:300});
});

// CUR-STOP-BOUND (direct)
test('CUR-STOP-BOUND: a walk stopped at any moment adds a stopping walk no longer than it can stop in, and none before it has left the floor',()=>{
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(-9,-1),ticks:gen.int(1,150),face:gen.float(-Math.PI,Math.PI)}),({floor,x,ticks,face})=>{
    const c=new CurtisRoutine({planned:true,random:()=>.5,firstDelay:Infinity});c.active=true;
    c.position={x,y:FLOORS[floor],z:.78};c.yaw=face;c.aisleTo(x+8,floor);c.hold('window',5);
    for(let i=0;i<ticks;i++)c.update(dt);
    const walker=c.gait;if(!walker)return;
    const fresh=walker.plan.fromStanding&&walker.u-walker.plan.u0<.02,steps=c.steps.length;
    c.stopAhead();
    const stop=c.steps.find(q=>q.stopping);
    if(fresh)assert.equal(stop,undefined,'a walk not yet off the floor stops where it stands');
    if(stop)assert.ok(Math.hypot(stop.to.x-stop.from.x,stop.to.z-stop.from.z)<1,'a stop within a stride');
    assert.ok(c.steps.length<=steps+1);
  },{runs:300});
});

// CUR-PASSZ (direct)
test('CUR-PASSZ: with any side-step offset, walking on round the lounge table never takes him past the passing lane',()=>{
  forAll(gen.record({x0:gen.float(5,11),to:gen.float(2,11),offset:gen.float(0,1.4),planned:gen.bool()}),({x0,to,offset,planned})=>{
    const c=new CurtisRoutine({planned,random:()=>.5,firstDelay:Infinity});c.active=true;
    c.position={x:x0,y:FLOORS[1],z:0};c.aisleTo(x0,1);const z0=c.steps[0]?.to.z??.78;c.steps=[];
    c.position={x:x0,y:FLOORS[1],z:z0};c.passOffset=Math.min(offset,CURTIS_LADDER_TRAFFIC.passZ-z0);c.yaw=Math.sign(to-x0)*Math.PI/2;c.viewYaw=c.yaw;
    c.aisleTo(to,1);c.hold('window',1);
    for(let i=0;i<20*60&&c.active;i++){c.update(dt);follow(c);assert.ok(c.trafficPosition.z<=CURTIS_LADDER_TRAFFIC.passZ+1e-9,`z ${c.trafficPosition.z.toFixed(3)}`);}
  },{runs:200});
});

// CUR-MILO-LIVELOCK, CUR-MILO-CLEARANCE
test('CUR-MILO-LIVELOCK, CUR-MILO-CLEARANCE: stepping out from the sofa with Milo anywhere about its end, one of them moves on, and they stay 0.45 m apart',()=>{
  // (each goes on to a place clear of the other's: Milo standing for good in Curtis's way would hold him there)
  let checked=0;
  forAll(gen.record({mx:gen.float(3.5,9.5),to:gen.pick([1.5,11.5]),from:gen.float(.43,.75),far:gen.float(1,3.5),east:gen.bool(),late:gen.int(0,90)}),({mx,to,from,far,east,late})=>{
    const c=new CurtisRoutine({planned:true,random:()=>.5,firstDelay:Infinity});c.active=true;
    c.position={x:CURTIS.seatX,y:FLOORS[1],z:from};c.walk(CURTIS.seatX,FLOORS[1],.78);c.aisleTo(CURTIS.seatX+(east?far:-far),1);c.hold('window',30);
    const actor=new CrewMotion({floor:1,x:700+mx/.022,planned:true});
    let moved=0,last={c:c.trafficPosition,m:worldActor(actor)},minimum=Infinity,arrived=false;
    // (Milo starting within 1 m of the step's end is left out: standing there, the two can hold each
    // other for good, before this hardening as after; see the doc, CUR-LIVENESS-VISIT. The two-tick
    // cycle there is covered by the test above.)
    const start=flat(c.trafficPosition,worldActor(actor));if(flat(worldActor(actor),{x:CURTIS.seatX,z:.78})<1)return;
    // (nor head-on on the lounge-table curve, Curtis walking into it as Milo comes out of it: they
    // hold each other there for good, before this hardening as after; see CUR-LIVENESS-VISIT)
    if(east&&to<5&&mx>6.6||!east&&to>5&&mx<6.05)return;
    for(let i=0;i<60*60;i++){
      if(i===late)actor.goTo({floor:1,x:700+to/.022},()=>{arrived=true;});
      c.update(dt,{actor});follow(c);actor.waitingForVisitor=c.blocksCrew(actor,dt);actor.update(dt,actor.waitingForVisitor);
      // (once there he goes on elsewhere: he does not stand in the aisle)
      if(c.step?.kind==='window'){c.active=false;c.steps=[];}
      const now={c:c.trafficPosition,m:worldActor(actor)};
      moved=flat(now.c,last.c)>1e-6||flat(now.m,last.m)>1e-6?0:moved+dt;last=now;
      assert.ok(moved<20||!c.active||(arrived&&!c.active),'neither of them has moved for 20 s');
      if(c.step?.kind==='walk')minimum=Math.min(minimum,flat(now.c,now.m));
      if(arrived&&!c.active)break;
    }
    assert.ok(arrived&&!c.active,'both get where they were going');
    // (short of touching)
    assert.ok(minimum>=.45,`${minimum.toFixed(3)} m apart`);checked++;
  },{runs:40});
  assert.ok(checked>=15,`${checked} encounters`);
});

// CUR-MILO-LIVELOCK (the two-tick cycle of production seed 13)
test('CUR-MILO-LIVELOCK: whether Curtis holds Milo does not flip when Milo\'s walk has just set off',()=>{
  let checked=0;
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(-9,9),gap:gen.float(.2,1.2),dz:gen.float(-.4,.4),away:gen.bool(),far:gen.float(1,6),walking:gen.bool()}),({floor,x,gap,dz,away,far,walking})=>{
    const c=new CurtisRoutine({planned:true,random:()=>.5,firstDelay:Infinity});c.active=true;
    c.position={x,y:FLOORS[floor],z:.78+dz};c.aisleTo(x+(walking?-3:0),floor);c.hold('window',30);
    if(walking)for(let i=0;i<30;i++)c.update(dt);
    const mx=c.position.x+gap,actor=new CrewMotion({floor,x:700+mx/.022,planned:true});
    actor.goTo({floor,x:700+(mx+(away?far:-far))/.022});
    const standing=c.blocksCrew(actor,dt);
    actor.update(dt,standing);
    if(!actor.gait||actor.gait.u-actor.gait.plan.u0>=.02)return;
    // (his walk has just set off and not yet left the floor: he is where he stood, going where he was going)
    assert.equal(c.blocksCrew(actor,dt),standing,'held one tick, let go the next (or the other way round)');checked++;
  },{runs:400});
  assert.ok(checked>=50,`${checked} fresh walks checked`);
});

// DROID-MILO-CLEARANCE (accepted: the bound that holds is pinned)
test('DROID-MILO-CLEARANCE: the droid keeps arm\'s length from Milo until it has waited 1.5 s for a Milo held up or standing, 10 s for one walking',()=>{
  forAll(gen.record({x:gen.float(-11,11),floor:gen.int(0,2),along:gen.bool(),idle:gen.bool(),at:gen.float(.2,.9)}),({x,floor,along,idle,at})=>{
    const y=DROID_FLOORS[floor],from=along?{x:x-2,z:.78}:{x,z:-1.2},to=along?{x:x+2,z:.78}:{x,z:1.48};
    const mx=from.x+(to.x-from.x)*at,mz=from.z+(to.z-from.z)*at;
    const actor=new CrewMotion({floor,x:700+mx/.022});if(!idle)actor.queue=[{type:'walk',x:actor.x}];
    const d=new DroidRoutine({care:new Supplies(),brain:brain(),actor,cat:{mode:'sleep'}});
    d.position={x:from.x,y,z:from.z,floor,yaw:0};d.plan={...d.position};d.job='feed';d.walk(to.x,to.z);d.add('release',.1,()=>{d.job=null;});
    let waited=0;
    for(let i=0;i<20*60&&d.job;i++){
      d.update(dt);if(d.waiting)waited+=dt;
      const m=worldActor(actor),gap=flat(d.position,m);
      if(Math.abs(mz-.78)<1e-9&&gap<(idle?.5:.5)-1e-6)assert.ok(waited>=(idle?1.5:10)-dt,`${gap.toFixed(2)} m after waiting ${waited.toFixed(2)} s`);
    }
  },{runs:200});
});

// DROID-HOME-DOCK, DROID-CLAIM-RELEASE, DROID-CHAIN, DROID-YAW, DROID-BATTERY: every job, with and without stairs
test('DROID-HOME-DOCK, DROID-CLAIM-RELEASE, DROID-CHAIN, DROID-YAW, DROID-BATTERY: every job, by the ladder or a tower, ends docked at home with nothing left over',()=>{
  const jobs=['cargo','harvest','laundry','toilet','shower','cook','feed'];
  for(const mode of ['none','quickest','stairs'])for(const dtick of [1/60,1/30]){
    const care=new Supplies();care.catBowl=0;care.supplies.food=1;care.lastDelivery=1;
    const plants=new PlantBed();for(const row of plants.rows)row.growth=1;
    const r=new DroidRoutine({care,brain:{plants,actStation:null},actor:new CrewMotion({floor:1,x:1300}),cat:{mode:'sleep'}});
    if(mode!=='none')r.stairs=new CabinStairs({right:true,quickest:mode==='quickest'});
    for(const job of jobs){
      r.time=Math.max(r.time,r.restUntil);if(!r.request(job))continue;
      // DROID-YAW: a job starts from a heading in (-pi, pi]
      assert.ok(Math.abs(r.position.yaw)<=Math.PI+1e-12,`${job} starts at yaw ${r.position.yaw}`);
      let head=r.step;
      for(let i=0;i<1200/dtick&&!r.docked;i++){
        r.stairs?.update(dtick);r.update(dtick);
        // DROID-CHAIN: a step that moves starts where the droid is when it comes to the head
        if(r.step!==head){head=r.step;if(head?.from&&head.kind!=='stairs')for(const k of ['x','y','z'])assert.ok(Math.abs(head.from[k]-r.position[k])<1e-6,`${job}: ${head.kind} starts ${k} ${head.from[k]} off ${r.position[k]}`);}
        // DROID-CLAIM-RELEASE: while it holds the shaft, a release is still to come
        if(r.ladderClaim)assert.ok(r.steps.some(s=>s.kind==='ladder-release'),`${job}: a claim without a release`);
        // DROID-BATTERY, DROID-YAW (bounded within a job)
        assert.ok(r.battery>=0&&r.battery<=1);assert.ok(Math.abs(r.position.yaw)<=3*Math.PI+1e-9,`${job}: yaw ${r.position.yaw}`);
      }
      // DROID-HOME-DOCK
      assert.ok(r.docked,`${job} (${mode}) docks`);
      for(const k of ['x','y','z'])assert.ok(Math.abs(r.position[k]-DROID_HOME[k])<1e-6,`${job}: docked ${k} ${r.position[k]}`);
      assert.equal(r.position.floor,DROID_HOME.floor);
      for(const k of ['carrying','ladderClaim','door','returning','crewRequest','carriedFood'])assert.ok(!r[k],`${job}: ${k} left as ${r[k]}`);
      for(const k of ['opening','washerOpening','incineratorOpen'])assert.equal(r[k],0,`${job}: ${k}`);
      assert.equal(care.catBowlFilling,false);
    }
  }
});

// DROID-CLIMB-Y (exhaustive over the deck pairs and the phase boundaries)
test('DROID-CLIMB-Y: on every pair of decks the climb height joins up at the entry and the landing and goes one way',()=>{
  for(const from of [0,1,2])for(const to of [0,1,2])if(from!==to){
    const r=new DroidRoutine({care:new Supplies(),brain:brain(),actor:null,cat:{mode:'sleep'}});
    r.position={x:-1.15,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0};r.plan={...r.position};r.job='feed';r.ladderSteps(to,1.15,1.15);
    while(r.step.kind!=='climb')r.update(1/60);
    const s=r.step,dir=Math.sign(s.to.y-s.from.y),transferAt=s.duration-s.landingDuration;
    assert.ok(Math.abs(s.to.y-s.from.y)>LADDER_ENTRY.droidHeight+s.landingHeight,'the rungs take part of the height');
    // the three pieces at their two joins, from both sides (left and right limits)
    const yAt=age=>{const q=Object.assign(Object.create(DroidRoutine.prototype),{steps:[s],age:0,position:{...s.from},time:0,battery:1,care:r.care,cat:r.cat,actor:null,job:'feed'});
      q.age=Math.max(0,age-1e-9);q.advance(Math.min(1e-9,age));return q.position.y;};
    for(const [join,label] of [[LADDER_ENTRY.seconds,'entry'],[transferAt,'landing']]){
      const before=yAt(join-1e-7),after=yAt(join+1e-7);assert.ok(Math.abs(after-before)<1e-5,`${from}>${to}: ${label} jump ${after-before}`);
    }
    let y=s.from.y;for(let age=0;age<=s.duration;age+=s.duration/400){const v=yAt(age);assert.ok((v-y)*dir>=-1e-9);y=v;}
    assert.ok(Math.abs(yAt(s.duration)-s.to.y)<1e-9);
  }
});

// DROID-TURN-PLAN
test('DROID-TURN-PLAN: a turn plans two steps for each quarter turn (as people take: studies/milo/turn-research.md), and its yaw runs monotonically from start to end',()=>{
  forAll(gen.record({from:gen.float(-7,7),d:gen.float(-Math.PI,Math.PI),ages:gen.array(gen.float(-.2,1.2),2,30)}),({from,d,ages})=>{
    const turn=planDroidTurn(from,from+d);
    assert.ok(turn.steps>=2&&turn.steps%2===0);assert.equal(turn.steps,2*Math.max(1,Math.ceil(Math.abs(d)/(Math.PI/2)-1e-6)));
    assert.ok(Math.abs(sampleDroidTurn(turn,turn.duration).yaw-(from+d))<1e-12);assert.equal(sampleDroidTurn(turn,0).yaw,from);
    const sorted=[...ages].sort((a,b)=>a-b).map(u=>sampleDroidTurn(turn,u*turn.duration).yaw);
    for(let i=1;i<sorted.length;i++)assert.ok((sorted[i]-sorted[i-1])*Math.sign(d||1)>=-1e-12,'monotone');
  },{runs:300});
});

// COFFEE-POSE
test('COFFEE-POSE: at any time the coffee pose is in range and the machine voice never starts before its button',()=>{
  forAll(gen.float(-50,100),t=>{
    const p=curtisCoffeePose(t);
    for(const k of ['reach','transfer','press','fill','returning'])assert.ok(p[k]>=0&&p[k]<=1,`${k} ${p[k]}`);
    if(p.machineActive)assert.ok(p.machineTime>=0&&p.machineTime<=CURTIS_COFFEE.pourEnd-CURTIS_COFFEE.button);
    assert.ok(p.drinkTime>=0&&p.drinkTime<=p.drinkDuration);
  },{runs:1000});
});

// CUR-DT-GUARD, DETERMINISM
test('CUR-DT-GUARD, DETERMINISM: no tick that is not finite and positive changes anything, and the same random source gives the same visit',()=>{
  forAll(gen.record({seed:gen.int(1,1e6),run:gen.int(1,200*60),bad:gen.pick([0,-0,-1/60,NaN,-Infinity,Infinity*0])}),({seed,run,bad})=>{
    const make=()=>{let a=seed;const random=()=>((a=(Math.imul(a,1664525)+1013904223)>>>0)/4294967296);const c=new CurtisRoutine({planned:true,random,firstDelay:0});c.ready=true;c.stairs=new CabinStairs({right:true});return c;};
    const one=make(),two=make(),trace=c=>JSON.stringify([c.trafficPosition,c.yaw,c.walkDistance,c.steps.length,c.time]);
    for(let i=0;i<run;i++){one.stairs.update(dt);one.update(dt);follow(one);two.stairs.update(dt);two.update(dt);follow(two);if(i===Math.floor(run/2)){const s=trace(two);two.update(bad);assert.equal(trace(two),s);}}
    assert.equal(trace(one),trace(two));
  },{runs:6});
  // (no clock of their own: all time comes in through update(dt))
  for(const file of ['droid-routine','droid-turn','droid-service','curtis-routine','curtis-traffic','curtis-coffee'])
    assert.doesNotMatch(fs.readFileSync(new URL(`../src/obs/${file}.js`,import.meta.url),'utf8'),/Date\.now|performance\.now/,file);
});
