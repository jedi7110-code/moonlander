// Milo and the robot at the left end of LEVEL 1: in the narrow way behind the pilots' chairs (CONSOLE_PASSAGE in
// cabin-walkway.js), where his lane comes to 9 cm from the robot's and only one of them gets through at a time, and at its
// end, where the top of the left stairs, his lane and the robot's way into its dock meet.
// Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen} from './support/property.js';
import {CrewMotion,Supplies,advanceCabinTraffic,ROBOT_DETOUR} from '../src/obs/state.js';
import {DroidRoutine,DROID_FLOORS,DROID_HOME,DROID_LANE} from '../src/obs/droid-routine.js';
import {CabinStairs,cabinBodies} from '../src/obs/stair-traffic.js';
import {CONSOLE_PASSAGE,actorWalkway} from '../src/obs/cabin-walkway.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {PlantBed} from '../src/obs/plant-state.js';

// (a replay of one arrangement does not count how many kinds of them there were)
const counted=!process.env.PBT_RUNS;
const dt=1/60,px=x=>700+x/.022,DESK=CONSOLE_PASSAGE.x,MEDICAL=4.66,STAIRS=-11.9;

// The two of them alone in the cabin, wired as in main.js. Milo's stairs are never the longer way; the robot's are taken.
function pair(floor,x){
  const stairs=new CabinStairs({right:true,quickest:false}),actor=new CrewMotion({floor,x:px(x),planned:true}),cat={motion:{blocksCrew:()=>false},update(){}};
  const droid=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null},actor,cat:{mode:'sleep'}});
  actor.stairs=stairs;droid.stairs=stairs;stairs.avoid.set(droid,Infinity);droid.job='feed';
  stairs.bodies=cabinBodies({actor,droid,crewDepth:a=>worldActor(a).z});
  const s={actor,droid,stairs,done:false,closest:9,held:0,froze:0,waited:0};let held=0,froze=0;
  s.place=x=>{droid.position={...DROID_HOME,x,y:DROID_FLOORS[0],z:DROID_LANE,yaw:Math.sign(STAIRS-x)*Math.PI/2};droid.plan={...droid.position};droid.returning=true;};
  s.leave=()=>{droid.position={...DROID_HOME};droid.plan={...DROID_HOME};droid.walk(DROID_HOME.x,DROID_LANE);droid.ladderSteps(1,-3);droid.add('release',.1,()=>{s.done=true;});};
  s.home=()=>{droid.walk(DROID_HOME.x,DROID_LANE);droid.walk(DROID_HOME.x,DROID_HOME.z,0,DROID_HOME.y);droid.add('release',.1,()=>{s.done=true;});};
  s.tick=()=>{
    stairs.update(dt);actor.waitingForDroid=droid.blocksCrew(actor,dt);advanceCabinTraffic(actor,cat,dt,droid);droid.update(dt);
    if(actor.gait)actor.viewYaw=actorWalkway(actor).yaw??actor.facing*Math.PI/2;
    const on=stairs.walker(actor),p=on?stairs.position(on):worldActor(actor),d=droid.position;
    if(!s.done&&!actor.climbing&&droid.step?.kind!=='climb'&&Math.abs(p.y-d.y)<1)s.closest=Math.min(s.closest,Math.hypot(p.x-d.x,p.z-d.z));
    // (here, not where he waits for it beside the ladder)
    held=actor.busy&&p.x<-4&&(actor.waitingForDroid||actor.waitingForStairs||actor.stairWaiting)?held+dt:0;s.held=Math.max(s.held,held);
    // (standing in the narrow way itself, where nobody gets by)
    const waits=!s.done&&droid.waiting,inside=Math.abs(d.x-DESK)<CONSOLE_PASSAGE.halfWidth-.6&&d.floor===0;
    froze=waits&&inside?froze+dt:0;s.froze=Math.max(s.froze,froze);if(waits)s.waited+=dt;
  };
  return s;
}
function clear(s){
  assert.ok(s.closest>=ROBOT_DETOUR.brush,`${s.closest.toFixed(3)} m apart`);
  assert.ok(s.froze<1,`the robot stands ${s.froze.toFixed(1)} s in the narrow way`);
  assert.ok(s.held<5,`Milo is held ${s.held.toFixed(1)} s`);
}

