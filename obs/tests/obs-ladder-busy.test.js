// While somebody else is using the central ladder (climbing it, holding it or waiting at it) on a
// stretch that a walker's change of decks shares, the walker takes the stairs instead, however
// much longer the way round; only when the stairs are not usable either does it wait for the
// ladder (stair-traffic.js: ladderBusy, prefersLadder; state.js: CrewMotion.ladderToStairs;
// droid-routine.js: stairsForLadder; Curtis keeps the quicker way, see curtis-routine.js changeDeck).
// Replay with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen} from './support/property.js';
import {CabinStairs,ladderQuicker,tripLadderPath} from '../src/obs/stair-traffic.js';
import {CrewMotion,Supplies,advanceCabinTraffic,VISITOR_BACK_OFF} from '../src/obs/state.js';
import {DroidRoutine,DROID_FLOORS,DROID_LANE} from '../src/obs/droid-routine.js';
import {CurtisRoutine} from '../src/obs/curtis-routine.js';
import {PlantBed} from '../src/obs/plant-state.js';
import {CABIN_FLOOR_Y,CABIN_AISLE} from '../src/obs/layout.js';
import {LADDER_ENTRY,LADDER_LANDING} from '../src/obs/pace.js';

const dt=1/60;
// Somebody at the ladder (x 0, away from both towers) using the stretch between two decks.
const user=(from,to)=>({ladderUse:()=>({from:CABIN_FLOOR_Y[from],to:CABIN_FLOOR_Y[to]})});
const atLadder=(agent,floor)=>({agent,x:0,y:CABIN_FLOOR_Y[floor],z:-.4});
const busyStairs=(...users)=>{const stairs=new CabinStairs({right:true});stairs.bodies=()=>users.map(([agent,floor])=>atLadder(agent,floor));return stairs;};
const crewPace=actor=>({speed:actor.walkSpeed*.022,climb:actor.climbSpeed*.016,transfer:LADDER_ENTRY.seconds+LADDER_LANDING.seconds});
const decks=gen.pick([[0,1],[1,0],[1,2],[2,1],[0,2],[2,0]]);

test('the ladder is busy for a walker only when somebody else uses a stretch it shares',()=>{
  const me={},stairs=busyStairs([user(0,1),0]);
  assert.equal(stairs.ladderBusy(me,{from:CABIN_FLOOR_Y[1],to:CABIN_FLOOR_Y[0]}),true);
  assert.equal(stairs.ladderBusy(me,{from:CABIN_FLOOR_Y[0],to:CABIN_FLOOR_Y[2]}),true);
  // (between the upper decks, clear of somebody climbing between the lower two? the stretches
  // touch at the middle deck, where both stand on the ladder's landing: still shared)
  assert.equal(stairs.ladderBusy(me,{from:CABIN_FLOOR_Y[1],to:CABIN_FLOOR_Y[2]}),true);
  // somebody standing on the top deck's landing does not use the stretch between the lower two
  const top=busyStairs([user(2,2),2]);
  assert.equal(top.ladderBusy(me,{from:CABIN_FLOOR_Y[0],to:CABIN_FLOOR_Y[1]}),false);
  // the walker's own use does not count, nor somebody who is not using the ladder
  const mine=busyStairs([me,0]);me.ladderUse=()=>({from:0,to:3.392});
  assert.equal(mine.ladderBusy(me,{from:0,to:3.392}),false);
  assert.equal(busyStairs([{ladderUse:()=>null},0]).ladderBusy({},{from:0,to:3.392}),false);
  assert.equal(new CabinStairs().ladderBusy({},{from:0,to:3.392}),false,'no cabin reported: nobody');
});

test('a walker takes the ladder only when it is quicker and nobody else is using it there',()=>{
  forAll(gen.record({decks,x0:gen.float(-11.5,11.5),x1:gen.float(-11.5,11.5),busy:gen.bool(),quickest:gen.bool(.8)}),({decks:[from,to],x0,x1,busy,quickest})=>{
    const me={},stairs=new CabinStairs({right:true,quickest});
    stairs.bodies=()=>busy?[atLadder(user(from,to),from)]:[];
    const trip=stairs.trip(from,to,x0,x1),walker={speed:1.1,climb:.5,transfer:2};
    const quicker=ladderQuicker(trip,x0,x1,walker);
    assert.equal(stairs.prefersLadder(trip,x0,x1,walker,me),quickest&&quicker&&!busy);
    // (without the walker, as planned far ahead: the quicker way alone)
    assert.equal(stairs.prefersLadder(trip,x0,x1,walker),quickest&&quicker);
    assert.deepEqual(tripLadderPath(trip),{from:CABIN_FLOOR_Y[from],to:CABIN_FLOOR_Y[to]});
  },{runs:300});
});

