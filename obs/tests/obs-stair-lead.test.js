// Milo held up as he walks into the stairs: he comes to his stop a little past where they are entered, and sets off again from
// there. Going back to that place first, he turned round twice for a few centimetres and stood seven seconds at the stairs.
// Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial,Vector3} from 'three';
import {forAll,gen} from './support/property.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {poseHumanTrip} from '../src/obs/human-stair-gait.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {CrewMotion} from '../src/obs/state.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {STAIR_LEAD,actorWalkway,leadAlong} from '../src/obs/cabin-walkway.js';
import {laneAhead} from '../src/obs/lane-walk.js';
import {createCabin} from '../scripts/motion-soak.mjs';
import {DROID_HOME,DROID_FLOORS,DROID_LANE} from '../src/obs/droid-routine.js';
import {FLOORS,getStation} from '../src/obs/layout.js';

const counted=!process.env.PBT_RUNS,dt=1/60,px=x=>700+x/.022;
const WAYS=[[0,1,-1],[1,0,-1],[1,2,-1],[2,1,-1],[1,2,1],[2,1,1]];   // floor, floor, which tower

// Milo alone, on his way into the stairs. tick(hold) moves him on and measures him.
function walkIn([from,to,side],start=10){
  const stairs=new CabinStairs({right:true,quickest:false}),a=new CrewMotion({floor:from,x:px(side*start),planned:true});a.stairs=stairs;
  const s={a,stairs,done:false,step:0,turns:0,past:-9,entered:false};let last=null,facing=null;
  a.goTo({floor:to,x:px(side*9.5)},()=>{s.done=true;});
  const trip=a.queue.find(seg=>seg.type==='stairs')?.trip;assert.equal(Math.sign(trip?.from.x),side);s.trip=trip;
  s.tick=hold=>{
    stairs.update(dt);a.update(dt,hold);if(a.gait)a.viewYaw=a.walkPose?.lane(0).yaw??a.facing*Math.PI/2;
    const on=stairs.walker(a),p=on?stairs.position(on):worldActor(a);
    // (at the ladder the place in the aisle is not where he is seen)
    if(last&&Math.abs(p.x)>9)s.step=Math.max(s.step,Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z));last={x:p.x,y:p.y,z:p.z};
    if(!on&&!s.entered){if(facing!==null&&a.facing!==facing)s.turns++;facing=a.facing;}
    s.entered||=Boolean(on);s.past=((a.x-700)*.022-trip.from.x)*side;s.at=last;
  };
  return s;
}

test('held up as he walks into the stairs, Milo goes on into them from where he stopped, without turning round',()=>{
  let past=0,bent=0;
  forAll(gen.record({way:gen.int(0,WAYS.length-1),at:gen.float(-.3,.45),seconds:gen.float(.5,4),start:gen.float(9.4,10.2)}),({way,at,seconds,start})=>{
    const s=walkIn(WAYS[way],start);let held=0,since=0,stood=0;
    for(let t=0;t<60&&!s.done;t+=dt){
      const hold=held>0?held<seconds:!s.entered&&s.past>=at;if(hold)held+=dt;
      s.tick(hold);
      if(held>0&&!hold&&!s.entered)since+=dt;
      if(!s.a.gait&&!s.entered&&held>0)stood=s.past;
    }
    assert.ok(s.done,'he gets there');
    assert.equal(s.turns,0,'he turns round at the stairs');
    assert.ok(s.step<.035,`he moves ${s.step.toFixed(3)} m in one tick`);
    assert.ok(since<2.8,`${since.toFixed(1)} s from being let go to the stairs`);
    if(stood>.02)past++;if(stood>STAIR_LEAD.straight)bent++;
  },{runs:240});
  if(counted)assert.ok(past>40&&bent>5,`${past} times he stood past the entrance, ${bent} times where the stairs' way has left the aisle`);
});

