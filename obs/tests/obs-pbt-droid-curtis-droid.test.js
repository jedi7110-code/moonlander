// Property-based tests for the bugs fixed so far in the droid's routine and traffic, in footfall
// and contact sounds, and in the crew lane next to the robot (droid-routine.js, sound-events.js,
// state.js). Each generalises the example that once failed. Replay with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen} from './support/property.js';
import {DroidRoutine,DROID_FLOORS,DROID_LANE,DROID_PACE} from '../src/obs/droid-routine.js';
import {CrewMotion,CatMotion,CatRoutine,Supplies,advanceCabinTraffic,ROBOT_DETOUR} from '../src/obs/state.js';
import {PlantBed} from '../src/obs/plant-state.js';
import {CabinStairs,stairSeconds,ladderSeconds} from '../src/obs/stair-traffic.js';
import {stairTrip} from '../src/obs/stair-trip.js';
import {crewLadderPath,ladderPathsConflict} from '../src/obs/ladder-traffic.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {CurtisRoutine,CURTIS_WALK_SPEED} from '../src/obs/curtis-routine.js';
import {CABIN_FLOOR_Y} from '../src/obs/layout.js';
import {DROID_GAIT,LADDER_ENTRY,DROID_LADDER_LANDING} from '../src/obs/pace.js';
import {CabinSoundEvents} from '../src/obs/sound-events.js';
import {LADDER_X,FLOORS} from '../src/obs/layout.js';

const turn=(a,b)=>Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)));
const brain=()=>({plants:new PlantBed(),actStation:null});

// bug: MB-25, MB-26, TRAFFIC-03
test('with the cat arriving at any moment of a feed job, the job finishes, she eats once and no food is lost (bug: MB-25, MB-26, TRAFFIC-03)',()=>{
  forAll(gen.record({dt:gen.pick([1/120,1/60,1/30]),catFloor:gen.int(0,2),catX:gen.float(300,1300),call:gen.float(0,40),turns:gen.bool()}),({dt,catFloor,catX,call,turns})=>{
    const care=new Supplies(),actor=new CrewMotion({floor:0,x:1000}),cat=new CatRoutine(care,{random:()=>.5,turns});
    cat.motion=new CatMotion({floor:catFloor,x:catX,turns});cat.rest('look',1000);cat.hunger=100;
    const routine=new DroidRoutine({care,actor,cat,brain:{plants:{ready:0}}});
    assert.ok(routine.request('feed'));
    // (she sets off for the bowl `call` seconds after the droid has picked up the food: before,
    // while or after it pours)
    let meals=0,called=false,guardWithFood=0,catWasEating=false,picked=null;
    const eat=care.eatCatFood.bind(care);care.eatCatFood=()=>{const ate=eat();if(ate)meals++;return ate;};
    for(let time=0;time<400&&(!routine.docked||!meals);time+=dt){
      if(picked===null&&routine.carriedFood)picked=time;
      if(!called&&picked!==null&&time>=picked+call){cat.fetch();called=true;}
      actor.waitingForDroid=routine.blocksCrew(actor,dt);advanceCabinTraffic(actor,cat,dt,routine);routine.update(dt);
      if(routine.docked)routine.restUntil=Infinity;
      assert.ok(!(routine.waitingForCat&&cat.motion.waitingForDroid),'no mutual wait');
      // (food in hand at the bowl, only a cat already eating holds the pour)
      catWasEating||=cat.mode==='eat';
      if(routine.step?.guard&&routine.carriedFood&&!catWasEating)guardWithFood+=dt;else guardWithFood=0;
      assert.ok(guardWithFood<.5,`the droid stands ${guardWithFood.toFixed(2)} s at the bowl with food in hand`);
    }
    assert.ok(routine.docked&&routine.completed.feed===1,'the feed job finishes');
    assert.equal(meals,1,'one portion, eaten once');
    assert.equal(care.catBowl,0);assert.equal(care.supplies.catfood,2,'no food is duplicated or lost');
  },{runs:12});
});

// Milo and the droid on one ladder (as obs-droid-traffic.test.js)
function ladderPair({from,to,droidSide,crewFrom,crewTo,crewSide,crewExit,dt,order}){
  const actor=new CrewMotion({floor:crewFrom,x:LADDER_X+crewSide*150});
  const routine=new DroidRoutine({care:new Supplies(),brain:brain(),actor,cat:{mode:'sleep'}});
  routine.position={x:droidSide*3,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0};
  routine.plan={...routine.position};routine.job='feed';routine.travel(to,droidSide*3,DROID_LANE);
  let finished=false,arrived=false;routine.add('release',.1,()=>{routine.job=null;finished=true;});
  const launch=()=>actor.goTo({floor:crewTo,x:LADDER_X+crewExit*150},()=>{arrived=true;});
  let t=0,launched=false;
  const tick=()=>{
    if(!launched&&t>=order){launch();launched=true;}t+=dt;
    actor.waitingForDroid=routine.blocksCrew(actor,dt);
    if(!actor.waitingForDroid)actor.update(dt);
    if(!finished)routine.update(dt);
    if(actor.climbing&&routine.ladderClaim)assert.equal(ladderPathsConflict(routine.ladderPath,crewLadderPath(actor)),false,'concurrent climbs on one stretch');
    assert.equal(actor.waitingForDroid&&actor.climbing,false,'Milo held on the rungs');
  };
  return {actor,routine,tick,get done(){return finished&&launched&&arrived&&!actor.busy;}};
}
const decks=[[0,1],[0,2],[1,0],[1,2],[2,0],[2,1]];

