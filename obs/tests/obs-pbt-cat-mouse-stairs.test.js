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
test('bug: STAIR-17 — Milo and Lucy sharing the stairs never stand still longer than the traffic patience, and both arrive',()=>{
  forAll(gen.record({catFrom:gen.int(0,2),catTo:gen.int(0,2),crewFrom:gen.int(0,2),crewTo:gen.int(0,2),
    catX:gen.float(250,700),crewX:gen.float(250,700),catToX:gen.float(250,900),crewToX:gen.float(250,900),offset:gen.float(0,12),planned:gen.bool()}),
  ({catFrom,catTo,crewFrom,crewTo,catX,crewX,catToX,crewToX,offset,planned})=>{
    if(catFrom===catTo)catTo=(catFrom+1)%3;if(crewFrom===crewTo)crewTo=(crewFrom+2)%3;
    const stairs=new CabinStairs({right:true}),cat=stairCat(stairs,catFrom,catX),crew=new CrewMotion({floor:crewFrom,x:crewX,planned});crew.stairs=stairs;
    let catDone=false,crewDone=false,t=0,stood={cat:0,crew:0},longest=0;
    cat.goTo({floor:catTo,x:catToX},()=>{catDone=true;});
    for(let i=0;i<400*60&&!(catDone&&crewDone);i++){
      if(t>=offset&&!crew.busy&&!crewDone&&!crew.commanded){crew.commanded=true;crew.goTo({floor:crewTo,x:crewToX},()=>{crewDone=true;});}
      stairs.update(1/60);
      const before={cat:[cat.x,cat.y],crew:[crew.x,crew.y]};
      crew.update(1/60);cat.update(1/60);t+=1/60;
      for(const [k,a]of [['cat',cat],['crew',crew]]){
        const still=a.onStairs&&a.x===before[k][0]&&a.y===before[k][1];
        stood[k]=still?stood[k]+1/60:0;longest=Math.max(longest,stood[k]);
      }
    }
    assert.ok(catDone&&crewDone,`cat ${catDone} crew ${crewDone} after ${t.toFixed(0)} s`);
    assert.ok(longest<=STAIR_TRAFFIC.patience+.5,`stood ${longest.toFixed(1)} s on the stairs`);
  },{runs:120});
});
