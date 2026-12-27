// Property-based tests for the crew's walk into, over and away from the stairs (unit
// "stairs-ladder": MiloWalker / CrewMotion bugs found at the stair entrances), see
// docs/motion-invariants/stairs-ladder.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Quaternion,Vector3} from 'three';
import {forAll,gen} from './support/property.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {MiloWalker} from '../src/obs/milo-gait.js';
import {CrewMotion,getStation} from '../src/obs/state.js';
import {CabinStairs,STAIR_TRAFFIC as T} from '../src/obs/stair-traffic.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {MiloPoseBlend,MILO_POSE_BLEND} from '../src/obs/milo-pose-blend.js';

await loadMiloBody(`data:application/json;base64,${(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64')}`);
const CABIN=54*.022;
const STATIONS=['galley','hydro','plant','gym','bunk','shower','toilet','lounge','console','medical','grooming','smoking'];
// where the crew is in the cabin (metres), on a stair trip its lane
const where=actor=>{const s=actor.onStairs;if(s){const f=s.trip.frame(s.t);return {x:f.x,y:f.y,z:f.z};}return worldActor(actor);};

// bug: WALK-01 (an open walk moved its own end forward: Milo walked past the stair entrance, or never arrived)
test('bug: WALK-01 - an open walk of any length ends where it was asked to, within 3 cm, at any frame rate',()=>{
  forAll(gen.record({distance:gen.float(.05,8),dt:gen.pick([1/120,1/60])}),({distance,dt})=>{
    const walker=MiloWalker.start(distance,CABIN,{open:true});let n=0;
    while(walker.remaining>0&&n++<4000)walker.step(dt);
    assert.ok(Math.abs(walker.target-distance)<1e-9,`the end moved to ${walker.target}`);
    assert.ok(walker.x-distance<.03&&walker.x-distance>-1e-9,`ends at ${walker.x.toFixed(4)} for ${distance.toFixed(4)}`);
  },{runs:200});
});

// bug: MB-13, WALK-01 (deck changes by the stairs walked past an entrance and came back; a short walk
// sent far kept its slow pace)
test('bug: MB-13, WALK-01 - from anywhere on a deck to anywhere on another, the crew never turns back before a stair trip and arrives exactly once',()=>{
  forAll(gen.record({from:gen.int(0,2),fromX:gen.int(330,1070),to:gen.pick(STATIONS),right:gen.bool()}),c=>{
    const b=getStation(c.to);if(b.floor===c.from)return;
    const actor=new CrewMotion({planned:true,floor:c.from,x:c.fromX});actor.stairs=new CabinStairs({right:c.right,quickest:false});
    let arrived=0,turnsBack=0,last=0;actor.goTo(b,()=>arrived++);
    for(let t=0;actor.busy&&t<150;t+=1/60){
      actor.stairs.update(1/60);actor.update(1/60);
      if(actor.gait&&!actor.onStairTrip()&&actor.queue[1]?.type==='stairs'){if(last&&actor.gaitDirection!==last)turnsBack++;last=actor.gaitDirection;}
    }
    assert.equal(arrived,1,'arrives once');assert.equal(actor.x,b.x);assert.equal(actor.floor,b.floor);
    assert.equal(turnsBack,0,'walks past the stairs and comes back');
  },{runs:30});
});
test('bug: MB-13 - a walk retargeted farther under way gets there no later than a fresh walk to the new end, plus the time already walked',()=>{
  const time=walker=>{let t=0;while(!walker.done&&t<60){walker.step(1/60);t+=1/60;}return t;};
  forAll(gen.record({first:gen.float(.2,3),more:gen.float(.5,8),at:gen.float(.05,1.5)}),c=>{
    const walker=MiloWalker.start(c.first,CABIN);let t=0;
    while(!walker.done&&t<c.at){walker.step(1/60);t+=1/60;}
    if(walker.done||!walker.retarget(c.first+c.more))return;
    const left=walker.target-walker.x;if(left<.1)return;
    const rest=time(walker),fresh=time(MiloWalker.start(left,CABIN));
    assert.ok(rest<=fresh+.5,`retargeted: ${rest.toFixed(2)} s to go, a fresh walk ${fresh.toFixed(2)} s`);
  },{runs:120});
});