test('called away as he stands there, he walks back into the aisle without a step to the side',()=>{
  let bent=0;
  // how he is called away: to another place (0), to the ladder instead (1), or because somebody has come to stand on the way (2)
  forAll(gen.record({way:gen.int(0,WAYS.length-1),at:gen.float(-.45,.3),wait:gen.float(.2,2.2),how:gen.int(0,2),start:gen.float(9.4,10.2)}),({way,at,wait,how,start})=>{
    const [from,to,side]=WAYS[way],s=walkIn(WAYS[way],start);let held=false,left=wait,sent=false,there=false;
    for(let t=0;t<90&&!there;t+=dt){
      held||=s.past>=at;const hold=held&&!sent&&!s.entered&&left>.8;
      if(held&&!sent&&!s.entered&&(left-=dt)<=0){
        sent=true;if(s.past>STAIR_LEAD.straight)bent++;
        const seg=s.a.queue.find(q=>q.type==='stairs'),f=s.trip.frame(1.3),body={x:f.x,y:f.y,z:f.z,agent:{}};
        s.a.onArrive=()=>{there=true;};
        if(how===0)s.a.goTo({floor:from,x:px(side*6)},()=>{there=true;});else if(how===1)s.a.stairsFallback(seg);else s.stairs.bodies=()=>[body];
      }
      if(s.entered&&s.done)there=true;
      s.tick(hold);
    }
    assert.ok(there,'he gets there');
    if(sent)assert.ok(s.step<.035,`he moves ${s.step.toFixed(3)} m in one tick`);
    if(sent&&!s.entered)assert.equal(s.a.lead,null,'back in the aisle his lane is the aisle\'s again');
  },{runs:240});
  if(counted)assert.ok(bent>5,`${bent} times where the stairs' way has left the aisle`);
});

// bug: found in a review: sent to another deck from there, he was put on the new way beside the one he stood on, up to 0.51 m away.
test('sent to another deck as he is held up at the stairs, he never moves to the side at once',()=>{
  let off=0;
  forAll(gen.record({floor:gen.int(0,2),side:gen.pick([-1,1]),errands:gen.array(gen.record({to:gen.int(0,2),x:gen.pick([-9.5,9.5]),at:gen.float(-.4,.8),hold:gen.float(.1,1.8),after:gen.float(0,1.4)}),2,5)}),({floor,side,errands})=>{
    const stairs=new CabinStairs({right:true,quickest:false}),a=new CrewMotion({floor,x:px(side*10.4),planned:true});a.stairs=stairs;
    let k=0,held=0,after=0,last=null,wide=0;const go=()=>a.goTo({floor:errands[k].to,x:px(errands[k].x)},()=>{});go();
    for(let t=0;t<600&&(a.busy||k<errands.length-1);t+=dt){
      const e=errands[k],trip=a.queue.find(s=>s.type==='stairs'&&!s.entered)?.trip,past=trip?((a.x-700)*.022-trip.from.x)*Math.sign(trip.from.x):null;
      const near=held>0||!a.onStairs&&past!==null&&past>=e.at,hold=near&&held<e.hold;if(near)held+=dt;
      if(k<errands.length-1&&!a.onStairs&&(!a.busy||held>=e.hold&&(after+=dt)>=e.after)){if(a.offAisle)off++;k++;held=after=0;go();}
      stairs.update(dt);a.update(dt,hold&&!a.onStairs);if(a.gait)a.viewYaw=a.walkPose?.lane(0).yaw??a.facing*Math.PI/2;
      const on=stairs.walker(a),p=on?stairs.position(on):worldActor(a),q={x:p.x,y:p.y,z:p.z};
      if(last&&Math.abs(q.x)>9)wide=Math.max(wide,Math.hypot(q.x-last.x,q.y-last.y,q.z-last.z));last=q;
    }
    assert.ok(!a.busy,'he gets there');assert.ok(wide<.035,`he moves ${wide.toFixed(3)} m in one tick`);
  },{runs:200});
  if(counted)assert.ok(off>5,`${off} times sent elsewhere from off the aisle`);
});

test('past the entrance his lane is the way of the stairs, and his feet come down on it',()=>{
  for(const way of WAYS){
    const {a,trip}=walkIn(way),direction=way[2];a.lead={trip,direction};a.gaitDirection=a.facing=direction;
    let last=null;
    for(let past=0;past<=STAIR_LEAD.reach;past+=.01){
      a.x=px(trip.from.x+past*direction);
      const lane=actorWalkway(a),t=leadAlong(a.lead,a.floor,trip.from.x+past*direction),f=trip.frame(t);
      assert.ok(Math.abs(f.x-(a.x-700)*.022)<1e-4&&Math.abs(f.z-lane.z)<1e-4,`${past.toFixed(2)} m past: ${Math.abs(f.z-lane.z).toFixed(4)} m beside the way of the stairs`);
      if(last)assert.ok(Math.abs(lane.z-last.z)<.03);last=lane;
      for(const ahead of [-.3,.35,.7]){const foot=laneAhead(a,ahead),on=trip.frame(Math.max(0,t+ahead));if(t+ahead>=0)assert.ok(Math.hypot(foot.x-on.x,foot.z-on.z)<1e-3,`the foot ${ahead} m ahead`);}
    }
  }
});

