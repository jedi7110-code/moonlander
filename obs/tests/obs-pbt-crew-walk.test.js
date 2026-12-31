// Property-based tests for the crew's planned walk (milo-gait.js MiloWalker, state.js CrewMotion):
// every bug fixed so far in the walk, generalised from its original example to generated routes,
// holds, retargets and timings. Each test names the bug ids it covers ("bug: <id>").
// PBT_SEED / PBT_RUNS replay or widen a run (tests/support/property.js).
import {NECK_Y} from '../src/obs/figure-size.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {MiloWalker,planMiloWalk,poseMiloGait} from '../src/obs/milo-gait.js';
import {CrewMotion,CREW_GAIT,advanceCabinTraffic,ROBOT_DETOUR,FLOORS} from '../src/obs/state.js';
import {laneAhead,laneFacing} from '../src/obs/lane-walk.js';
import {actorWalkway} from '../src/obs/cabin-walkway.js';
import {CABIN_AISLE,LOUNGE_TABLE} from '../src/obs/layout.js';
import {forAll,gen} from './support/property.js';

const body=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody(`data:application/json;base64,${body.toString('base64')}`);
const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
const idle={time:0,dt:0,moving:false,climbing:false,facing:1,action:null};
const CABIN=54*.022,dt=1/60;
const joints=()=>[...root.userData.legs.flatMap(({leg,knee,boot})=>[leg,knee,boot]),...root.userData.arms.flatMap(({arm,elbow})=>[arm,elbow]),root.userData.body,root.userData.chest,root.userData.head];
function pose(walker){
  animateMilo(root,idle);if(walker&&walker.pose&&!walker.done)poseMiloGait(root,walker.pose);
  root.position.set(0,0,walker?walker.x:0);root.rotation.set(0,0,0);root.updateMatrixWorld(true);
  return joints().map(o=>o.quaternion.clone());
}
const standing=pose(null);
const atRest=q=>q.every((r,i)=>r.angleTo(standing[i])<1e-6);
// Walk a walker to its end while events change it; the fastest joint turn, the root's least
// step and its fastest speed.
function follow(walker,events){
  let t=0,previous=pose(walker),turn=0,back=0,fastest=0;const first=previous;
  while(!walker.done&&t<40){
    for(const e of events)if(!e.done&&t>=e.at){e.done=true;e.run(walker);}
    const before=walker.x;walker.step(dt);t+=dt;
    const now=pose(walker);now.forEach((q,i)=>turn=Math.max(turn,q.angleTo(previous[i])/dt));
    back=Math.min(back,walker.x-before);fastest=Math.max(fastest,(walker.x-before)/dt);previous=now;
  }
  return {t,first,last:previous,turn,back,fastest};
}
const command=gen.record({at:gen.float(0,6),halt:gen.bool(.35),to:gen.float(0,7)});

// bug: MB-09, SEAM-01 — the constant-speed walk popped between the standing pose and mid-stride
// at every start, stop and hold (knee about 78 rad/s). For any distance, first foot and any
// sequence of halts and new ends under way: the walk starts and ends in the standing pose, no
// joint turns faster than 30 rad/s, the root never goes back, and the walk ends.
test('bug: MB-09, SEAM-01 — any walk with halts and retargets starts and ends standing, without pose jumps or backward root motion',()=>{
  forAll(gen.record({distance:gen.float(.05,9),first:gen.pick(['Left','Right']),events:gen.array(command,0,3)}),({distance,first,events})=>{
    const walker=MiloWalker.start(distance,CABIN,{first});
    const r=follow(walker,events.map(e=>({at:e.at,run:w=>e.halt?w.halt():w.retarget(e.to)})));
    assert.ok(atRest(r.first),'starts in the standing pose');
    assert.ok(walker.done,`the walk ends (t=${r.t.toFixed(1)})`);
    assert.ok(atRest(r.last),'ends in the standing pose');
    assert.ok(r.turn<30,`joints turn at most ${r.turn.toFixed(1)} rad/s`);
    assert.ok(r.back>-1e-9,'the root never goes back');
  },{runs:30});
});