// bug: WALK-04 (handing over from standing near the entrance to a stair trip was not in stride: 0.26 -> 1.19 m/s)
// bug: STAIR-23 (a sideways jump when the crew gave up the stairs for the ladder)
// (audits the ticks for which window(actor) holds; the ladder is posed by applyCabinLadder, which
// carries the depth between the decks, and is not audited here)
const stepAudit=(actor,{events=[],seconds=120,window=()=>true}={})=>{
  let previous=where(actor),speed=null,change=0,jump=0,t=0;
  for(;actor.busy&&t<seconds;t+=1/60){
    for(const e of events)if(!e.done&&e.when(actor,t)){e.done=true;e.run(actor);}
    const climbing=actor.climbing;actor.stairs?.update(1/60);actor.update(1/60);
    const now=where(actor),moved=Math.hypot(now.x-previous.x,now.z-previous.z),v=moved*60;
    if(!climbing&&!actor.climbing&&window(actor)){jump=Math.max(jump,moved);if(speed!==null)change=Math.max(change,Math.abs(v-speed));speed=v;}else speed=null;
    previous=now;
  }
  return {change,jump,t};
};
function handOver(c){
  const stairs=new CabinStairs({quickest:false}),trip=stairs.trip(c.pair[0],c.pair[1],-12,0),entrance=700+trip.from.x/.022;
  const actor=new CrewMotion({planned:true,floor:c.pair[0],x:entrance+c.offset/.022});actor.stairs=stairs;let arrived=0;
  actor.goTo({floor:c.pair[1],x:c.to},()=>arrived++);
  // (from standing to a second into the trip: the hand-over)
  const {change,jump}=stepAudit(actor,{window:a=>a.onStairs?a.onStairs.t<1.2:a.queue.some(s=>s.type==='stairs')});
  assert.equal(arrived,1);
  assert.ok(jump<.04,`the place jumps ${jump.toFixed(3)} m in a tick`);
  assert.ok(change<.25,`the speed changes by ${change.toFixed(2)} m/s in a tick`);
}
const PAIRS=[[2,1],[1,2],[1,0],[0,1],[2,0],[0,2]];
test('bug: WALK-04 - setting off on a stair trip from standing anywhere on the cabin side of its entrance, the root speed changes by under 0.25 m/s a tick',()=>{
  forAll(gen.record({pair:gen.pick(PAIRS),offset:gen.float(-1.6,0),to:gen.int(330,1070)}),handOver,{runs:30});
});
// Residual found here (milo-gait.js / state.js, outside this unit): standing up to 0.6 m beyond the
// entrance, the walk back to it, the turn and the start of the trip change the speed by up to 0.32 m/s
// in a tick (e.g. {pair:[0,2],offset:0.50,to:594}).
test('bug: WALK-04 - (residual) from standing beyond the entrance as well',{todo:'speed changes up to 0.32 m/s a tick: milo-gait.js/state.js, see docs/motion-invariants/stairs-ladder.md'},()=>{
  forAll(gen.record({pair:gen.pick(PAIRS),offset:gen.float(0,.6),to:gen.int(330,1070)}),handOver,{runs:30});
});
function giveUp(c){
  const stairs=new CabinStairs({quickest:false}),actor=new CrewMotion({planned:true,floor:c.pair[0],x:c.from});actor.stairs=stairs;
  const blocker={onStairTrip:()=>true};let arrived=0,gaveUp=false;
  actor.goTo({floor:c.pair[1],x:c.from},()=>arrived++);
  // once it is c.into metres into the trip, someone stands just ahead of it in its lane, for good
  const events=[{when:a=>a.onStairs&&a.onStairs.t>=c.into,run:a=>stairs.enter(blocker,'droid',a.onStairs.trip,a.onStairs.t+.75)},
    {when:a=>!a.onStairs&&stairs.walker(blocker)&&!stairs.walker(a),run:()=>{gaveUp=true;}}];
  const {jump}=stepAudit(actor,{events,seconds:150});
  if(!events[0].done)return; // (took the ladder from the start)
  assert.ok(gaveUp&&arrived===1,'gives up and arrives by the ladder');
  // (the snap was 0.2-0.7 m in a tick; the walk itself moves about 0.02 m)
  assert.ok(jump<.04,`moved ${jump.toFixed(4)} m in a tick`);
}
test('bug: STAIR-23 - giving the stairs up for the ladder in the first half metre never moves the crew by 4 cm or more in a tick',()=>{
  forAll(gen.record({pair:gen.pick([[2,1],[1,2],[1,0],[0,1]]),into:gen.float(.05,.5),from:gen.int(330,640)}),giveUp,{runs:20});
});
// Residual found here (state.js stairsFallback, outside this unit): stuck further in, at up to 1 m
// (T.turnBack), the crew steps back onto its aisle lane in one tick: 0.05 m at 0.6 m, 0.28 m at 0.95 m.
test('bug: STAIR-23 - giving the stairs up anywhere in the first metre (T.turnBack) never moves the crew by 4 cm or more in a tick',()=>{
  forAll(gen.record({pair:gen.pick([[2,1],[1,2],[1,0],[0,1]]),into:gen.float(.5,.98),from:gen.int(330,640)}),giveUp,{runs:20});
});

