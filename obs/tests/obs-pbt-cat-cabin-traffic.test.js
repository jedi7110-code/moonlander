// Property-based regression tests for Lucy against the crew in the whole-cabin soak
// (scripts/motion-soak.mjs; docs/motion-invariants/cabin.md and cat-mouse.md, ids CABIN-CAT-*).
// Each test builds the situation the soak found, from generated positions and timings, not from a
// soak seed. Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import {forAll,gen} from './support/property.js';
import {CatMotion,CatRoutine,CrewMotion,Supplies,FLOORS,CAT_GIVE_WAY,advanceCabinTraffic} from '../src/obs/state.js';
import {CAT_PORT,CAT_BOWL,CAT_SOFA,CABIN_AISLE,LOUNGE_SEAT} from '../src/obs/layout.js';
import {CabinStairs,STAIR_TRAFFIC} from '../src/obs/stair-traffic.js';
import {worldActor,CAT_CLEARANCE} from '../src/obs/curtis-traffic.js';

// the soak's allowance between Milo and Lucy (LIMITS.clearance['milo-cat'], STAIR_TRAFFIC.body.cat)
const MILO_CAT=STAIR_TRAFFIC.body.cat;
const dtGen=gen.pick([1/30,1/60,1/120]);
const px=m=>700+m/.022;
// Lucy standing at the bowl (eating: nothing queued), as CatRoutine.fetch leaves her.
function bowlCat(){
  const m=new CatMotion({turns:true});
  Object.assign(m,{floor:CAT_BOWL.floor,y:FLOORS[CAT_BOWL.floor].y,x:CAT_BOWL.approachX,z:CAT_BOWL.depth,onSofa:false,elevation:0,heading:-Math.PI/2,facing:-1});
  return m;
}
// advanceCabinTraffic takes the routine; only its motion and update are used.
const routine=m=>({motion:m,update:(dt,actor,droid)=>m.update(dt,actor,droid)});
const gap=(actor,m)=>{const a=worldActor(actor);return Math.hypot(a.x-(m.x-700)*.022,a.z-m.z);};

// CABIN-CAT-01 (soak seed 11 t=140.35 s, 0.158 m; seeds 6, 16, 20): Lucy leaving the bowl crossed the
// aisle through the place where Milo stood. Her crossing counted as in progress from the start
// (she stands behind the aisle, z < catZ-.08), so it held him, but never her.
test('CABIN-CAT-01 — Lucy leaving the bowl never comes within 0.38 m of Milo walking the aisle, and both arrive',()=>{
  let close=0,runs=0;
  // Milo passes the bowl from either side; his walk and her departure start at any moment of each other
  forAll(gen.record({side:gen.pick([-1,1]),from:gen.float(.6,6),to:gen.float(CAT_CLEARANCE,6),crewAt:gen.float(0,4),catAt:gen.float(0,6),
    catTo:gen.float(-4,4),dt:dtGen}),({side,from,to,crewAt,catAt,catTo,dt})=>{
    runs++;
    const bowl=(CAT_BOWL.approachX-700)*.022,m=bowlCat();
    const actor=new CrewMotion({floor:CAT_BOWL.floor,x:px(bowl+side*from),planned:true});
    let t=0,crewSent=false,catSent=false,crewDone=false,catDone=false,nearest=Infinity;
    for(let i=0;i<Math.ceil(90/dt)&&!(crewDone&&catDone);i++){
      if(!crewSent&&t>=crewAt){crewSent=true;actor.goTo({floor:CAT_BOWL.floor,x:px(bowl-side*to)},()=>{crewDone=true;});}
      if(!catSent&&t>=catAt){catSent=true;m.goTo({floor:CAT_BOWL.floor,x:px(Math.max(-14,Math.min(14,bowl+catTo))),z:CAT_PORT.walkZ},()=>{catDone=true;});}
      advanceCabinTraffic(actor,routine(m),dt);t+=dt;
      const d=gap(actor,m);nearest=Math.min(nearest,d);
      assert.ok(d>=MILO_CAT,`Lucy ${d.toFixed(3)} m from Milo at t=${t.toFixed(2)} s (Lucy x ${((m.x-700)*.022).toFixed(3)} z ${m.z.toFixed(3)}, Milo x ${((actor.x-700)*.022).toFixed(3)})`);
      assert.ok(!(actor.waitingForCat&&m.waitingForCrew),'never held by each other at once');
    }
    assert.ok(crewDone&&catDone,`both arrive (Milo ${crewDone}, Lucy ${catDone})`);
    close+=nearest<1.2;
  },{runs:300});
  assert.ok(close>runs/3,`non-vacuous: Milo came within 1.2 m of Lucy in ${close} of ${runs} runs`);
});