// bug: WALK-07 — the first step lifted the foot fully, held it in the air, then moved it on. For
// any walk from standing: while the first foot rises it is already moving forward (it never rises
// on the spot), no swinging foot moves back by more than the measured cycle's own late-swing
// settling (0.1 mm a tick), and the hips have set off before the first foot lands again.
test('bug: WALK-07 — from standing, a swinging foot never hangs or moves back, and the body sets off before the first landing',()=>{
  forAll(gen.record({distance:gen.float(.05,9),first:gen.pick(['Left','Right'])}),({distance,first})=>{
    const walker=MiloWalker.start(distance,CABIN,{first});let t=0,previous=walker.pose,setOff=false,landed=false,rising=true;
    while(!walker.done&&t<30){
      walker.step(dt);t+=dt;const p=walker.pose;
      for(const foot of ['Left','Right']){
        const was=previous.feet[foot],now=p.feet[foot];
        if(was.lift>.02&&now.lift>.02)assert.ok(now.world-was.world>-1e-4,`${foot} swings backwards at ${t.toFixed(2)} s`);
      }
      const was=previous.feet[first],now=p.feet[first];
      if(rising&&was.lift>.01&&now.lift>was.lift+1e-9)assert.ok(now.world>was.world,`the first foot rises on the spot at ${t.toFixed(2)} s`);
      if(was.lift>.01&&now.lift<was.lift-1e-9)rising=false;
      if(walker.x>.005)setOff=true;
      if(!landed&&previous.feet[first].lift>.02&&p.feet[first].lift<=1e-9){landed=true;assert.ok(setOff,'the hips set off before the first foot lands');}
      previous=p;
    }
    assert.ok(walker.done);
  },{runs:40});
});

// bug: WALK-02 — a short walk given a far end kept the short walk's pace (13.2 m took 112 s).
// For any first distance, any retarget time and any far end: after the last retarget the walk
// arrives within the plan's own time for that distance plus a constant (2.5 s for stopping and
// getting into stride).
test('bug: WALK-02 — after a retarget, the walk arrives in about the time a fresh walk of that distance takes',()=>{
  forAll(gen.record({first:gen.float(.02,2),at:gen.float(0,1.5),far:gen.float(1,14)}),({first,at,far})=>{
    const walker=MiloWalker.start(first,CABIN);let t=0,from=null;
    while(!walker.done&&t<at){walker.step(dt);t+=dt;}
    if(walker.done)return;
    from=walker.x;const accepted=walker.retarget(far);if(!accepted)return;
    const goal=walker.target,start=t;
    while(!walker.done&&t<start+60){walker.step(dt);t+=dt;}
    assert.ok(walker.done&&Math.abs(walker.x-goal)<1e-6,'arrives where it was sent');
    const fresh=planMiloWalk(Math.max(goal-from,.05),CABIN).duration;
    assert.ok(t-start<fresh+2.5,`${(goal-from).toFixed(2)} m took ${(t-start).toFixed(1)} s, a fresh walk ${fresh.toFixed(1)} s`);
  },{runs:60});
});

// ---- the cabin's crew (CrewMotion, planned)
function drive(actor,{hold=()=>false,events=[],limit=60}={}){
  let t=0,back=0,fastest=0,previous=actor.x,starts=[];
  while(actor.busy&&t<limit){
    for(const e of events)if(!e.done&&t>=e.at){e.done=true;e.run();}
    const had=Boolean(actor.gait);actor.stairs?.update(dt);actor.update(dt,hold(t));t+=dt;
    if(!had&&actor.gait)starts.push({yaw:actor.viewYaw,travel:actor.gaitDirection*Math.PI/2,walkway:actorWalkway(actor).yaw});
    const moved=(actor.x-previous)*.022;if(actor.gait)back=Math.min(back,moved*actor.gaitDirection);
    fastest=Math.max(fastest,Math.abs(moved)/dt);previous=actor.x;
  }
  return {t,back,fastest,starts};
}