// Round-2 review: the step back along the entry stretch (STAIR-23 fix) ignored anyone behind him.
// Someone standing on the way he steps back: he comes no closer than the body space (or than he
// already was), and still arrives by the ladder.
function backsClear(c){
  const stairs=new CabinStairs({quickest:false}),actor=new CrewMotion({planned:true,floor:c.pair[0],x:c.from});actor.stairs=stairs;
  const blocker={onStairTrip:()=>true},body={};let arrived=0,spot=null,closest=Infinity,start=null;
  actor.goTo({floor:c.pair[1],x:c.from},()=>arrived++);
  const events=[{when:a=>a.onStairs&&a.onStairs.t>=c.into,run:a=>{
    const seg=a.onStairs;stairs.enter(blocker,'droid',seg.trip,seg.t+.75);
    const f=seg.trip.frame(Math.max(0,seg.t-c.gap));spot={x:f.x,y:f.y,z:f.z};stairs.bodies=()=>[{agent:body,...spot}];}}];
  for(let t=0;actor.busy&&t<150;t+=1/60){
    for(const e of events)if(!e.done&&e.when(actor)){e.done=true;e.run(actor);}
    actor.stairs.update(1/60);actor.update(1/60);
    if(spot&&!actor.climbing){const w=stairs.walker(actor),p=w?stairs.position(w):worldActor(actor);
      if(Math.abs(p.y-spot.y)<1){const d=Math.hypot(p.x-spot.x,p.z-spot.z);start??=d;if(stairs.walker(actor))closest=Math.min(closest,d);}}
  }
  if(!events[0].done)return;
  assert.equal(arrived,1,'arrives by the ladder');
  assert.ok(closest>=Math.min(start,T.body.space)-1e-6,`steps back to ${closest.toFixed(3)} m of someone ${start.toFixed(3)} m behind`);
}
test('bug: STAIR-23 step-back - giving the stairs up, the crew steps back no closer than its body space to someone behind it',()=>{
  forAll(gen.record({pair:gen.pick([[2,1],[1,2],[1,0],[0,1]]),into:gen.float(.3,.98),gap:gen.float(.3,1),from:gen.int(330,640)}),backsClear,{runs:20});
});

// bug: WALK-05 (the root surged over 2 m/s on a nearer retarget or when leaving the stair cycle)
function surges(c){
  const walker=MiloWalker.start(c.distance,CABIN),events=[...c.events].sort((a,b)=>a.at-b.at);
  let t=0,last=null,fastest=0,change=0;
  while(!walker.done&&t<40){
    for(const e of events)if(!e.done&&t>=e.at){e.done=true;
      if(e.kind==='halt')walker.halt();else if(e.kind==='nearer')walker.retarget(walker.x+(walker.target-walker.x)*e.to);else walker.retarget(e.to);}
    const before=walker.x;walker.step(c.dt);t+=c.dt;const v=(walker.x-before)/c.dt;
    fastest=Math.max(fastest,Math.abs(v));if(last!==null)change=Math.max(change,Math.abs(v-last));last=v;
  }
  assert.ok(fastest<1.6,`root at ${fastest.toFixed(2)} m/s`);
  assert.ok(change<.25,`root speed changes by ${change.toFixed(2)} m/s in a tick`);
}
test('bug: WALK-05 - a walk stopped at any moment stays under 1.6 m/s and changes speed by under 0.25 m/s a tick',()=>{
  forAll(gen.record({distance:gen.float(.5,8),dt:gen.constant(1/60),events:gen.tuple(gen.record({at:gen.float(0,6),kind:gen.constant('halt'),to:gen.constant(0)}))}),surges,{runs:150});
});
// Residual found here (milo-gait.js, outside this unit): a single nearer end (e.g. {distance:2.136,
// at 3.129 s keep 30 % of the way}) and sequences of retargets and resumes still reach 1.6-2.2 m/s
// and change speed by up to 0.42 m/s in a tick, also at 60 fps.
test('bug: WALK-05 - (residual) under any sequence of halts, resumes and retargets',{todo:'up to 2.2 m/s and 0.42 m/s a tick: milo-gait.js, see docs/motion-invariants/stairs-ladder.md'},()=>{
  const event=gen.record({at:gen.float(0,6),kind:gen.pick(['halt','retarget','nearer']),to:gen.float(.3,9)});
  forAll(gen.record({distance:gen.float(.5,8),dt:gen.pick([1/120,1/60]),events:gen.array(event,1,5)}),surges,{runs:200});
});