// CABIN-CAT-02 (soak seed 28 t=473 s: Lucy stood 60.25 s at the start of her crossing to the bowl
// while Milo stood at the plant 0.95 m beside it; 120 s in longer runs): a crew member standing where
// he stays held her for the whole crossing band (1.06 m either side), not just for his body.
test('CABIN-CAT-02 — Lucy crosses past a crew member standing farther than CAT_CLEARANCE without waiting, never closer than 0.38 m, and waits for one standing nearer',()=>{
  let free=0,held=0;
  forAll(gen.record({offset:gen.float(-2,2),toBowl:gen.bool(),dt:dtGen}),({offset,toBowl,dt})=>{
    const bowl=(CAT_BOWL.approachX-700)*.022,m=bowlCat();
    if(toBowl)Object.assign(m,{z:CAT_PORT.walkZ,heading:Math.PI/2,facing:1});
    const actor=new CrewMotion({floor:CAT_BOWL.floor,x:px(bowl+offset),planned:true});
    let done=false,t=0;
    m.goTo({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX,z:toBowl?CAT_BOWL.depth:CAT_PORT.walkZ},()=>{done=true;});
    // (her quarter turn takes at most 2.8 s; the depth walk 2.4 m at 0.4 m/s)
    for(let i=0;i<Math.ceil(20/dt)&&!done;i++){
      advanceCabinTraffic(actor,routine(m),dt);t+=dt;
      assert.ok(gap(actor,m)>=MILO_CAT,`Lucy ${gap(actor,m).toFixed(3)} m from Milo`);
      assert.equal(actor.x,px(bowl+offset),'Milo stays where he stands');
    }
    if(Math.abs(offset)>=CAT_CLEARANCE){free++;assert.ok(done,`Lucy crosses ${Math.abs(offset).toFixed(3)} m from a standing Milo`);}
    else if(Math.abs(offset)<MILO_CAT+.02){held++;assert.ok(!done&&m.waitingForCrew,'Lucy waits for Milo standing in her way');}
  },{runs:300});
  assert.ok(free>60&&held>20,`non-vacuous: ${free} free and ${held} held runs`);
});
// ... except on the way up to the sofa (soak seeds 7 and 8 with the rule above applied there: 0.105 m).
// The crew's lounge seat is part of that crossing, and his authored way out of it (brain.loungeExit)
// walks him from the seat into the aisle while actor.x stays at the lounge station: a crew member
// anywhere in her crossing band holds her there, standing or not.
test('CABIN-CAT-02 — on the way up to the sofa, Lucy waits for a crew member standing anywhere in her crossing band',()=>{
  let held=0;
  forAll(gen.record({offset:gen.float(-80,80),dt:dtGen}),({offset,dt})=>{
    const m=new CatMotion({turns:true});
    Object.assign(m,{floor:CAT_SOFA.floor,y:FLOORS[CAT_SOFA.floor].y,x:CAT_SOFA.floorX,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:Math.PI/2,facing:1});
    m.goTo({floor:CAT_SOFA.floor,x:CAT_SOFA.seatX});
    const actor=new CrewMotion({floor:CAT_SOFA.floor,x:CAT_SOFA.seatX+offset,planned:true});
    // (the band of her depth step up to the sofa: from floorX to the seat, CABIN_AISLE.crossingClearance either side)
    const inBand=actor.x>=CAT_SOFA.floorX-CABIN_AISLE.crossingClearance&&actor.x<=CAT_SOFA.seatX+CABIN_AISLE.crossingClearance;
    for(let i=0;i<Math.ceil(4/dt);i++)advanceCabinTraffic(actor,routine(m),dt);
    if(inBand){held++;assert.ok(m.z===CAT_PORT.walkZ&&m.waitingForCrew,`Lucy starts up to the sofa with Milo standing ${offset.toFixed(1)} px from the seat`);}
    else assert.ok(m.z<CAT_PORT.walkZ,'Lucy goes up to the sofa');
  },{runs:200});
  assert.ok(held>50,`non-vacuous: ${held} held runs`);
});
// ... and the wait that band means (soak seed 21 t=405 s, 62.5 s, and seed 23 t=442 s, 56.9 s, with the
// two rules above: Lucy on the sofa wanted down, or in her lane wanted up, while Milo walked in and sat in
// the lounge for a minute). Held there, she settles where she is after CAT_GIVE_WAY.after (on the seat
// she cannot give way, CM-14).
test('CABIN-CAT-02 — Lucy held on her way up to or down from the sofa settles again after CAT_GIVE_WAY.after; free, she goes',()=>{
  let held=0,free=0;
  forAll(gen.record({down:gen.bool(),offset:gen.float(-120,120),toX:gen.float(200,1000),seed:gen.random(),dt:dtGen}),({down,offset,toX,seed,dt})=>{
    const cat=new CatRoutine(new Supplies(),{random:seed,turns:true}),m=cat.motion;
    if(down)Object.assign(m,{floor:CAT_SOFA.floor,y:FLOORS[CAT_SOFA.floor].y,x:CAT_SOFA.seatX,z:LOUNGE_SEAT.centerDepth,onSofa:true,elevation:LOUNGE_SEAT.top,heading:-Math.PI/2,facing:-1});
    else Object.assign(m,{floor:CAT_SOFA.floor,y:FLOORS[CAT_SOFA.floor].y,x:CAT_SOFA.floorX,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:Math.PI/2,facing:1});
    Object.assign(cat,{mode:'walk',modeTime:0,remaining:0,hunger:90,energy:90});
    m.goTo({floor:CAT_SOFA.floor,x:down?toX:CAT_SOFA.seatX});
    const actor=new CrewMotion({floor:CAT_SOFA.floor,x:CAT_SOFA.seatX+offset,planned:true});
    let still=0,longest=0;const gone=()=>down?!m.onSofa:m.z<CAT_PORT.walkZ;
    for(let i=0;i<Math.ceil(6/dt)&&!gone();i++){
      const x=m.x,z=m.z;cat.update(dt,actor);
      still=m.busy&&!m.turn&&m.x===x&&m.z===z?still+dt:0;longest=Math.max(longest,still);
    }
    if(!gone()){
      held++;
      assert.ok(longest<=CAT_GIVE_WAY.after+2*dt,`held ${longest.toFixed(2)} s`);
      assert.equal(m.hop,null,'the jump is given up');
      assert.ok(m.queue.length===0||m.turn,'the way is given up');
    }else free++;
  },{runs:300});
  assert.ok(held>60&&free>60,`non-vacuous: ${held} held and ${free} free runs`);
});

