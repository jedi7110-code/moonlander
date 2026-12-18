import test from 'node:test';
import assert from 'node:assert/strict';
import {CurtisRoutine} from '../src/obs/curtis-routine.js';
import {CURTIS_CAT} from '../src/obs/curtis-cat-encounter.js';
import {CatRoutine,Supplies,CAT_WALK_SPEED} from '../src/obs/state.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {FLOORS,CAT_PORT,CAT_BOWL} from '../src/obs/layout.js';
import {RUN_SPEED} from '../src/obs/lucy-run-motion.js';
import {createCabin} from '../scripts/motion-soak.mjs';

const px=x=>700+x/.022;
function scene(floor=1,{second=true}={}){
  const stairs=new CabinStairs({right:true});
  const c=new CurtisRoutine({planned:true,random:()=>.25});c.stairs=stairs;c.visits=second?1:0;c.beginVisit();
  const cat=new CatRoutine(new Supplies(),{turns:true,mouseChase:true,random:()=>.5});
  cat.mode='idle';cat.remaining=600;cat.hunger=100;
  Object.assign(cat.motion,{floor,y:FLOORS[floor].y,x:px(6.1),onSofa:false,elevation:0,z:CAT_PORT.walkZ,heading:-Math.PI/2,turn:null,visitor:c,stairs});
  return {c,cat,stairs};
}
test('Lucy can skip a visit and approach again on any visit after the first',()=>{
  const c=new CurtisRoutine({random:()=>.25});
  for(let visit=1;visit<=4;visit++){
    c.random=()=>visit===3?.9:.25;
    c.steps=[];c.beginVisit();const steps=c.steps.filter(s=>s.kind==='catEncounter');
    assert.equal(steps.length,visit===2||visit===4?1:0);
    if(steps.length){assert.equal(steps[0].from.x,CURTIS_CAT.x);assert.equal(steps[0].from.z,CURTIS_CAT.z);}
  }
});
test('real second arrivals bring Lucy from any deck, then notice, startle, turn, run and watch once',()=>{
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


test('normal cabin startup reaches the second-visit scene without preview setup',()=>{
  for(const seed of [1,5,12]){
    const cabin=createCabin({seed}),phases=[];
    try{
      while(cabin.elapsed<1200&&!cabin.cat.curtisEncounter.completed){
        cabin.step();const e=cabin.cat.curtisEncounter;
        if(phases.at(-1)!==e.phase)phases.push(e.phase);
        if(cabin.curtis.visits<2)assert.equal(e.active,false,'no reaction on the first visit');
        if(e.active)assert.equal(cabin.curtis.visits,2,'the second normal visit owns the scene');
      }
      assert.equal(cabin.cat.curtisEncounter.completed,true,`seed ${seed}: ${phases.join(' > ')}`);
      assert.deepEqual(phases,['idle','approach','notice','startle','flee','watch','done']);
      for(let i=0;i<300;i++)cabin.step();
      assert.notEqual(cabin.curtis.step?.kind,'catEncounter','Curtis resumes his visit');
      assert.equal(cabin.cat.curtisEncounter.phase,'done','the encounter does not immediately repeat');
    }finally{cabin.dispose();}
  }
});