// bug: CABIN-MD-01 (30-min soak seed 24, t=720 s: 0.09 m; seed 91 before that: the robot stood there for over 180 s)
test('bug: CABIN-MD-01 - Milo coming up the left stairs and the robot setting off behind the pilots\' chairs keep clear, and the robot never stands in the narrow way',()=>{
  let waits=0,first=0,stood=0;
  // He is `left` m from the top as the robot sets off by the ladder: out of its dock, or home from it. He goes to the desk
  // or on past it, stays, and leaves again. `jam`: somebody else holds the robot up for a while on its way through.
  forAll(gen.record({left:gen.float(.3,12),home:gen.bool(),from:gen.float(-4.4,-1.5),past:gen.bool(.3),stay:gen.float(.5,8),down:gen.bool(),jam:gen.bool(.3),at:gen.float(-11,-6),seconds:gen.float(2,10)}),({left,home,from,past,stay,down,jam,at,seconds})=>{
    const s=pair(1,STAIRS),{actor,droid,stairs}=s;let there=false,away=false,wait=stay,jammed=0,stops=0,letBy=false,was=false;
    actor.goTo({floor:0,x:px(past?MEDICAL:DESK)},()=>{there=true;});
    while(!actor.onStairs)actor.update(dt);
    actor.onStairs.t=stairs.walker(actor).t=actor.onStairs.trip.length-left;actor.stairStep(actor.onStairs,0);
    if(home){s.place(from);s.home();}else s.leave();
    droid.visitor={blocksDroid:()=>jam&&jammed<seconds&&(home?droid.position.x<at:droid.position.x>at)&&Boolean(jammed+=dt)};
    for(let t=0;t<120&&!(s.done&&away);t+=dt){
      if(there&&(wait-=dt)<=0&&!away&&!actor.busy)actor.goTo({floor:down?1:0,x:px(down?-9:past?-3:MEDICAL)},()=>{away=true;});
      if(!there&&actor.floor===1)letBy=droid.waiting&&!jammed;
      s.tick();
      const held=!there&&actor.floor===0&&worldActor(actor).x<-4&&Boolean(actor.waitingForDroid||actor.waitingForStairs);if(held&&!was)stops++;was=held;
    }
    assert.ok(s.done&&away,'both get where they are going');
    assert.ok(s.closest>=ROBOT_DETOUR.brush,`${s.closest.toFixed(3)} m apart`);
    if(jammed){stood++;return;}
    clear(s);
    if(letBy){waits++;assert.equal(stops,0,'he stops for a robot that waits to let him by');}else first++;
  },{runs:60});
  if(counted)assert.ok(waits>8&&first>2&&stood>4,`${waits} times the robot let him by, ${first} times it went first, ${stood} times it was held up on its way`);
});

// bug: CABIN-MD-02 (30-min soak seeds 86, 98 and 119, home into the dock: 0.369 m; the same on its way out of it: 0.275 m)
test('bug: CABIN-MD-02 - Milo on his way to the left stairs and the robot crossing his lane there, into its dock or out of it, keep clear, and he does not turn round for the ladder',()=>{
  let waits=0;
  forAll(gen.record({late:gen.float(0,7),right:gen.bool(.3),to:gen.int(1,2),out:gen.bool()}),({late,right,to,out})=>{
    const s=pair(0,right?-4:DESK),{actor}=s;let there=false,byStairs=false,climbed=false;
    // (out of the dock it takes this long before it sets off, as to wake up: he may be anywhere on his way by then)
    if(out){s.droid.position={...DROID_HOME};s.droid.plan={...DROID_HOME};s.droid.add('wake',3.5);s.droid.walk(DROID_HOME.x,DROID_LANE);s.droid.turn(-Math.PI/2);s.droid.add('release',.1,()=>{s.done=true;});}
    else{s.place(STAIRS);s.home();}
    for(let t=0;t<120&&!(s.done&&there);t+=dt){
      if(late>=t&&late<t+dt){actor.goTo({floor:to,x:px(-9)},()=>{there=true;});byStairs=actor.queue.some(seg=>seg.type==='stairs');}
      s.tick();climbed||=actor.climbing;
    }
    assert.ok(s.done&&there,'both get where they are going');clear(s);
    assert.ok(!(byStairs&&climbed),'he turns round at the stairs, for the ladder');
    if(s.waited>.5)waits++;
  },{runs:60});
  if(counted)assert.ok(waits>6,`${waits} times the robot let him by`);
});

// bug: CABIN-MD-03 (found in a review, with Milo sent elsewhere at the very stairs: 0.190 m)
test('bug: CABIN-MD-03 - Milo turned back at the top of the left stairs and the robot coming home there keep clear, and neither waits for the other for long',()=>{
  forAll(gen.record({x:gen.float(-12.6,-12),from:gen.float(-11.8,-4.4),past:gen.bool()}),({x,from,past})=>{
    const s=pair(0,x),{actor}=s;let there=false;s.place(from);s.home();
    actor.goTo({floor:0,x:px(past?MEDICAL:DESK)},()=>{there=true;});
    for(let t=0;t<60&&!(s.done&&there);t+=dt)s.tick();
    assert.ok(s.done&&there,'both get where they are going');
    assert.ok(s.closest>=ROBOT_DETOUR.brush,`${s.closest.toFixed(3)} m apart`);
    // (he waits there while it comes through the narrow way, 7 m of it, and turns)
    assert.ok(s.held<10.5,`Milo is held ${s.held.toFixed(1)} s`);
  },{runs:120});
});