// bug: SEAM-02 — a held walk froze mid-stride, and the reach look-ahead jumped by about 0.33 m a
// footfall, so the crew stopped up to 0.36 m beyond the line and flipped between hold and release
// up to 29 times. For any walk on the straight deck-2 aisle and any line on its way: held from the
// tick x+reach reaches the line, Milo ends no further past the line than his reach already was
// past it at that tick (the reach can step up by a few centimetres in one tick where a foot lands
// while the walk gets going again; that step is bounded in obs-invariants-crew, CREW-21), and the
// hold flips off and on at most once per CREW_GAIT.release seconds while the line stands.
test('bug: SEAM-02 — held as soon as his reach touches a line, the planned crew never crosses it and does not flicker',()=>{
  forAll(gen.record({from:gen.float(250,700),length:gen.float(80,450),line:gen.float(.1,.95),standing:gen.float(0,8),dir:gen.pick([1,-1])}),
    ({from,length,line,standing,dir})=>{
      const to=from+dir*length,at=from+dir*length*line;
      const actor=new CrewMotion({planned:true,floor:2,x:from});actor.viewYaw=dir*Math.PI/2;actor.goTo({floor:2,x:to});
      let flips=0,last=false,heldSince=null,late=0;
      const r=drive(actor,{hold:time=>{
        const gone=heldSince!==null&&time>heldSince+standing;
        const held=!gone&&(at-actor.x)*dir<=actor.reach+1e-9;
        if(held&&!last)late=Math.max(late,(actor.x+dir*actor.reach-at)*dir*.022);
        if(held&&heldSince===null)heldSince=time;
        if(held!==last&&!gone)flips++;last=held;
        if(!gone)assert.ok((actor.x-at)*dir*.022<=late+.005,`${((actor.x-at)*dir*.022).toFixed(3)} m past the line at ${time.toFixed(2)} s, the reach was ${late.toFixed(3)} m past it`);
        return held;
      }});
      assert.ok(!actor.busy&&actor.x===to,'goes on when released and arrives');
      assert.ok(flips<=2+Math.ceil(r.t/CREW_GAIT.release),`${flips} hold flips`);
    },{runs:60});
});

// bug: SEAM-03 — Milo set off still facing the fixture and walked sideways or backwards for about
// 0.25 s. For any start facing and any errand: whatever he is short of the way when he sets off, he comes round it with his
// first steps (hips and feet of the pose start where he faced and end on the way), and turning on the spot he does not move.
test('bug: SEAM-03 — every planned walk ends up facing the way it goes, from wherever he faced',()=>{
  forAll(gen.record({from:gen.float(250,900),to:gen.float(250,900),yaw:gen.float(-Math.PI,Math.PI),floor:gen.pick([0,2])}),({from,to,yaw,floor})=>{
    if(Math.abs(to-from)<1)return;
    const actor=new CrewMotion({planned:true,floor,x:from});actor.viewYaw=yaw;actor.goTo({floor,x:to});
    let moved=false;
    while(actor.busy&&!actor.gait){actor.update(dt);if(actor.x!==from)moved=true;}
    assert.ok(!moved,'standing still while turning');
    const way=laneFacing(ahead=>laneAhead(actor,ahead)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),{turned,feet}=actor.walkPose;
    for(const short of [turned.body,feet.Left.yaw,feet.Right.yaw])assert.ok(Math.abs(wrap(way+short-actor.viewYaw))<=CREW_GAIT.turnFrom+1e-9,`sets off ${wrap(way+short-actor.viewYaw).toFixed(3)} rad off where he faces`);
    let last=actor.walkPose;while(actor.gait){last=actor.walkPose;actor.update(dt);}
    for(const short of [last.turned.body,last.feet.Left.yaw,last.feet.Right.yaw])assert.ok(Math.abs(short)<5e-3,`still ${short.toFixed(3)} rad short of the way as he stops`);
    drive(actor);assert.equal(actor.x,to);
  },{runs:80});
});

