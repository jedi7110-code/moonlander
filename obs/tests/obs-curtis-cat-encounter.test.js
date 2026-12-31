import test from 'node:test';
import assert from 'node:assert/strict';
import {CurtisIncident} from '../src/obs/curtis-incident.js';
import {CurtisRoutine} from '../src/obs/curtis-routine.js';
import {CURTIS_CAT} from '../src/obs/curtis-cat-encounter.js';
import {CatRoutine,Supplies,CAT_WALK_SPEED} from '../src/obs/state.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {FLOORS,CAT_PORT,CAT_BOWL} from '../src/obs/layout.js';
import {RUN_SPEED} from '../src/obs/lucy-run-motion.js';

const px=x=>700+x/.022;
function scene(floor=1,{second=true}={}){
  const stairs=new CabinStairs({right:true});
  const c=new CurtisRoutine({planned:true,random:()=>.25});c.stairs=stairs;c.visits=second?1:0;c.beginVisit({catVisit:true});
  const cat=new CatRoutine(new Supplies(),{turns:true,mouseChase:true,random:()=>.5});
  cat.mode='idle';cat.remaining=600;cat.hunger=100;
  Object.assign(cat.motion,{floor,y:FLOORS[floor].y,x:px(6.1),onSofa:false,elevation:0,z:CAT_PORT.walkZ,heading:-Math.PI/2,turn:null,visitor:c,stairs});
  return {c,cat,stairs};
}
test('lounge gathering rolls at 60 percent on arrival and 80 percent on later visits',()=>{
  for(const [previous,roll,expected] of [[0,0,true],[0,.5999,true],[0,.6,false],[1,.7999,true],[1,.8,false],[2,.7999,true]]){
    const c=new CurtisRoutine({random:()=>roll});
    c.visits=previous;c.beginVisit();
    const seat=c.steps.find(s=>s.kind==='relax');
    assert.equal(Boolean(seat.gather),expected);
    if(expected)assert.equal(seat.painAt,undefined);
    assert.ok(!c.steps.some(s=>s.kind==='catEncounter'));
  }
});
test('Lucy may get down beside Curtis while he sits there, not while he is getting up, nor come up onto the seat beside him',()=>{
  // (bug: he waited on the sofa for her to come round, she on the next cushion for him to get up, until the gathering was given up)
  const c=new CurtisRoutine({planned:true,random:()=>0});c.beginVisit();c.steps.splice(0,c.steps.findIndex(s=>s.kind==='relax'));c.position={...c.step.from};
  const cat=new CatRoutine(new Supplies(),{turns:true,mouseChase:true,random:()=>.5}),m=cat.motion;
  Object.assign(m,{floor:1,y:FLOORS[1].y,x:px(7.37),visitor:c});m.hop={up:false,phase:'prepare',age:0,duration:.14};
  // (bug CABIN-CC-04: only for the gathering at first; the rest of the time she waited until he got up, as long as Milo sat there too)
  assert.equal(c.blocksCat(m),false);
  c.step.gathering=true;assert.equal(c.blocksCat(m),false);
  m.hop.up=true;assert.equal(c.blocksCat(m),true,'not up onto the seat beside him');
  m.hop.up=false;c.step.gathering=false;c.step.kind='stand';assert.equal(c.blocksCat(m),true);c.step.kind='relax';
  const incident=new CurtisIncident({actor:{goTo(){}},brain:{deferDeparture:()=>true,health:{}},curtis:c,cat,droid:null,prepare:async()=>{}});
  c.age=2;incident.gather();assert.equal(incident.gathering,true);assert.equal(c.step.gathering,true);
  incident.release();assert.equal(c.steps.some(s=>s.gathering),false);
});
test('standalone cat previews bring Lucy from any deck, then notice, startle, turn, run and watch once',()=>{
  for(const floor of [0,1,2])for(const dt of [1/60,1/30]){
    const {c,cat,stairs}=scene(floor),phases=[];let maxSpeed=0,nearest=Infinity;
    for(let time=0;time<400&&!cat.curtisEncounter.completed;time+=dt){
      stairs.update(dt);c.update(dt,{cat});const before={x:cat.motion.x,z:cat.motion.z};cat.update(dt);
      const e=cat.curtisEncounter,m=cat.motion;
      if(phases.at(-1)!==e.phase)phases.push(e.phase);
      const travel=Math.hypot((m.x-before.x)*.022,m.z-before.z);
      assert.ok(travel<=RUN_SPEED*dt+1e-7,'no teleport or faster-than-run displacement');
      if(e.phase==='startle'){assert.equal(m.floor,1);assert.equal(m.z,CAT_PORT.walkZ);assert.ok(Math.abs((m.x-700)*.022-CURTIS_CAT.x)<1e-7);}
      if(e.phase==='flee'){maxSpeed=Math.max(maxSpeed,e.speed);if(m.turn)assert.equal(travel,0,'paws turn before fleeing');}
      if(e.active&&m.floor===1)nearest=Math.min(nearest,Math.hypot((m.x-700)*.022-c.trafficPosition.x,m.z-c.trafficPosition.z));
    }
    assert.deepEqual(phases,['idle','approach','notice','startle','flee','watch','done']);
    assert.ok(maxSpeed>2);assert.ok(nearest>=.62);assert.equal(cat.motion.walkSpeed,CAT_WALK_SPEED);
    assert.equal(cat.motion.x,px(CURTIS_CAT.escapeX));
    for(let i=0;i<120;i++){c.update(dt,{cat});cat.update(dt);}
    assert.equal(cat.curtisEncounter.phase,'done');assert.notEqual(c.step?.kind,'catEncounter');
  }
});
test('pause freezes the event, and cancelling a visitor restores normal cat movement',()=>{
  const {c,cat,stairs}=scene();
  for(let i=0;i<9000&&cat.curtisEncounter.phase!=='startle';i++){stairs.update(1/60);c.update(1/60,{cat});cat.update(1/60);}
  assert.equal(cat.curtisEncounter.phase,'startle');
  const before=JSON.stringify([cat.curtisEncounter.age,cat.motion.x,cat.motion.heading,c.age]);
  c.update(0,{cat});cat.update(0);assert.equal(JSON.stringify([cat.curtisEncounter.age,cat.motion.x,cat.motion.heading,c.age]),before);
  c.active=false;cat.update(1/60);assert.equal(cat.curtisEncounter.active,false);assert.equal(cat.motion.walkSpeed,CAT_WALK_SPEED);
});
test('a mouse and lounge invitation cannot steal the scripted reaction',()=>{
  const {c,cat,stairs}=scene();
  for(let i=0;i<9000&&cat.curtisEncounter.phase!=='notice';i++){stairs.update(1/60);c.update(1/60,{cat});cat.update(1/60);}
  assert.equal(cat.curtisEncounter.phase,'notice');assert.equal(cat.canPlayLounge(),false);assert.equal(cat.mouseChase.canReact(cat),false);
});


test('a food request waits for the reaction and is delivered after the escape',()=>{
  const {c,cat,stairs}=scene();
  for(let i=0;i<9000&&cat.curtisEncounter.phase!=='startle';i++){stairs.update(1/60);c.update(1/60,{cat});cat.update(1/60);}
  cat.fetch();assert.equal(cat.mode,'curtisFear');assert.equal(cat.curtisEncounter.feedAfter,true);
  for(let i=0;i<1800&&!cat.curtisEncounter.completed;i++){stairs.update(1/60);c.update(1/60,{cat});cat.update(1/60);}
  assert.equal(cat.curtisEncounter.completed,true);assert.equal(cat.mode,'fetch');
  assert.equal(cat.motion.destination.floor,CAT_BOWL.floor);assert.equal(cat.motion.destination.x,CAT_BOWL.approachX);
});