// bug: MB-30, TRAFFIC-01
test('Milo and the droid on any pair of ladder routes, entry orders and frame rates both finish without sharing a stretch (bug: MB-30, TRAFFIC-01)',()=>{
  forAll(gen.record({droid:gen.pick(decks),crew:gen.pick(decks),droidSide:gen.pick([-1,1]),crewSide:gen.pick([-1,1]),crewExit:gen.pick([-1,1]),
    dt:gen.pick([1/30,1/60,1/120]),order:gen.float(0,12)}),({droid:[from,to],crew:[crewFrom,crewTo],...o})=>{
    const s=ladderPair({from,to,crewFrom,crewTo,...o});
    let ticks=0;for(let i=0;i<300/o.dt&&!s.done;i++){s.tick();ticks++;}
    assert.ok(ticks*o.dt>o.order,'Milo set off');
    assert.ok(s.done,`standoff: droid ${s.routine.step?.kind}, Milo ${JSON.stringify(s.actor.queue.map(q=>q.type))}`);
  },{runs:40});
});

// bug: MB-30, TRAFFIC-01
test('a paused tick changes nothing, and turning away from the shaft is never held (bug: MB-30, TRAFFIC-01)',()=>{
  forAll(gen.record({droid:gen.pick(decks),run:gen.int(1,2400),crewFloor:gen.int(0,2),x:gen.float(-4,4),away:gen.float(.2,6),reach:gen.float(0,60)}),({droid:[from,to],run,crewFloor,x,away,reach})=>{
    const actor=new CrewMotion({floor:crewFloor,x:LADDER_X+x/.022});
    const routine=new DroidRoutine({care:new Supplies(),brain:brain(),actor,cat:{mode:'sleep'}});
    routine.position={x:-3,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0};routine.plan={...routine.position};routine.job='feed';routine.travel(to,-3,DROID_LANE);
    for(let i=0;i<run;i++)routine.update(1/60);
    const before=JSON.stringify(routine.pose);routine.update(0);routine.update(-1);routine.update(NaN);
    assert.equal(JSON.stringify(routine.pose),before);
    // a walk from x straight away from the shaft
    const walker={x:LADDER_X+x/.022,y:FLOORS[crewFloor].y,floor:crewFloor,walkSpeed:actor.walkSpeed,reach,climbing:false,
      queue:[{type:'walk',x:LADDER_X+(x+Math.sign(x||1)*away)/.022}]};
    routine.ladderClaim=true;routine.ladderRoute={from:routine.position.y,to:DROID_FLOORS[to]};
    assert.equal(routine.blocksCrew(walker,1/60),false);
    const curtis=new CurtisRoutine({firstDelay:Infinity});curtis.ladderClaim=true;curtis.claimEnd=DROID_FLOORS[to];curtis.position={x:0,y:DROID_FLOORS[from],z:.23};
    assert.equal(curtis.blocksCrew(walker,1/60),false);
  },{runs:150});
});

// bug: MB-29, STAIR-11
test('the droid turns only on its turn steps, never on the rungs or the landing, and at most 0.1 rad a frame (bug: MB-29, STAIR-11)',()=>{
  forAll(gen.record({job:gen.pick(['feed','laundry','toilet','shower','cook','harvest']),stairs:gen.pick(['none','quickest','stairs']),dt:gen.pick([1/30,1/60])}),({job,stairs:mode,dt})=>{
    const care=new Supplies();care.catBowl=0;care.supplies.food=1;
    const plants=new PlantBed();for(const row of plants.rows)row.growth=1;
    const actor=new CrewMotion({floor:1,x:1300});
    const routine=new DroidRoutine({care,brain:{plants,actStation:null},actor,cat:{mode:'sleep'}});
    // (a tower crowded for good would hold it on the stairs: obs-stair-droid.test.js covers the fallback)
    if(mode!=='none')routine.stairs=new CabinStairs({quickest:mode==='quickest',right:true});
    assert.ok(routine.request(job),`the ${job} job starts`);
    let yaw=routine.position.yaw;
    for(let i=0;i<900/dt&&!routine.docked;i++){
      routine.stairs?.update(dt);const kind=routine.step?.kind;routine.update(dt);
      const now=routine.position.yaw,d=turn(yaw,now);
      if(d>1e-9)assert.ok(['turn','stairs'].includes(kind),`yaw changes by ${d.toFixed(3)} on a ${kind} step`);
      assert.ok(d<=.1+1e-9,`${d.toFixed(3)} rad in a frame on a ${kind} step`);
      yaw=now;
    }
    assert.ok(routine.docked,'back on the dock');
  },{runs:18});
});