test('Milo plans the stairs instead of a quicker ladder that somebody is using, and the ladder when the stairs are crowded',()=>{
  let checked=0,sides=0;
  forAll(gen.record({decks,x0:gen.float(-9,9),x1:gen.float(-9,9)}),({decks:[from,to],x0,x1})=>{
    const actor=new CrewMotion({floor:from,x:700+x0/.022}),target={floor:to,x:700+x1/.022};
    actor.stairs=new CabinStairs({right:true});
    const trip=actor.stairs.trip(from,to,x0,x1);
    if(!ladderQuicker(trip,x0,x1,crewPace(actor)))return;
    checked++;
    assert.ok(actor.planRoute(target).some(seg=>seg.type==='climb'),'nobody on the ladder: the quicker ladder');
    actor.stairs=busyStairs([user(from,to),from]);
    const queue=actor.planRoute(target),beside=actor.stairs.tripBeside(from,to,x0,x1);
    // (only by a tower on his side of the ladder: the way to one beyond it passes the ladder, where
    // its user holds him; with none on his side he waits for the ladder, soak review 2026-12-02)
    if(!beside){assert.ok(queue.some(seg=>seg.type==='climb')&&!queue.some(seg=>seg.type==='stairs'),'no tower on his side: the ladder');return;}
    sides++;
    const stairs=queue.find(seg=>seg.type==='stairs');
    assert.ok(stairs&&!queue.some(seg=>seg.type==='climb'),'the ladder in use: the stairs');
    assert.equal(Math.sign(stairs.trip.from.x),Math.sign(x0),'by a tower on his side of the ladder');
    assert.equal(queue.at(-1).x,target.x,'to the same place');
    // somebody standing at the stair entrance as well: the stairs are crowded, so the ladder after all
    const crowded=busyStairs([user(from,to),from]),other={};
    crowded.bodies=()=>[atLadder(user(from,to),from),{agent:other,x:beside.from.x,y:beside.from.y,z:beside.from.z}];
    actor.stairs=crowded;
    assert.ok(actor.planRoute(target).some(seg=>seg.type==='climb'),'stairs crowded: the ladder');
  },{runs:300});
  assert.ok(checked>=60,`${checked} routes where the ladder is the quicker way`);
  assert.ok(sides>=30,`${sides} of them with a tower on his side`);
});

test('Milo held up on his way to the ladder by somebody using it goes round by the stairs, but not after giving the stairs up',()=>{
  let checked=0,sides=0;
  forAll(gen.record({decks,x0:gen.float(-9,9),x1:gen.float(-9,9),atFoot:gen.bool()}),({decks:[from,to],x0,x1,atFoot})=>{
    const actor=new CrewMotion({floor:from,x:700+(atFoot?0:x0/.022)}),target={floor:to,x:700+x1/.022};
    actor.stairs=new CabinStairs({right:true});
    actor.queue=actor.planRoute(target);
    if(!actor.queue.some(seg=>seg.type==='climb'))return;
    checked++;
    actor.stairs=busyStairs([user(from,to),from]);
    actor.waitingForDroid=true;
    const x=(actor.x-700)*.022;
    if(!actor.stairs.tripBeside(from,to,x,x1)){assert.equal(actor.ladderToStairs(),false,'no tower on his side (or at the foot): he waits');return;}
    sides++;
    assert.equal(actor.ladderToStairs(),true);
    assert.ok(actor.queue.some(seg=>seg.type==='stairs')&&!actor.queue.some(seg=>seg.type==='climb'));
    assert.equal(Math.sign(actor.queue.find(seg=>seg.type==='stairs').trip.from.x),Math.sign(x),'by a tower on his side');
    assert.equal(actor.queue.at(-1).x,target.x);
    // having given the stairs up for the ladder, he waits for it
    actor.queue=actor.planRoute(target,{ladder:true});
    assert.equal(actor.ladderToStairs(),false);
    assert.ok(actor.queue.some(seg=>seg.type==='climb'));
  },{runs:300});
  assert.ok(checked>=60,`${checked} ladder routes`);
  assert.ok(sides>=30,`${sides} of them with a tower on his side`);
});