// bug: found on film: some way in, the stair walk stands him a few centimetres on from the walk in the aisle (0.051 m in one tick).
test('his body goes on without a jump where the stairs\' own walk takes over, wherever he set off from',()=>{
  const material=new MeshStandardMaterial();let deepest=0;
  for(const [way,at] of [[0,-.02],[0,-.25],[1,-.02],[2,-.02],[3,-.02],[4,-.02],[5,-.02]]){
    const s=walkIn(WAYS[way]),{a,stairs}=s,root=createMilo(new Proxy({},{get:()=>material})),blend=new MiloPoseBlend(root);
    a.x=px(WAYS[way][2]*10.8);root.rotation.y=a.viewYaw=WAYS[way][2]*Math.PI/2;let held=0,last=null,since=null,from=0;
    for(let t=0;t<14&&!(since>1);t+=dt){
      const hold=!s.entered&&held<1.2&&(held>0||s.past>=at);if(hold)held+=dt;
      s.tick(hold);if(held>0&&!a.gait&&!s.entered)from=s.past;
      const trip=a.onStairs,lane=actorWalkway(a),f=trip?.trip.frame(trip.t),pose={gait:a.walkPose,moving:a.busy,waiting:false,climbing:false,facing:a.facing,walkYaw:f?.yaw??lane.yaw,action:null,time:t,dt,standing:!trip&&!a.gait};
      root.position.set(f?.x??(a.x-700)*.022,f?.y??(870-a.y)*.016,f?.z??lane.z);
      if(trip)poseHumanTrip(root,trip.trip,trip.t,t,{arrival:trip.arrival,cabinPose:(walkDistance,walkStride,gait,walkYaw)=>animateMilo(root,{...pose,gait,walkYaw,walkDistance,walkStride})});else animateMilo(root,pose);
      a.viewYaw=root.rotation.y;if(a.poseSeam){a.poseSeam=false;blend.begin({walking:true});}
      blend.apply(dt,{detect:!trip});root.updateMatrixWorld(true);
      const body=root.userData.body.getWorldPosition(new Vector3());if(trip)since=(since??0)+dt;
      // (from the last ticks of the walk on)
      if(last&&since!==null)assert.ok(body.distanceTo(last)<.035,`from ${from.toFixed(2)} m past: his body moves ${body.distanceTo(last).toFixed(3)} m in one tick, ${since.toFixed(2)} s into the stairs`);
      last=body;
    }
    assert.ok(since>1,'he takes the stairs');deepest=Math.max(deepest,from);
  }
  assert.ok(deepest>.4,`the farthest he set off from: ${deepest.toFixed(2)} m`);
});

// bug: found on film, 2026-12-31: the robot comes home into its dock as he goes down the left stairs.
test('bug: CABIN-MD-04 - the robot crosses in front of the left stairs, and Milo goes down them without turning round first',()=>{
  const c=createCabin({seed:7});
  try{
    const {actor,brain,droid,care}=c;c.curtis.ready=false;
    const calm=()=>{for(const k in brain.needs)brain.needs[k]=100;brain.exercise=100;brain.want=null;care.catBowl=1;for(const k in droid.due)droid.due[k]=1e9;};
    for(let i=0;i<60*120&&(brain.openingWake||brain.bunkVisit||actor.busy||!droid.docked);i++){calm();c.step();}
    actor.queue.length=0;actor.floor=0;actor.x=px(-5);actor.y=FLOORS[0].y;
    droid.position={...DROID_HOME,x:-10.5,y:DROID_FLOORS[1],z:DROID_LANE,floor:1,yaw:-Math.PI/2};droid.plan={...droid.position};droid.steps=[];droid.job='feed';droid.returning=true;
    droid.travel(0,DROID_HOME.x,DROID_LANE);droid.walk(DROID_HOME.x,DROID_HOME.z,0,DROID_HOME.y);droid.turn(0);droid.add('sleep',2,()=>{droid.job=null;droid.returning=false;});
    for(let i=0;i<30;i++){calm();c.step();}
    let turns=0,facing=null,stood=0,past=0,down=false;
    for(let t=0;t<40&&!down;t+=dt){
      calm();if(Math.abs(t-11.6)<dt/2)brain._go(getStation('shower'));c.step();
      const x=(actor.x-700)*.022;down=Boolean(actor.onStairs?.entered);
      if(t>12&&!down&&x<-11){if(facing!==null&&actor.facing!==facing)turns++;facing=actor.facing;if(!actor.gait)stood+=dt;past=Math.max(past,-11.929-x);}
    }
    assert.ok(down,'he goes down the stairs');assert.ok(past>.1,`(he is held up as he walks into them: ${past.toFixed(2)} m)`);
    assert.equal(turns,0,'he turns round at the stairs');assert.ok(stood<1.5,`he stands ${stood.toFixed(1)} s at the stairs`);
  }finally{c.dispose();}
});