// CABIN-CAT-03 (soak seed 17 t=190.817 s: Lucy 0.633 m behind Milo in one stair lane, against 0.65 m):
// Lucy was already on her trip when Milo set off on his. His entry stretch from the crew lane joins
// the flight in front of her, and he stepped into her lane within her clearance: the stair traffic
// kept each walker behind the one in front, but let a walker step in front of another.
// As in CrewMotion/CatMotion, a walker decides for the stairs (`available`) when it plans its walk
// and enters the trip `lead` seconds later, when it has walked to the trip's start.
test('CABIN-CAT-03 — a walker never steps into the lane just in front of another going the same way; both arrive',()=>{
  let merged=0,runs=0;
  const x=gen.float(-13.4,-9),toX=gen.float(-13.4,-9);
  // (the other walker is the crew or the droid; it may also pass through the middle deck the cat
  // enters or leaves at, as the droid does on its way between the outer decks)
  forAll(gen.record({from:gen.int(0,2),to:gen.int(0,2),through:gen.bool(.3),kind:gen.pick(['crew','droid']),catX:x,catToX:toX,crewX:x,crewToX:toX,catAt:gen.float(0,4),crewAt:gen.float(0,4),
    catLead:gen.float(0,4),crewLead:gen.float(0,4),catSpeed:gen.float(.4,.6),crewSpeed:gen.float(.6,1.4),catAfter:gen.bool(.5),delay:gen.float(0,3)}),
  ({from,to,through,kind,catX,catToX,crewX,crewToX,catAt,crewAt,catLead,crewLead,catSpeed,crewSpeed,catAfter,delay})=>{
    if(from===to)to=(from+1)%3;
    // (half the runs: Lucy reaches her start `delay` s after the other walker set off on its trip)
    if(catAfter){catLead=0;catAt=crewAt+crewLead+delay;}
    // (through: between the outer decks, the same way as the cat)
    const [otherFrom,otherTo]=through?(to>from?[0,2]:[2,0]):[from,to];
    runs++;
    const stairs=new CabinStairs({right:true});
    const cat={agent:{onStairTrip:()=>true,stairKind:'cat'},kind:'cat',trip:stairs.trip(from,to,catX,catToX,{fromZ:CAT_PORT.walkZ,toZ:CAT_PORT.walkZ}),speed:catSpeed,plan:catAt,at:catAt+catLead};
    const crew={agent:{onStairTrip:()=>true},kind,trip:stairs.trip(otherFrom,otherTo,crewX,crewToX),speed:crewSpeed,plan:crewAt,at:crewAt+crewLead};
    assert.equal(crew.trip.direction,cat.trip.direction);
    const W=[cat,crew];let time=0,ahead=false;
    for(let i=0;i<300*60&&!W.every(w=>w.done);i++){
      stairs.update(1/60);time+=1/60;
      for(const w of W){
        if(w.done)continue;
        // (stairs not usable when it plans: it takes the ladder or its passage instead)
        if(!w.planned){if(time<w.plan)continue;w.planned=true;if(!stairs.available(w.agent,w.trip)){w.done=true;continue;}}
        if(!w.entered){
          if(time<w.at)continue;
          // (at the start, as CrewMotion/CatMotion.stairStep: the crew takes the ladder, the cat asks again
          // every second, CAT_STAIR_RETRY)
          if(stairs.blockedAtStart(w.agent,w.trip)){if(w.kind!=='cat')w.done=true;else w.at=time+1;continue;}
          stairs.enter(w.agent,w.kind,w.trip,0);w.entered=true;
        }
        const r=stairs.advance(w.agent,w.speed/60,1/60);
        if(r.stuck){stairs.giveUp(w.agent);w.done=true;continue;}
        if(stairs.walker(w.agent).t>=w.trip.length){stairs.leave(w.agent);w.done=true;}
      }
      // the soak's STAIR-SPACING: in one lane, the walker behind keeps the clearance minus 5 cm
      const live=[...stairs.walkers.values()];
      for(const a of live)for(const b of live){
        if(a===b||a.trip.direction!==b.trip.direction)continue;
        const me=stairs.position(a),p=stairs.position(b);if(Math.abs(p.y-me.y)>STAIR_TRAFFIC.height)continue;
        const dx=p.x-me.x,dz=p.z-me.z,along=dx*me.dx+dz*me.dz,across=Math.abs(dx*me.dz-dz*me.dx);
        if(along<=0||across>=STAIR_TRAFFIC.width)continue;
        ahead=true;
        if(a.waiting>=STAIR_TRAFFIC.patience||b.waiting>=STAIR_TRAFFIC.patience)continue;
        assert.ok(along>=STAIR_TRAFFIC.clearance.cat-.05,`${a.kind} ${along.toFixed(3)} m behind ${b.kind} at t=${time.toFixed(2)} s`);
      }
    }
    assert.ok(W.every(w=>w.done),'both leave the stairs');
    merged+=ahead;
  },{runs:300});
  assert.ok(merged>runs/4,`non-vacuous: the two shared a lane in ${merged} of ${runs} runs`);
});
