// Property-based regression tests for Lucy on the stair tower (see docs/motion-invariants/cat-mouse.md).
// Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen} from './support/property.js';
import {CatMotion,CatRoutine,CrewMotion,Supplies,FLOORS} from '../src/obs/state.js';
import {CAT_PORT} from '../src/obs/layout.js';
import {CabinStairs,STAIR_TRAFFIC} from '../src/obs/stair-traffic.js';

function stairCat(stairs,floor,x){
  const m=new CatMotion({turns:true});m.stairs=stairs;
  Object.assign(m,{floor,y:FLOORS[floor].y,x,z:CAT_PORT.walkZ,onSofa:false,elevation:0});return m;
}
const onFloor=m=>m.onStairTrip()||m.portal||m.y===FLOORS[m.floor].y;
const order=gen.record({at:gen.float(0,90),floor:gen.int(0,2),x:gen.float(250,1250)});

// bug: STAIR-09 (a retarget on the stairs re-planned from mid-air: floating or walking in the air)
test('bug: STAIR-09 — whatever is ordered whenever, Lucy off the stairs stands on her deck and never uses a passage',()=>{
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(300,1200),orders:gen.array(order,1,6)}),({floor,x,orders})=>{
    const stairs=new CabinStairs({right:true}),m=stairCat(stairs,floor,x);
    const pending=[...orders].sort((a,b)=>a.at-b.at);let t=0;
    for(let i=0;i<(90+250)*60;i++){
      while(pending.length&&pending[0].at<=t){const o=pending.shift();m.goTo({floor:o.floor,x:o.x});}
      stairs.update(1/60);m.update(1/60);t+=1/60;
      assert.ok(onFloor(m),`floating: floor ${m.floor} y ${m.y} at ${t.toFixed(2)}`);
      assert.equal(m.portal,null);
      if(!pending.length&&!m.busy)break;
    }
    assert.equal(m.busy,false,'every order is completed');
    const last=orders.reduce((a,b)=>b.at>=a.at?b:a);
    assert.equal(m.floor,last.floor);assert.equal(m.x,last.x);
  },{runs:180});
});

// bug: STAIR-10 (a chase begun on the stair trip's last straight left floor and height inconsistent)
test('bug: STAIR-10 — a mouse appearing at any moment of a stair trip never leaves Lucy between decks',()=>{
  let duringTrip=0;
  // appearAt: a fraction of the stair trip (above 1: after it); half the runs near its end, on the last straight
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),x:gen.float(300,1200),toX:gen.float(300,1200),appearAt:gen.map(gen.tuple(gen.bool(),gen.float(0,1.3),gen.float(.85,1)),([late,any,end])=>late?end:any),mouseOnTarget:gen.bool(.3),seed:gen.random()}),
    ({from,to,x,toX,appearAt,mouseOnTarget,seed})=>{
      if(from===to)to=(from+1)%3;
      const stairs=new CabinStairs({right:true}),cat=new CatRoutine(new Supplies(),{random:seed,turns:true,mouseChase:true});
      cat.motion=stairCat(stairs,from,x);Object.assign(cat,{mode:'walk',hunger:90,energy:90,remaining:1e4});
      cat.motion.goTo({floor:to,x:toX},()=>cat.rest('look',1e4));
      let appeared=false,tripDone=false;
      for(let i=0;i<120*60;i++){
        const s=cat.motion.onStairs;tripDone||=Boolean(!s&&cat.motion.floor===to);
        if(!appeared&&((s&&s.t>=appearAt*s.trip.length)||(appearAt>1&&tripDone))){
          appeared=true;duringTrip+=Boolean(s);cat.mouseChase.appear(cat,mouseOnTarget?to:cat.motion.floor);
        }
        stairs.update(1/60);cat.update(1/60);const m=cat.motion;
        assert.ok(onFloor(m),`between decks: floor ${m.floor} y ${m.y} mode ${cat.mode}`);
        if(cat.mouseChase.controlled)assert.equal(m.onStairTrip(),false,'no chase on the stair tower');
      }
    },{runs:180});
  assert.ok(duringTrip>20,`non-vacuous: ${duringTrip} mice appeared during a trip`);
});

// bug: STAIR-14 (a calm cat took 64-88 s for two decks)
test('bug: STAIR-14 — with the stairs free, a stair trip keeps about half a metre per second',()=>{
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),x:gen.float(250,1250),toX:gen.float(250,1250)}),({from,to,x,toX})=>{
    if(from===to)return;
    const stairs=new CabinStairs({right:true}),m=stairCat(stairs,from,x);m.goTo({floor:to,x:toX});
    let seconds=0,trip=null;
    for(let i=0;i<200*60&&m.busy;i++){stairs.update(1/60);m.update(1/60);if(m.onStairs){trip??=m.onStairs.trip;seconds+=1/60;}}
    assert.ok(trip,'took the stairs');
    assert.ok(seconds<=trip.length/.49+.1,`${trip.length.toFixed(2)} m in ${seconds.toFixed(1)} s`);
  },{runs:120});
});