// bug: SEAM-08 — round the lounge table and the robot's bend the curved lane was walked at up to
// 2.5x the walking speed. For any walk along deck 1 past the table (both walk modes) and any walk
// on deck 2 round a robot bend: the root's horizontal speed (x and lane depth) never exceeds the
// walk's own top speed by more than 4 %.
test('bug: SEAM-08 — on curved lanes the root never moves faster than the walk itself',()=>{
  const table=700+LOUNGE_TABLE.x/.022;
  forAll(gen.record({planned:gen.bool(),from:gen.float(table-160,table+160),to:gen.float(table-160,table+160),robot:gen.bool(.4),bendAt:gen.float(-1,1)}),({planned,from,to,robot,bendAt})=>{
    if(Math.abs(to-from)<5)return;
    const floor=robot?2:1,a=new CrewMotion({planned,floor,x:from});
    if(robot)a.loungeAvoidance={robot:true,floor:2,x:((from+to)/2-700)*.022+bendAt,halfWidth:ROBOT_DETOUR.halfWidth,depth:CABIN_AISLE.crewZ-.5};
    a.viewYaw=Math.sign(to-from)*Math.PI/2;
    a.goTo({floor,x:to});const length=a.pathLength(to);
    let p=actorWalkway(a),x=a.x,t=0,fastest=0,turn=null;
    while(a.busy&&t<40){a.update(dt);t+=dt;if(a.gait)turn??=a.gait.plan.turn;const q=actorWalkway(a);fastest=Math.max(fastest,Math.hypot((a.x-x)*.022,q.z-p.z)/dt);p=q;x=a.x;}
    assert.equal(a.x,to);
    // the plain walk's speed is constant; the planned walk's own speed (its straight-lane peak, coming round as much as it sets off) is measured alike
    const straight=planned?MiloWalker.start(length,CABIN,{turn}):null;let top=CABIN;
    if(straight){let t=0;while(!straight.done&&t<30){const m=straight.step(dt);t+=dt;top=Math.max(top,m/dt);}}
    assert.ok(fastest<=top*1.04,`${fastest.toFixed(3)} m/s against the walk's own ${top.toFixed(3)} m/s`);
  },{runs:40});
});

// bug: WALK-06 — the trunk's skin stayed upright while the head followed the walking chest, so the
// neck came apart. For any walk the cabin poses (any distance, halts and new ends under way), at
// every sampled frame the spine bones carry the chest's turn and the head sits on the neck pivot
// the chest carries (within 4 mm).
test('bug: WALK-06 — under any walk the spine follows the chest and the head stays on the neck',()=>{
  const {spine,chest,head}=root.userData;
  forAll(gen.record({distance:gen.float(.3,7),events:gen.array(command,0,2)}),({distance,events})=>{
    const walker=MiloWalker.start(distance,CABIN),plan=events.map(e=>({...e}));let t=0,frame=0;
    while(!walker.done&&t<30){
      for(const e of plan)if(!e.done&&t>=e.at){e.done=true;if(e.halt)walker.halt();else walker.retarget(e.to);}
      walker.step(dt);t+=dt;if(frame++%4)continue;
      pose(walker);
      for(const bone of spine.drivers)assert.ok(bone.quaternion.angleTo(chest.quaternion)<1e-6&&bone.position.distanceTo(chest.position)<1e-9,`spine bone left behind at ${t.toFixed(2)} s`);
      const pivot=new Vector3(0,NECK_Y,0).applyMatrix4(chest.matrix),seat=head.position.clone().add(new Vector3(0,-.030,.009).applyQuaternion(head.quaternion));
      assert.ok(seat.distanceTo(pivot)<.004,`head ${seat.distanceTo(pivot).toFixed(4)} m off the neck at ${t.toFixed(2)} s`);
    }
  },{runs:12});
});