// A droid that has planned the quicker ladder, and the stretch of the cabin it walks.
function droidOnLadderRoute(from,to,x0,x1){
  const r=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null},actor:new CrewMotion({floor:2,x:1500}),cat:{mode:'sleep'}});
  r.stairs=new CabinStairs({right:true});
  r.position={x:x0,y:DROID_FLOORS[from],z:DROID_LANE,floor:from,yaw:0};r.plan={...r.position};
  r.travel(to,x1,DROID_LANE);
  return r;
}
const droidEnd=r=>{const last=[...r.steps].reverse().find(s=>s.to);return last.to;};

test('a droid setting off for a ladder that somebody is using goes round by the stairs to the same place, without a jump',()=>{
  let checked=0;
  forAll(gen.record({decks,x0:gen.float(-11,11),x1:gen.float(-11,11)}),({decks:[from,to],x0,x1})=>{
    const r=droidOnLadderRoute(from,to,x0,x1);
    if(!r.steps.some(s=>s.kind==='climb'))return;
    checked++;
    const end={...droidEnd(r)};
    assert.equal(r.stairsForLadder(),false,'nobody on the ladder: it keeps the ladder');
    r.stairs=busyStairs([user(from,to),from]);
    assert.equal(r.stairsForLadder(),true);
    assert.ok(!r.steps.some(s=>s.kind==='climb'||s.ladderEntry),'no ladder left in the plan');
    assert.ok(r.steps.some(s=>s.kind==='stairs'));
    const now=droidEnd(r);
    for(const k of ['x','y','z','floor'])assert.ok(Math.abs(now[k]-end[k])<1e-6,`ends at the same ${k}`);
    assert.ok(Math.abs(Math.atan2(Math.sin(now.yaw-end.yaw),Math.cos(now.yaw-end.yaw)))<1e-6,'facing the same way');
    // each step starts where the one before it ended (the stairs step runs from the trip's start to its end)
    let at={...r.position};
    for(const s of r.steps){
      if(s.kind==='stairs'){
        assert.ok(Math.hypot(at.x-s.trip.from.x,at.z-s.trip.from.z)<.06,'the trip starts where the droid stands');
        at={x:s.trip.to.x,y:DROID_FLOORS[s.floor],z:DROID_LANE,floor:s.floor,yaw:at.yaw};continue;
      }
      if(!s.from)continue;
      assert.ok(Math.hypot(s.from.x-at.x,s.from.y-at.y,s.from.z-at.z)<1e-6,`a ${s.kind} step starts where the last one ended`);
      at=s.to;
    }
  },{runs:300});
  assert.ok(checked>=60,`${checked} ladder routes`);
});

test('a droid with somebody on the ladder all along changes decks by the stairs and arrives',()=>{
  let checked=0;
  forAll(gen.record({decks,x0:gen.float(-11,11),x1:gen.float(-11,11)}),({decks:[from,to],x0,x1})=>{
    const r=droidOnLadderRoute(from,to,x0,x1);
    if(!r.steps.some(s=>s.kind==='climb'))return;
    checked++;
    const end={...droidEnd(r)};r.stairs=busyStairs([user(from,to),from]);
    let climbed=false;
    for(let i=0;i<240/dt&&r.steps.length;i++){r.stairs.update(dt);r.update(dt);climbed||=r.step?.kind==='climb';}
    assert.equal(climbed,false,'it never climbs the ladder');
    assert.equal(r.steps.length,0,'it arrives');
    for(const k of ['x','z'])assert.ok(Math.abs(r.position[k]-end[k])<1e-6,`at the planned ${k}`);
    assert.equal(r.position.floor,to);
  },{runs:40});
  assert.ok(checked>=8,`${checked} trips`);
});

test('a droid that gave the stairs up for the ladder waits for the ladder rather than going back to them',()=>{
  const r=droidOnLadderRoute(1,0,6,-6);
  r.steps=[];r.plan={...r.position};r.ladderSteps(0,-6,-6);
  r.stairs=busyStairs([user(1,0),1]);
  assert.equal(r.stairsForLadder(),false);
});