// bug: SEAM-06 (hand-over poses swapped within one frame: the galley arm turned 113 rad/s)
test('bug: SEAM-06 - any joint swapped faster than a person can move is taken up over 0.28-0.75 s within its part limit; quick exact motion passes untouched',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),idle={time:0,dt:0,moving:false,climbing:false,facing:1,action:null};
  const parts=(()=>{const b=new MiloPoseBlend(root);return b.joints.map(([joint,limit])=>({joint,limit}));})();
  forAll(gen.record({part:gen.int(0,parts.length-1),angle:gen.float(.5,2.4),axis:gen.tuple(gen.float(-1,1),gen.float(-1,1),gen.float(-1,1)),dt:gen.pick([1/120,1/60,1/30])}),c=>{
    const {joint,limit}=parts[c.part],axis=new Vector3(...c.axis);if(axis.length()<.2)return;axis.normalize();
    const blend=new MiloPoseBlend(root),turn=new Quaternion().setFromAxisAngle(axis,c.angle);
    const pose=swapped=>{animateMilo(root,idle);root.position.set(0,0,0);root.rotation.set(0,0,0);if(swapped)joint.quaternion.multiply(turn);root.updateMatrixWorld(true);};
    pose(false);blend.apply(c.dt);pose(false);blend.apply(c.dt);
    if(c.angle<=limit*c.dt)return;
    pose(true);assert.equal(blend.apply(c.dt),true,'the swap is taken up');
    pose(true);const target=joint.quaternion.clone();
    let previous=null,frames=1,fastest=0;
    for(;frames<200;frames++){pose(true);const active=blend.apply(c.dt),q=joint.quaternion.clone();if(previous)fastest=Math.max(fastest,q.angleTo(previous)/c.dt);previous=q;if(!active)break;}
    assert.ok(joint.quaternion.angleTo(target)<1e-6,'ends on the new pose'); // (quaternion angles carry ~3e-8 of rounding)
    const seconds=frames*c.dt;
    assert.ok(seconds>=MILO_POSE_BLEND.seconds-2*c.dt&&seconds<=MILO_POSE_BLEND.longest+2*c.dt,`taken up over ${seconds.toFixed(2)} s`);
    assert.ok(fastest<=limit,`turns ${fastest.toFixed(1)} rad/s (limit ${limit})`);
    // motion within the limit, or not looked for, is left exactly as it is
    // (an arm also gathers its speed: its hand, .7 m away at most, is held to a change of speed)
    const ofArm=root.userData.arms.some(a=>joint===a.arm||joint===a.elbow),small=new Quaternion().setFromAxisAngle(axis,Math.min(limit*c.dt*.8,ofArm?MILO_POSE_BLEND.jolt*c.dt*c.dt/.75:Infinity));
    pose(true);joint.quaternion.multiply(small);const asked=joint.quaternion.clone();assert.equal(blend.apply(c.dt),false);assert.ok(joint.quaternion.angleTo(asked)<1e-6,'motion within the limit is left alone');
    pose(false);const quick=joint.quaternion.clone();assert.equal(blend.apply(c.dt,{detect:false}),false);assert.ok(joint.quaternion.angleTo(quick)<1e-6,'quick exact motion is left alone');
  },{runs:120});
});