// bug: STAIR-12
test('falling back to the ladder from a tower, the droid goes no further than the ladder route itself (bug: STAIR-12)',()=>{
  const length=steps=>steps.filter(s=>s.from&&s.to).reduce((sum,s)=>sum+Math.hypot(s.to.x-s.from.x,s.to.y-s.from.y,s.to.z-s.from.z),0);
  let checked=0;
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),x0:gen.float(-11.5,11.5),x1:gen.float(-11.5,11.5)}),({from,to,x0,x1})=>{
    if(from===to)return;
    const make=()=>{const r=new DroidRoutine({care:new Supplies(),brain:brain(),actor:new CrewMotion({floor:1,x:900}),cat:{mode:'sleep'}});
      r.position={x:x0,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0};r.plan={...r.position};return r;};
    const viaStairs=make();viaStairs.stairs=new CabinStairs({quickest:false,right:true});viaStairs.travel(to,x1,DROID_LANE);
    const head=viaStairs.steps.findIndex(s=>s.kind==='stairs');if(head<0)return;
    viaStairs.steps.splice(0,head);viaStairs.position={...viaStairs.steps[0].trip?{x:viaStairs.steps[0].trip.from.x,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0}:viaStairs.position};
    viaStairs.stairsToLadder(viaStairs.steps[0]);checked++;
    const direct=make();direct.position={...viaStairs.position};direct.plan={...direct.position};direct.ladderSteps(to,x1,x1);
    assert.ok(length(viaStairs.steps)<=length(direct.steps)+.05,`fallback ${length(viaStairs.steps).toFixed(2)} m against ${length(direct.steps).toFixed(2)} m`);
    let yaw=viaStairs.position.yaw;
    for(const s of viaStairs.steps)if(s.from){
      assert.ok(turn(yaw,s.from.yaw)<1e-6,'each step starts facing the way the last one ended');yaw=s.to.yaw;
    }
  },{runs:200});
  assert.ok(checked>=50,`${checked} fallbacks checked`);
});

// bug: MB-03
test('from anywhere to anywhere, the quickest routing takes the faster way and the stair studies the stairs (bug: MB-03)',()=>{
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),fromX:gen.float(-11.5,11.5),toX:gen.float(-11.5,11.5),right:gen.bool()}),({from,to,fromX,toX,right})=>{
    if(from===to)return;
    // Curtis: his walking speed, 0.46 m/s on the rungs and 2.4 s for each transfer
    const curtis=stairs=>{const c=new CurtisRoutine({firstDelay:Infinity});c.stairs=stairs;c.position={x:fromX,y:CABIN_FLOOR_Y[from],z:.78};c.changeDeck(from,to,toX);return c.steps.some(s=>s.kind==='stairs');};
    const trip=new CabinStairs({right}).trip(from,to,fromX,toX);
    if(trip){
      const w={speed:CURTIS_WALK_SPEED,climb:.46,transfer:2.4},ladder=ladderSeconds(trip,fromX,toX,w)<stairSeconds(trip,fromX,toX,w.speed);
      assert.equal(curtis(new CabinStairs({right})),!ladder,'Curtis takes the quicker way');
      assert.equal(curtis(new CabinStairs({right,quickest:false})),true,'the stair studies keep the stairs');
    }
    // the droid: its own pace on the floor and the rungs, and its ladder entry and landing
    const droid=stairs=>{const r=new DroidRoutine({care:new Supplies()});r.stairs=stairs;r.plan={x:fromX,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0};r.travel(to,toX,DROID_LANE);return r.steps.some(s=>s.kind==='stairs');};
    const droidTrip=new CabinStairs({right}).trip(from,to,fromX,toX,{fromZ:DROID_LANE,toZ:DROID_LANE});
    if(droidTrip){
      const w={speed:DROID_GAIT.speed*DROID_PACE,climb:.40*DROID_PACE,transfer:LADDER_ENTRY.seconds+DROID_LADDER_LANDING.seconds};
      const ladder=ladderSeconds(droidTrip,fromX,toX,w)<stairSeconds(droidTrip,fromX,toX,w.speed);
      assert.equal(droid(new CabinStairs({right})),!ladder,'the droid takes the quicker way');
      assert.equal(droid(new CabinStairs({right,quickest:false})),true);
    }
  },{runs:300});
});