test('Curtis on the ladder, holding it or queued for it counts as using it; he himself keeps the quicker way',()=>{
  const c=new CurtisRoutine({random:()=>.3,firstDelay:Infinity,planned:true});
  c.position={x:0,y:CABIN_FLOOR_Y[1],z:.6};
  assert.equal(c.ladderUse(),null,'not visiting');
  c.active=true;assert.equal(c.ladderUse(),null,'visiting, away from the ladder');
  c.ladderQueue={path:{from:CABIN_FLOOR_Y[1],to:CABIN_FLOOR_Y[0]},since:0};
  assert.deepEqual(c.ladderUse(),{from:CABIN_FLOOR_Y[1],to:CABIN_FLOOR_Y[0]},'queued for it');
  c.ladderQueue=null;c.ladderClaim=true;c.claimEnd=CABIN_FLOOR_Y[0];
  assert.deepEqual(c.ladderUse(),{from:CABIN_FLOOR_Y[1],to:CABIN_FLOOR_Y[0]},'holding it');
  c.ladderClaim=false;c.steps=[{kind:'climb',from:{...c.position},to:{x:0,y:CABIN_FLOOR_Y[2],z:.6}}];
  assert.deepEqual(c.ladderUse(),{from:CABIN_FLOOR_Y[1],to:CABIN_FLOOR_Y[2]},'climbing it');
  // Milo by a quicker ladder that Curtis is climbing: the stairs
  const stairs=new CabinStairs({right:true});stairs.bodies=()=>[{agent:c,...c.position}];
  const actor=new CrewMotion({floor:1,x:700+1/.022});actor.stairs=stairs;
  assert.ok(actor.planRoute({floor:2,x:700-1/.022}).some(seg=>seg.type==='stairs'));
  // Curtis's own change of decks: the quicker way, whoever is on the ladder
  const d=new CurtisRoutine({random:()=>.3,firstDelay:Infinity,planned:true});d.active=true;
  d.stairs=busyStairs([user(1,0),1]);d.position={x:4,y:CABIN_FLOOR_Y[1],z:CABIN_AISLE.crewZ};
  d.changeDeck(1,0,-1.88);
  assert.ok(d.steps.some(s=>s.kind==='climb')&&!d.steps.some(s=>s.kind==='stairs'));
});

// (soak seed 122: by the stairs Milo came to the lounge from the right, and met Curtis head-on in
// front of the lounge table, where neither can step aside; both stood there for good)
test('Milo held up by Curtis coming head-on, who waits for him in turn, steps back the way he came',()=>{
  const px=x=>700+x/.022,y=CABIN_FLOOR_Y[1];
  const actor=new CrewMotion({floor:1,x:px(8.74)});actor.goTo({floor:1,x:px(6.91)},()=>{});
  const curtis={active:true,waiting:true,step:{kind:'walk',from:{x:7.5,y,z:1.88},to:{x:7.75,y,z:1.88}},trafficPosition:{x:7.647,y,z:2.18}};
  const cat={motion:{blocksCrew:()=>false,visitor:curtis},update(){}};
  let backed=null;
  for(let i=0;i<Math.ceil((VISITOR_BACK_OFF.after+.2)/dt)&&!backed;i++){
    actor.waitingForVisitor=true;advanceCabinTraffic(actor,cat,dt);
    if(actor.queue[0]?.backOff)backed=(actor.queue[0].x-700)*.022;
  }
  assert.ok(backed!==null,'he steps back');
  assert.ok(Math.abs(backed-(8.74+VISITOR_BACK_OFF.step))<.05,`to ${backed?.toFixed(2)}`);
  assert.equal(actor.queue[1]?.type,'walk','and then walks on to where he was going');
  // (not for Curtis waiting for something else, or going his way)
  for(const other of [{...curtis,waiting:false},{...curtis,step:{...curtis.step,to:{...curtis.step.to,x:7.25}}}]){
    const m=new CrewMotion({floor:1,x:px(8.74)});m.goTo({floor:1,x:px(6.91)},()=>{});
    const c={motion:{blocksCrew:()=>false,visitor:other},update(){}};
    for(let i=0;i<Math.ceil(2/dt);i++){m.waitingForVisitor=true;advanceCabinTraffic(m,c,dt);}
    assert.ok(!m.queue.some(s=>s.backOff),'no step back');
  }
});