// bug: STAIR-17 (Milo and Lucy stood 0.7 m apart on the stairs forever)
// Whole walkers (CatMotion + CrewMotion) on one tower: both start beside the left tower (the ladder is
// not quicker from there) on the same or the opposite flight, so they share the stairs in most runs.
test('bug: STAIR-17 — Milo and Lucy sharing the stairs never stand still longer than the traffic patience, and both arrive',()=>{
  let shared=0,runs=0;const near=gen.float(150,320);
  forAll(gen.record({low:gen.int(0,1),catUp:gen.bool(),opposed:gen.bool(.7),catX:near,crewX:near,catToX:near,crewToX:near,catAt:gen.float(0,8),crewAt:gen.float(0,8),planned:gen.bool(),quickest:gen.bool()}),
  ({low,catUp,opposed,catX,crewX,catToX,crewToX,catAt,crewAt,planned,quickest})=>{
    const [catFrom,catTo]=catUp?[low+1,low]:[low,low+1],[crewFrom,crewTo]=opposed?[catTo,catFrom]:[catFrom,catTo];
    const stairs=new CabinStairs({right:true,quickest}),cat=stairCat(stairs,catFrom,catX),crew=new CrewMotion({floor:crewFrom,x:crewX,planned});crew.stairs=stairs;
    let catDone=false,crewDone=false,catSent=false,crewSent=false,t=0,both=false,stood={cat:0,crew:0},longest=0;runs++;
    for(let i=0;i<400*60&&!(catDone&&crewDone);i++){
      if(t>=crewAt&&!crewSent){crewSent=true;crew.goTo({floor:crewTo,x:crewToX},()=>{crewDone=true;});}
      if(t>=catAt&&!catSent){catSent=true;cat.goTo({floor:catTo,x:catToX},()=>{catDone=true;});}
      stairs.update(1/60);
      const before={cat:[cat.x,cat.y],crew:[crew.x,crew.y]};
      crew.update(1/60);cat.update(1/60);t+=1/60;both||=Boolean(crew.onStairs&&cat.onStairs);
      for(const [k,a]of [['cat',cat],['crew',crew]]){
        const still=a.onStairs&&a.x===before[k][0]&&a.y===before[k][1];
        stood[k]=still?stood[k]+1/60:0;longest=Math.max(longest,stood[k]);
      }
    }
    shared+=both;
    assert.ok(catDone&&crewDone,`cat ${catDone} crew ${crewDone} after ${t.toFixed(0)} s`);
    assert.ok(longest<=STAIR_TRAFFIC.patience+.5,`stood ${longest.toFixed(1)} s on the stairs`);
  },{runs:120});
  assert.ok(shared>runs/2,`non-vacuous: both were on the stairs at once in ${shared} of ${runs} runs`);
});

// bug: STAIR-17 — the stair-traffic rule itself, for one cat and one crew walker. The reported trigger was a
// walker stopped between T.turnBack (1.0 m: no more turning back to the ladder) and the trip's enterLength
// (1.73 m), whom the earlier walker was not allowed to pass. Half the entries are placed in that band.
// A walker that reports `stuck` turns back to the ladder, as CrewMotion/CatMotion do.
test('bug: STAIR-17 — a cat and a crew walker anywhere on the towers, including the turn-back dead band, never stand past the patience and never deadlock',()=>{
  let met=0;
  const x=gen.float(-14,-8),speed=gen.float(.3,.8),where=gen.float(0,1);
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),opposed:gen.bool(.75),crewFrom:gen.int(0,2),crewTo:gen.int(0,2),catX:x,catToX:x,crewX:x,crewToX:x,catAt:where,crewAt:where,catSpeed:speed,crewSpeed:speed,delay:gen.float(-6,6)}),
  ({from,to,opposed,crewFrom,crewTo,catX,catToX,crewX,crewToX,catAt,crewAt,catSpeed,crewSpeed,delay})=>{
    if(from===to)to=(from+1)%3;
    if(opposed)[crewFrom,crewTo]=[to,from];else if(crewFrom===crewTo)crewTo=(crewFrom+2)%3;
    const stairs=new CabinStairs({right:true});
    const walker=(kind,trip,u,speed,at)=>({agent:{onStairTrip:()=>true},kind,trip,speed,at,done:false,entered:false,stood:0,
      // (u below .5: anywhere on the trip; above: inside the dead band [turnBack, enterLength])
      t0:u<.5?2*u*trip.length*.95:STAIR_TRAFFIC.turnBack+(2*u-1)*(trip.enterLength-STAIR_TRAFFIC.turnBack)});
    const W=[walker('cat',stairs.trip(from,to,catX,catToX),catAt,catSpeed,Math.max(0,-delay)),walker('crew',stairs.trip(crewFrom,crewTo,crewX,crewToX),crewAt,crewSpeed,Math.max(0,delay))];
    let time=0,longest=0,stopped=false;
    for(let i=0;i<300*60&&!W.every(w=>w.done);i++){
      stairs.update(1/60);time+=1/60;
      for(const w of W){
        if(w.done)continue;
        if(!w.entered){if(time<w.at)continue;stairs.enter(w.agent,w.kind,w.trip,w.t0);w.entered=true;}
        const r=stairs.advance(w.agent,w.speed/60,1/60);
        if(r.stuck){stairs.giveUp(w.agent);w.done=true;continue;}
        w.stood=r.travel===0?w.stood+1/60:0;longest=Math.max(longest,w.stood);stopped||=r.travel===0;
        if(stairs.walker(w.agent).t>=w.trip.length){stairs.leave(w.agent);w.done=true;}
      }
    }
    met+=stopped;
    assert.ok(W.every(w=>w.done),`still on the stairs after ${time.toFixed(0)} s: ${W.filter(w=>!w.done).map(w=>`${w.kind} t ${stairs.walker(w.agent)?.t.toFixed(2)}`)}`);
    assert.ok(longest<=STAIR_TRAFFIC.patience+.05,`stood ${longest.toFixed(1)} s`);
  },{runs:400});
  assert.ok(met>30,`non-vacuous: one walker held the other in ${met} runs`);
});
