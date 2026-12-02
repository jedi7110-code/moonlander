// Property-based tests for bugs fixed in the stairs and their traffic (unit "stairs-ladder"):
// each test generalises the original example of a bug (ids in the test names, see
// docs/motion-invariants/stairs-ladder.md) to generated walkers, trips, timings and frame rates.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {forAll,gen} from './support/property.js';
import {CabinStairs,STAIR_TRAFFIC as T} from '../src/obs/stair-traffic.js';
import {stairTrip} from '../src/obs/stair-trip.js';
import {STAIRS,STAIR_FLIGHTS,STAIR_ROUTE_LENGTH as L,EXIT_START,StairTraffic,treadHeight,humanPace} from '../src/obs/stair-route.js';
import {HUMAN_STAIR_GAIT as G,humanSchedule,humanTripDistance,sampleHumanStairs} from '../src/obs/human-stair-gait.js';

const PAIRS=[[2,1],[1,0],[2,0],[1,2],[0,1],[0,2]],LANES=[.78,1.48,2.2];

// ---- Random traffic on the two towers: walkers that set off at random times and
// pause (held by the cabin, as the crew is while advanceCabinTraffic holds it),
// and people who are not on a trip walking across near the trips. Those who ask
// to pass (crew, droid, visitor) use blocksBystander; the cat never asks.
const walkerGen=pauses=>gen.record({pair:gen.pick(PAIRS),lane:gen.pick(LANES),kind:gen.pick(['crew','droid','cat']),
  speed:gen.float(.35,.9),start:gen.float(0,12),fromX:gen.float(-14,14),toX:gen.float(-14,14),pauseAt:gen.float(0,40),pauseFor:gen.pick(pauses)});
const bystanderGen=gen.record({of:gen.int(0,4),end:gen.bool(),u:gen.float(0,1),side:gen.pick([-1,1]),skew:gen.float(-1,1),
  speed:gen.pick([0,.4,.8]),start:gen.float(0,20),small:gen.bool(.2)});
const trafficGen=({pauses=[0,0,3,12,30],bystanders=2}={})=>gen.record({right:gen.bool(),dt:gen.pick([1/30,1/60,1/120]),
  walkers:gen.array(walkerGen(pauses),2,5),bystanders:gen.array(bystanderGen,0,bystanders)});
function simulate(c,observe,seconds=50){
  const stairs=new CabinStairs({right:c.right}),dt=c.dt;
  const walkers=c.walkers.map((w,id)=>({...w,id,state:'idle',trip:stairs.trip(...w.pair,w.fromX,w.toX,{fromZ:w.lane})}));
  const bys=c.bystanders.map((b,id)=>({...b,id:`b${id}`,pos:null,held:false}));
  stairs.bodies=()=>bys.filter(b=>b.pos).map(b=>({agent:b,...b.pos,small:b.small}));
  for(let f=0;f*dt<seconds;f++){
    const time=f*dt;stairs.update(dt);
    for(const b of bys){
      // (anchored on the floor part of one walker's trip, starting 2 m to its side)
      const w=walkers[b.of%walkers.length],at=b.end?w.trip.exitStart+b.u*(w.trip.length-w.trip.exitStart+1):b.u*w.trip.enterLength,p=w.trip.frame(at);
      if(time<b.start)continue;
      if(!b.pos){b.pos={x:p.x-p.dz*b.side*2+p.dx*b.skew,y:p.y,z:p.z+p.dx*b.side*2+p.dz*b.skew};b.dir={x:p.dz*b.side,z:-p.dx*b.side};}
      const to={x:b.pos.x+b.dir.x*b.speed*dt,y:b.pos.y,z:b.pos.z+b.dir.z*b.speed*dt};
      b.held=b.speed>0&&!b.small&&stairs.blocksBystander(b,b.pos,to,dt);
      if(!b.held&&b.speed>0)b.pos=to;
    }
    for(const w of walkers){
      if(w.state==='idle'&&time>=w.start){if(stairs.available(w,w.trip)){stairs.enter(w,w.kind,w.trip,0);w.state='on';}else w.start=time+1;}
      if(w.state!=='on')continue;
      const walker=stairs.walker(w),paused=time>=w.pauseAt&&time<w.pauseAt+w.pauseFor;
      const want=paused?0:w.speed*(w.kind==='crew'?w.trip.pace(walker.t,w.speed):1)*dt,before=walker.t,res=stairs.advance(w,want,dt);
      w.last={want,travel:res.travel,before};
      if(res.stuck){stairs.giveUp(w);w.state='ladder';continue;}
      if(walker.t>=w.trip.length){stairs.leave(w);w.state='done';}
    }
    observe?.({time,stairs,walkers,bys,dt});
  }
  return {walkers};
}
const onTrips=(stairs,walkers)=>walkers.filter(w=>w.state==='on').map(w=>({w,k:stairs.walker(w),p:stairs.position(stairs.walker(w))}));

// bug: STAIR-07 (deck-crossing holds of up to 150 s, and single-frame creeping)
// (a deck crossing as stair-traffic.js draws it: `${side}:${deck}`)
const crossingOf=p=>{const x=Math.abs(p.x);if(x<11.6||x>13.45)return null;const deck=[6.784,3.392,0].findIndex(y=>Math.abs(p.y-y)<.06);return deck<0?null:`${Math.sign(p.x)}:${deck}`;};
// Watches the crossing holds of every walker: no hold beyond crossingLimit, and a walker let go
// into a crossing is not held by a crossing again before it is in that crossing (no creeping).
function crossingWatch(){
  const state=new Map();
  return ({stairs,walkers,dt})=>{
    for(const {w,k} of onTrips(stairs,walkers)){
      const wait=k.crossingWait??0,s=state.get(w)??{prev:0,into:null};
      assert.ok(wait<=T.crossingLimit+dt+1e-9,`${w.kind} on ${w.trip.key} held ${wait.toFixed(2)} s at a crossing`);
      // (`into`: the crossing just ahead when the walker was let go; forgotten once it is no longer ahead)
      const here=crossingOf(w.trip.frame(k.t)),ahead=crossingOf(w.trip.frame(k.t+w.last.want+.35)),held=wait>s.prev;
      if(s.into!==null&&(ahead!==s.into||here===s.into))s.into=null;
      if(held)assert.ok(s.into===null,`${w.kind} on ${w.trip.key} held again at t=${k.t.toFixed(2)} before reaching the crossing it was let into (creeping)`);
      else if(s.prev>0&&w.last.travel>0&&stairs.crossingUsers(k,0).length)s.into=ahead; // (let go while the crossing is still in use)
      s.prev=wait;state.set(w,s);
    }
  };
}
test('bug: STAIR-07 - in random traffic a deck crossing holds a walker no longer than crossingLimit, and never again before it is in the crossing',()=>{
  forAll(trafficGen(),c=>{simulate(c,crossingWatch());},{runs:40});
});
// Every trip, and the stretches of it inside a deck crossing (travel t ranges).
const TRIPS=PAIRS.flatMap(pair=>LANES.map(lane=>stairTrip(...pair,{fromZ:lane})));
const crossingSpans=trip=>{const spans=[];let open=null;
  for(let t=0;t<=trip.length;t+=.02){const c=crossingOf(trip.frame(t));if(c&&!open)open={c,t0:t};if((!c||c!==open?.c)&&open){spans.push({...open,t1:t});open=c?{c,t0:t}:null;}}
  if(open)spans.push({...open,t1:trip.length});return spans;};
const role=(trip,crossing)=>{const deck=+crossing.split(':')[1];return trip.fromFloor===deck?'enter':trip.toFloor===deck?'exit':`through${trip.direction}`;};
test('bug: STAIR-07 - a walker coming to a deck crossing that someone of another stream stands or walks in waits there at most crossingLimit, without creeping',()=>{
  const g=gen.record({walker:gen.int(0,TRIPS.length-1),span:gen.int(0,5),before:gen.float(.4,1.5),other:gen.int(0,TRIPS.length-1),at:gen.float(0,1),
    kinds:gen.tuple(gen.pick(['crew','droid','cat']),gen.pick(['crew','droid','cat'])),otherFirst:gen.bool(),moving:gen.bool(),speed:gen.float(.3,.8),dt:gen.pick([1/30,1/60,1/120])});
  let cases=0;
  forAll(g,c=>{
    const trip=TRIPS[c.walker],entries=crossingSpans(trip).filter(s=>s.t0>.5);if(!entries.length)return;
    const span=entries[c.span%entries.length];
    // someone of another stream inside that crossing
    const otherTrip=TRIPS[c.other],inside=crossingSpans(otherTrip).filter(s=>s.c===span.c&&role(otherTrip,s.c)!==role(trip,s.c));if(!inside.length)return;
    const o=inside[0],stairs=new CabinStairs(),me={id:'me'},other={id:'other'};cases++;
    const enter=()=>stairs.enter(me,c.kinds[0],trip,Math.max(0,span.t0-c.before));
    if(c.otherFirst){stairs.enter(other,c.kinds[1],otherTrip,o.t0+c.at*(o.t1-o.t0));enter();}else{enter();stairs.enter(other,c.kinds[1],otherTrip,o.t0+c.at*(o.t1-o.t0));}
    const walkers=[{...me,state:'on',trip,kind:c.kinds[0]}],watch=crossingWatch();
    stairs.walkers.get(me).agent=me;walkers[0]=me;Object.assign(me,{state:'on',trip,kind:c.kinds[0]});
    for(let t=0;t<T.crossingLimit+4;t+=c.dt){
      stairs.update(c.dt);const k=stairs.walker(me),want=c.speed*c.dt,before=k.t,res=stairs.advance(me,want,c.dt);me.last={want,travel:res.travel,before};
      const w=stairs.walker(other);if(c.moving)w.waiting=0;else stairs.advance(other,0,c.dt); // walks on the spot, or stands
      watch({stairs,walkers,dt:c.dt});
      if(k.t>=trip.length)break;
    }
  },{runs:300});
  assert.ok(cases>60,`${cases} crossing encounters generated`);
});

// bug: STAIR-13 (the yield rule let walkers pass through each other at the middle landing), and
// the same rule letting an earlier walker walk through a later one that had stopped behind a third
test('bug: STAIR-13 - two walkers on trips at the same height never come closer than 0.4 m while nobody uses the patience escape',()=>{
  // (pauses shorter than T.patience, so nobody walks on through a walker that stands for good;
  // opposite lanes are 0.64 m apart, and the earliest walker of a ring passes the one that stopped at 0.43 m or more)
  forAll(trafficGen({pauses:[0,0,1,3],bystanders:0}),c=>{
    simulate(c,({stairs,walkers})=>{
      const on=onTrips(stairs,walkers);
      for(let i=0;i<on.length;i++)for(let j=i+1;j<on.length;j++){
        const a=on[i],b=on[j];if(Math.abs(a.p.y-b.p.y)>.3)continue;
        assert.ok(!a.k.pushing&&!b.k.pushing,'no patience escape expected with short pauses');
        const d=Math.hypot(a.p.x-b.p.x,a.p.z-b.p.z);
        assert.ok(d>=.4,`${a.w.kind} on ${a.w.trip.key} at ${a.k.t.toFixed(2)} and ${b.w.kind} on ${b.w.trip.key} at ${b.k.t.toFixed(2)} are ${d.toFixed(3)} m apart`);
      }
    });
  },{runs:60});
});

// bug: STAIR-13 (the earlier walker passed through one that had stopped in its first metre and could still turn back)
// (Beyond its first metre a walker no longer gives up, and the earliest walker of a ring then
// passes it: accepted, see invariant SL-05 in docs/motion-invariants/stairs-ladder.md.)
test('bug: STAIR-13 - a walker leaving the stairs does not pass through one held in its first metre at the entrance: that one gives up instead',()=>{
  const g=gen.map(gen.record({entering:gen.pick(PAIRS),other:gen.int(0,1),lanes:gen.tuple(gen.pick(LANES),gen.pick(LANES)),back:gen.float(0,2.5),at:gen.float(0,1),
    kinds:gen.tuple(gen.pick(['crew','droid','cat']),gen.pick(['crew','droid','cat'])),speeds:gen.tuple(gen.float(.3,.8),gen.float(.3,.8)),dt:gen.pick([1/30,1/60,1/120])}),
    c=>({...c,leaving:[[0,1,2].filter(f=>f!==c.entering[0])[c.other],c.entering[0]]}));
  let rings=0;
  forAll(g,c=>{
    // the walker leaving onto a deck entered first; the other stands in its first metre on the same deck
    const A=stairTrip(...c.leaving,{fromZ:c.lanes[0]}),B=stairTrip(...c.entering,{fromZ:c.lanes[1]}),stairs=new CabinStairs(),a={},b={};
    stairs.enter(a,c.kinds[0],A,Math.max(0,A.exitStart-c.back));stairs.enter(b,c.kinds[1],B,c.at*T.turnBack);
    // (b has walked there: one that has not yet set off waits for a outside instead, see the next test)
    const wa=stairs.walker(a),wb=stairs.walker(b);wb.from=-1;
    const gap=()=>{const p=stairs.position(wa),q=stairs.position(wb);return Math.abs(p.y-q.y)<.3?Math.hypot(p.x-q.x,p.z-q.z):Infinity;};
    if(gap()<.6)return; // (not generated on top of each other)
    let gaveUp=false,ring=false;
    for(let t=0;t<30&&stairs.walker(a);t+=c.dt){
      stairs.update(c.dt);stairs.advance(a,c.speeds[0]*c.dt,c.dt);if(wa.t>=A.length)stairs.leave(a);
      if(!gaveUp){const r=stairs.advance(b,c.speeds[1]*c.dt,c.dt);if(r.stuck){stairs.giveUp(b);gaveUp=true;}}
      ring||=stairs.blockers(wa,.02).some(x=>x.other===wb)&&stairs.blockers(wb,.02).some(x=>x.other===wa);
      if(!gaveUp&&stairs.walker(a)&&wb.t<T.turnBack)assert.ok(gap()>=.4,`passed at ${gap().toFixed(3)} m`);
    }
    if(ring)rings++;
    assert.ok(gaveUp||!stairs.walker(a),'the two do not hold each other for good');
  },{runs:1500});
  assert.ok(rings>30,`${rings} entrance rings generated`);
});

// bug: STAIR-17 (soak seeds 73 and 75 of the busy-ladder change: on the middle deck the up and the
// down ways in and out of the stairs run head-on along one landing line; Milo setting off from the
// aisle there and Lucy coming the other way held each other, and the earlier walked through him)
test('bug: STAIR-17 - one setting off from the aisle waits for a walker coming the other way along the middle landing: never closer than 0.4 m, and it does not give up while that one moves',()=>{
  const g=gen.record({mine:gen.pick([[1,0],[1,2]]),theirs:gen.int(0,1),lanes:gen.tuple(gen.pick(LANES),gen.pick(LANES)),ahead:gen.float(0,1.5),
    kinds:gen.tuple(gen.pick(['crew','droid','cat']),gen.pick(['crew','droid','cat'])),speeds:gen.tuple(gen.float(.35,.8),gen.float(.35,.8)),dt:gen.pick([1/30,1/60,1/120])});
  let waits=0;
  forAll(g,c=>{
    // the other: going in from the middle deck the other way, or coming out onto it the other way
    const down=c.mine[1]===2,other=c.theirs===0?[1,down?0:2]:[down?2:0,1];
    const A=stairTrip(...c.mine,{fromZ:c.lanes[0]}),B=stairTrip(...other,{fromZ:c.lanes[1],toZ:c.lanes[1]}),stairs=new CabinStairs(),a={},b={};
    stairs.enter(b,c.kinds[1],B,c.theirs===0?c.ahead:Math.max(0,B.exitStart-c.ahead));stairs.enter(a,c.kinds[0],A,0);
    const wa=stairs.walker(a),wb=stairs.walker(b);
    {const p=stairs.position(wa),q=stairs.position(wb);if(Math.abs(p.y-q.y)<.3&&Math.hypot(p.x-q.x,p.z-q.z)<.6)return;} // (not generated on top of each other)
    let gaveUp=false,waited=false;
    for(let t=0;t<90&&(stairs.walker(a)||stairs.walker(b));t+=c.dt){
      stairs.update(c.dt);
      if(stairs.walker(b)){stairs.advance(b,c.speeds[1]*c.dt,c.dt);if(wb.t>=B.length)stairs.leave(b);}
      if(stairs.walker(a)){const r=stairs.advance(a,c.speeds[0]*c.dt,c.dt);waited||=r.waiting&&wa.t===0;if(r.stuck){stairs.giveUp(a);gaveUp=wb.waiting<T.yieldAfter;}else if(wa.t>=A.length)stairs.leave(a);}
      if(stairs.walker(a)&&stairs.walker(b)){
        const p=stairs.position(wa),q=stairs.position(wb);
        if(Math.abs(p.y-q.y)<.3)assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=.4,`${Math.hypot(p.x-q.x,p.z-q.z).toFixed(3)} m apart`);
      }
    }
    if(waited)waits++;
    // (it gives up only for one that has stopped, at its own start perhaps: a jam)
    assert.ok(!gaveUp,'the one setting off waits for the other to go by while it moves');
    assert.ok(!stairs.walker(a)&&!stairs.walker(b),'both get through (or the one setting off gives up)');
  },{runs:400});
  assert.ok(waits>40,`${waits} waits at the entrance generated`);
});

// bug: STAIR-18 (120-min soak seed 25 after the busy-ladder change: the droid leaving its dock across
// the crew lane stopped at the edge of Milo's way off the top of the left stairs; the way, measured
// at samples 0.1 m apart that slid along it as he walked on, read the droid out of it and then in it,
// so it walked on in front of him, and the two held each other until he pushed by at 0.187 m)
test('bug: STAIR-18 - a bystander stopped at the edge of a walker\'s way stays there while the walker goes by: neither comes closer than 0.4 m',()=>{
  const g=gen.record({left:gen.float(1.2,4),delay:gen.float(0,2.5),speed:gen.float(.6,1),walk:gen.float(.6,1.1),dockX:gen.float(-12.05,-11.75),dt:gen.pick([1/30,1/60,1/120])});
  let stops=0;
  forAll(g,c=>{
    const trip=stairTrip(1,0),stairs=new CabinStairs(),W={},B={};
    stairs.enter(W,'crew',trip,Math.max(0,trip.length-c.left));
    let pos={x:c.dockX,y:trip.to.y,z:-.52},closest=9,stopped=false;stairs.bodies=()=>[{agent:B,...pos}];
    for(let t=0;t<30&&(stairs.walker(W)||pos.z<1.48);t+=c.dt){
      stairs.update(c.dt);
      if(t>=c.delay&&pos.z<1.48){const to={...pos,z:Math.min(1.48,pos.z+c.speed*c.dt)};if(stairs.blocksBystander(B,pos,to,c.dt))stopped=true;else pos=to;}
      if(stairs.walker(W)){stairs.advance(W,c.walk*c.dt,c.dt);const w=stairs.walker(W);if(w.t>=trip.length)stairs.leave(W);
        else{const p=stairs.position(w);if(Math.abs(p.y-pos.y)<.3)closest=Math.min(closest,Math.hypot(p.x-pos.x,p.z-pos.z));}}
    }
    if(stopped)stops++;
    assert.ok(!stairs.walker(W)&&pos.z>=1.48,'both get through');
    assert.ok(closest>=.4,`${closest.toFixed(3)} m apart`);
  },{runs:400});
  assert.ok(stops>40,`${stops} stops at the edge generated`);
});

// bug: STAIR-15 (trip walkers and bystanders passed through each other next to the tower)
test('bug: STAIR-15, SL-25 - a trip walker and someone who asks to pass stay 0.4 m apart, and a walker never steps closer than its spacing to anyone, until a limit has run out',()=>{
  forAll(trafficGen({pauses:[0,0,1,3]}),c=>{
    const spent=new Set();
    simulate(c,({stairs,walkers,bys})=>{
      for(const {w,k} of onTrips(stairs,walkers))if((k.bodyWait??0)>=T.body.limit-1e-9||k.pushing)spent.add(w);
      for(const b of bys)if((stairs.gaveWay.get(b)?.waited??0)>=T.body.limit-1e-9)spent.add(b);
      for(const b of bys)if(b.pos)for(const {w,k,p} of onTrips(stairs,walkers)){
        if(spent.has(w)||spent.has(b)||Math.abs(p.y-b.pos.y)>.3)continue;
        const d=Math.hypot(p.x-b.pos.x,p.z-b.pos.z);
        if(!b.small)assert.ok(d>=T.body.brush-1e-3,`${w.kind} on ${w.trip.key} and a bystander ${d.toFixed(3)} m apart`);
        // the walker's own step: never into the spacing it keeps (the cat walks where it likes)
        if(w.last.travel>0){
          const from=w.trip.frame(w.last.before),r=b.small?T.body.cat:T.body.space,was=Math.hypot(from.x-b.pos.x,from.z-b.pos.z),now=Math.hypot(p.x-b.pos.x,p.z-b.pos.z);
          assert.ok(!(now<r&&now<was-1e-9),`${w.kind} stepped to ${now.toFixed(3)} m of a bystander`);
        }
      }
    });
  },{runs:50});
});

// bug: STAIR-16 (a walker and a bystander held each other for 10 s, then passed through)
// A bystander comes toward a straight stretch of a trip ahead of the walker: across it at any angle,
// or against the walker beside its way (as at the incinerator), stopping at a random spot.
function straightEncounter(c,{walkerHeld,byHeld}){
  const trip=stairTrip(...c.pair,{fromZ:c.lane}),t0=trip.exitStart+c.u*Math.max(0,trip.length-trip.exitStart);
  const A=trip.frame(t0),E=trip.frame(t0+c.ahead+1.5);
  if(Math.abs(A.dx-E.dx)+Math.abs(A.dz-E.dz)>1e-6)return false; // (only straight stretches: see SL-26 for curves)
  const X=trip.frame(t0+c.ahead),n={x:X.dz*c.side,z:-X.dx*c.side};
  const across=c.angle!==undefined,ca=Math.cos(c.angle??0),sa=Math.sin(c.angle??0)*c.side;
  const dir=across?{x:X.dx*ca-X.dz*sa,z:X.dz*ca+X.dx*sa}:{x:-X.dx,z:-X.dz};
  let pos=across?{x:X.x-dir.x*c.offset,y:X.y,z:X.z-dir.z*c.offset}:{x:X.x+n.x*c.lat,y:X.y,z:X.z+n.z*c.lat},walked=0;
  const stairs=new CabinStairs(),W={},B={};stairs.enter(W,c.kind,trip,t0);stairs.bodies=()=>[{agent:B,...pos}];
  for(let f=0;f*c.dt<20&&stairs.walker(W);f++){
    stairs.update(c.dt);let held=false;
    if(f*c.dt>=c.delay&&walked<c.stopAt){const to={x:pos.x+dir.x*c.speed*c.dt,y:pos.y,z:pos.z+dir.z*c.speed*c.dt};held=stairs.blocksBystander(B,pos,to,c.dt);if(!held){pos=to;walked+=c.speed*c.dt;}}
    const k=stairs.walker(W),r=stairs.advance(W,c.walk*c.dt,c.dt);
    walkerHeld(r.travel===0&&k.bodyAt===stairs.time,held,k);
    if(k.t>=trip.length)stairs.leave(W);
  }
  return true;
}
test('bug: STAIR-16 - a bystander crossing or passing a straight stretch of a trip and the walker on it never hold each other',()=>{
  const common={pair:gen.pick(PAIRS),lane:gen.pick(LANES),kind:gen.pick(['crew','droid','cat']),u:gen.float(0,1),side:gen.pick([-1,1]),
    speed:gen.float(.3,.9),walk:gen.float(.3,.8),delay:gen.float(0,4),dt:gen.pick([1/30,1/60,1/120])};
  const check=c=>straightEncounter(c,{walkerHeld:(walker,bystander,k)=>assert.ok(!(walker&&bystander),`the ${c.kind} and the bystander hold each other at t=${k.t.toFixed(2)}`)});
  let crossings=0,passes=0;
  forAll(gen.record({...common,ahead:gen.float(.6,3),offset:gen.float(.9,3),angle:gen.float(Math.PI/6,5*Math.PI/6),stopAt:gen.constant(Infinity)}),c=>{if(check(c))crossings++;},{runs:1500});
  forAll(gen.record({...common,ahead:gen.float(1,4),lat:gen.float(.42,1.2),stopAt:gen.float(0,4)}),c=>{if(check(c))passes++;},{runs:3000});
  assert.ok(crossings>300&&passes>500,`${crossings} crossings and ${passes} passes generated`);
});

// bug: STAIR-19 (a hold counter not reset when an agent stops asking spent the limit of the next hold)
test('bug: STAIR-19 - after a pause of at least 0.25 s without being held, a new hold gets the whole limit, for bystanders and for walkers',()=>{
  const B=T.body,trip=stairTrip(1,2);
  // (a first hold shorter than the limit, which it would otherwise end by walking on)
  forAll(gen.record({first:gen.float(0,7),gap:gen.float(.26,3),dt:gen.pick([1/30,1/60,1/120]),kind:gen.pick(['crew','droid'])}),({first,gap,dt,kind})=>{
    // a bystander walking up behind a standing walker: held at giveWay
    {
      const stairs=new CabinStairs(),walker={},other={},p=trip.frame(trip.exitStart+1);
      stairs.enter(walker,kind,trip,trip.exitStart+1);
      const at=d=>({x:p.x-p.dx*d,y:p.y,z:p.z-p.dz*d}),ask=()=>{stairs.update(dt);return stairs.blocksBystander(other,at(.6),at(.59),dt);};
      for(let t=0;t<first;t+=dt)ask();
      for(let t=0;t<gap;t+=dt)stairs.update(dt); // not asking (doing something else)
      let held=0;for(let t=0;t<B.limit+3;t+=dt)if(ask())held+=dt;
      assert.ok(Math.abs(held-B.limit)<=2*dt+1e-9,`a bystander holds ${held.toFixed(2)} s on its second approach`);
    }
    // a walker coming up to someone standing in its way, held by something else in between
    {
      const stairs=new CabinStairs(),walker={},other={},at=trip.frame(trip.exitStart+1.2);
      stairs.bodies=()=>[{agent:other,x:at.x,y:at.y,z:at.z}];
      stairs.enter(walker,kind,trip,trip.exitStart+.1);
      const step=want=>{stairs.update(dt);const before=stairs.walker(walker).t;stairs.advance(walker,want,dt);return stairs.walker(walker).t===before;};
      for(let t=0;t<4;t+=dt)step(.01); // reaches the bystander and starts its count
      for(let t=0;t<first;t+=dt)step(.01);
      for(let t=0;t<gap;t+=dt)step(0); // stands for another reason
      let held=0;for(let t=0;t<B.limit+3;t+=dt)if(step(.01))held+=dt;else break;
      assert.ok(Math.abs(held-B.limit)<=2*dt+1e-9,`the walker waits ${held.toFixed(2)} s on its second hold`);
    }
  },{runs:60});
});

// bug: SL-01 (latent: the patience escape crept 11 mm every 20 s behind a walker that stands for good)
test('bug: SL-01 - a walker that has waited T.patience behind someone who stands for good walks on at its own pace',()=>{
  forAll(gen.record({pair:gen.pick(PAIRS),lane:gen.pick(LANES),kind:gen.pick(['crew','droid','cat']),at:gen.float(.5,1),gap:gen.float(.3,.9),speed:gen.float(.3,.8),dt:gen.pick([1/30,1/60,1/120])}),c=>{
    const trip=stairTrip(...c.pair,{fromZ:c.lane}),stairs=new CabinStairs(),me={},blocker={};
    const t0=trip.enterLength+c.at*(trip.exitStart-trip.enterLength-2);
    stairs.enter(me,c.kind,trip,t0);stairs.enter(blocker,'crew',trip,t0+c.gap); // (registered later, never advances)
    if(!stairs.blockers(stairs.walker(me),.01).length)return;
    for(let t=0;t<T.patience+6;t+=c.dt){stairs.update(c.dt);stairs.advance(me,c.speed*c.dt,c.dt);}
    const moved=stairs.walker(me).t-t0;
    assert.ok(moved>c.speed*4,`moved ${moved.toFixed(3)} m in the 6 s after its patience ran out`);
  },{runs:60});
});

// bug: SL-24 (found here: the yield rule let the earliest walker walk through a later one that had
// stopped behind a third, standing walker, and come to stand on the same spot)
test('bug: SL-24 - in a queue behind a standing walker nobody walks through the one in front of it',()=>{
  forAll(gen.record({pair:gen.pick(PAIRS),lane:gen.pick(LANES),kind:gen.pick(['crew','droid','cat']),at:gen.float(0,1),gaps:gen.tuple(gen.float(.75,.95),gen.float(.75,.95)),
    stand:gen.float(1,T.patience-1),speed:gen.float(.3,.8),dt:gen.pick([1/30,1/60,1/120])}),c=>{
    const trip=stairTrip(...c.pair,{fromZ:c.lane}),stairs=new CabinStairs(),tail={},middle={},head={};
    const t0=trip.enterLength+.2+c.at*Math.max(0,trip.exitStart-trip.enterLength-2.5);
    // the walker at the back entered first, the one standing at the front last
    stairs.enter(tail,c.kind,trip,t0);stairs.enter(middle,c.kind,trip,t0+c.gaps[0]);stairs.enter(head,c.kind,trip,t0+c.gaps[0]+c.gaps[1]);
    const gap=(a,b)=>{const p=stairs.position(stairs.walker(a)),q=stairs.position(stairs.walker(b));return Math.hypot(p.x-q.x,p.z-q.z);};
    const start=gap(tail,middle);
    for(let t=0;t<c.stand;t+=c.dt){
      stairs.update(c.dt);stairs.advance(head,0,c.dt);stairs.advance(middle,c.speed*c.dt,c.dt);stairs.advance(tail,c.speed*c.dt,c.dt);
      assert.ok(gap(tail,middle)>=Math.min(start,.6)-1e-9,`the first walker came ${gap(tail,middle).toFixed(3)} m to the one that stopped behind the standing walker`);
    }
  },{runs:80});
});

// ---- The crew's footfall schedule on cabin trips

// bug: STAIR-04 (the schedule threw at health-reduced speeds and froze the cabin; backward steps)
test('bug: STAIR-04 - the footfall schedule builds for every speed, arrival phase, trip and mirror: strictly later steps, alternating feet, never a step back',()=>{
  forAll(gen.record({pair:gen.pick(PAIRS),lane:gen.pick(LANES),speed:gen.float(.3,1.5),entry:gen.float(0,5),mirror:gen.bool()}),c=>{
    const steps=humanSchedule(stairTrip(...c.pair,{fromZ:c.lane}),{speed:c.speed,entry:c.entry,mirror:c.mirror});
    for(let k=1;k<steps.length;k++){
      assert.ok(steps[k].t>steps[k-1].t,`step ${k} not later`);
      assert.equal(steps[k].side,-steps[k-1].side,`feet do not alternate at ${k}`);
      if(steps[k].w!=null&&steps[k-1].w!=null)assert.ok(steps[k].w>steps[k-1].w-1e-9,`step ${k} lands behind the one before`);
      if(k>=2&&steps[k].w!=null&&steps[k-2].w!=null)assert.ok(steps[k].w>steps[k-2].w,`foot ${steps[k].side} steps back at ${k}`);
    }
    assert.ok(steps.distance(steps.at(-1).t)>steps.distance(steps[0].t),'the walk counter runs forward');
  },{runs:40});
});

// bug: STAIR-05 (the schedule cache grew without bound), SL-15 (its key ignored the exact speed, so
// a trip's walk counter depended on which nearby speed had asked first)
test('bug: STAIR-05, SL-15 - trip schedules depend only on their inputs, whatever was asked before, and only the last 48 are kept',async()=>{
  const fresh=async tag=>import(`../src/obs/human-stair-gait.js?pbt-${tag}`);
  const g=gen.record({pair:gen.pick(PAIRS),speed:gen.float(.5,1.2),near:gen.float(-.0004,.0004),entry:gen.float(0,3),
    others:gen.array(gen.record({pair:gen.pick(PAIRS),speed:gen.float(.5,1.2)}),0,6),t:gen.float(0,12)});
  const cases=[];forAll(g,c=>{cases.push(c);},{runs:12});
  for(const [i,c] of cases.entries()){
    const [primed,clean]=await Promise.all([fresh(`a${i}`),fresh(`b${i}`)]),trip=stairTrip(...c.pair);
    // the primed instance first serves a nearby speed (same to 3 decimals) and some others
    primed.humanTripDistance(trip,c.t,{speed:c.speed+c.near,entry:c.entry});
    for(const o of c.others)primed.humanTripDistance(stairTrip(...o.pair),1,{speed:o.speed,entry:0});
    const t=Math.min(c.t,trip.length);
    assert.equal(primed.humanTripDistance(trip,t,{speed:c.speed,entry:c.entry}),clean.humanTripDistance(trip,t,{speed:c.speed,entry:c.entry}),
      `the walk counter depends on what was asked before (${JSON.stringify(c)})`);
  }
  // the cache: a schedule is kept while fewer than 48 others are made after it, and no longer
  // (the other speeds are all distinct from each other and from the kept one, so each is a new entry)
  const trip=stairTrip(2,1),walk={speed:.8,entry:0,mirror:false},first=humanSchedule(trip,walk);
  const before=Array.from({length:47},(_,i)=>.3+i*.001),after=Array.from({length:48},(_,i)=>1.3+i*.001);
  assert.equal(new Set([walk.speed,...before,...after]).size,1+47+48,'distinct cache keys');
  for(const speed of before)humanSchedule(trip,{speed,entry:0,mirror:false});
  assert.equal(humanSchedule(trip,walk),first,'kept among the last 48');
  for(const speed of after)humanSchedule(trip,{speed,entry:0,mirror:false});
  assert.notEqual(humanSchedule(trip,walk),first,'dropped after 48 others');
  // (a cabin trip without its walk is refused, rather than failing inside the schedule)
  assert.throws(()=>humanSchedule(trip),{name:'TypeError',message:/needs its walk/});
  void humanTripDistance;
});

// ---- The crew on the stair study (human-stair-gait.js on the whole route)
const REACH=.435+Math.hypot(.425,.013);
function soleExtremes(pose){
  const {heel,toe,sole}=G.foot,fx=Math.sin(pose.yaw),fz=Math.cos(pose.yaw),c=Math.cos(pose.pitch),s=Math.sin(pose.pitch);
  const point=along=>new Vector3(pose.ankle.x+fx*(along*c-sole*s),pose.ankle.y-sole*c-along*s,pose.ankle.z+fz*(along*c-sole*s));
  return {heel:point(-heel),toe:point(toe)};
}
// the stair surface under a point (independent of the gait's own groundAt)
function surface(p,foot){
  let best=-Infinity;
  for(const f of STAIR_FLIGHTS){
    if(Math.abs(p.z-f.a[2])>STAIRS.width/2+.1)continue;
    const d=(p.x-f.a[0])*f.sign;if(d<-1.2||d>f.run+1.2)continue;
    const h=treadHeight(f,d);if(h<=p.y+.3)best=Math.max(best,h);
  }
  return best>-Infinity?best:foot.ground;
}
const studyPose=gen.record({direction:gen.pick([1,-1]),s:gen.float(0,L),exit:gen.float(0,1),walkingOff:gen.bool(.2)});
const sampleAt=({direction,s,exit,walkingOff})=>sampleHumanStairs(walkingOff?{s:direction>0?L:0,direction,wait:Infinity,exit}:{s,direction,wait:0});

// bug: HSTAIR-01 (the pelvis followed the lower foot: a riser-high jump going up, a drop going down)
test('bug: HSTAIR-01 - on the stair study the pelvis rises and falls no faster than 0.7 m/s and no sole goes into a tread',()=>{
  forAll(gen.record({direction:gen.pick([1,-1]),s:gen.float(0,L)}),({direction,s})=>{
    const a=sampleHumanStairs({s,direction,wait:0}),next=Math.min(L,Math.max(0,s+direction*.66*humanPace(s,direction)/60));
    const b=sampleHumanStairs({s:next,direction,wait:0}),vy=Math.abs(b.pelvis.y-a.pelvis.y)*60;
    assert.ok(vy<=.7,`pelvis ${vy.toFixed(2)} m/s vertically at s=${s.toFixed(3)}`);
    for(const f of a.feet){const {heel,toe}=soleExtremes(f);for(let k=0;k<=10;k++){const p=heel.clone().lerp(toe,k/10);assert.ok(p.y-surface(p,f)>-1e-6,`sole ${((surface(p,f)-p.y)*1000).toFixed(1)} mm into the stair at s=${s.toFixed(3)}`);}}
  },{runs:400});
});

// bug: HSTAIR-02 (a speed pop where the exit curve met the walk-off, and slow-motion steps)
test('bug: HSTAIR-02 - walked at any frame rate from anywhere on the route, the pelvis never changes speed faster than 4 m/s^2, also over the route end and the walk-off',()=>{
  forAll(gen.record({direction:gen.pick([1,-1]),from:gen.float(0,L-.05),dt:gen.pick([1/120,1/60,1/45,1/30])}),({direction,from,dt})=>{
    const traffic=new StairTraffic();traffic.agents=[{id:'human',s:direction>0?from:L-from,direction,speed:.66,wait:0}];const agent=traffic.agents[0];
    const n=Math.max(1,Math.round(.05/dt)),past=[];let speed=null;
    for(let f=0;f<40/dt&&!(agent.exit>=1);f++){
      traffic.update(dt);const p=sampleHumanStairs(agent).pelvis;past.push(p);
      if(past.length<=n)continue;
      const q=past[past.length-1-n],v=Math.hypot(p.x-q.x,p.z-q.z)/(n*dt);
      if(speed!==null)assert.ok(Math.abs(v-speed)/dt<=4,`speed ${speed.toFixed(3)} -> ${v.toFixed(3)} m/s in one frame at s=${agent.s.toFixed(2)} exit=${agent.exit??0}`);
      speed=v;
    }
  },{runs:24});
});

// bug: HSTAIR-03 (a too wide lane offset on the exit curve twisted the hips 68 deg and crossed the boots)
test('bug: HSTAIR-03 - the boots never cut into each other and turn no more than 45 deg from the hips',()=>{
  const rect=f=>{const fx=Math.sin(f.yaw),fz=Math.cos(f.yaw),c=Math.cos(f.pitch),pts=[];
    for(const a of [-G.foot.heel*c,G.foot.toe*c])for(const w of [-.07,.07])pts.push([f.ankle.x+fx*a+fz*w,f.ankle.z+fz*a-fx*w]);return pts;};
  const overlap=(a,b)=>{let min=Infinity;
    for(const r of [a,b])for(const [i,j] of [[0,1],[0,2]]){
      const n=Math.hypot(r[j][0]-r[i][0],r[j][1]-r[i][1]),ax=[(r[j][0]-r[i][0])/n,(r[j][1]-r[i][1])/n];
      const pa=a.map(q=>q[0]*ax[0]+q[1]*ax[1]),pb=b.map(q=>q[0]*ax[0]+q[1]*ax[1]);
      min=Math.min(min,Math.min(Math.max(...pa),Math.max(...pb))-Math.max(Math.min(...pa),Math.min(...pb)));
    }
    return Math.max(0,min);};
  forAll(studyPose,pose=>{
    const sample=sampleAt(pose),[a,b]=sample.feet,low=f=>Math.min(soleExtremes(f).heel.y,soleExtremes(f).toe.y);
    if(Math.abs(low(a)-low(b))<=.19)assert.ok(overlap(rect(a),rect(b))<.01,`boots overlap at ${JSON.stringify(pose)}`);
    for(const f of sample.feet){
      const twist=Math.abs(Math.atan2(Math.sin(f.yaw-sample.pelvis.yaw),Math.cos(f.yaw-sample.pelvis.yaw)));
      assert.ok(twist<=Math.PI/4,`a foot turned ${(twist*180/Math.PI).toFixed(0)} deg from the hips at ${JSON.stringify(pose)}`);
    }
  },{runs:400});
});

// bug: HSTAIR-04 (the walk-off overstretched the leg: the IK fell 4.7-4.9 cm short)
test('bug: HSTAIR-04 - along the route and the walk-off a standing leg reaches its foot and a swinging one falls at most 3.5 cm short',()=>{
  forAll(studyPose,pose=>{
    const sample=sampleAt(pose);
    sample.feet.forEach((f,i)=>{
      const d=sample.hips[i].distanceTo(f.ankle)-REACH;
      assert.ok(d<=(f.planted?.002:.035),`${f.planted?'standing':'swinging'} leg ${(d*100).toFixed(1)} cm short at ${JSON.stringify(pose)}`);
    });
  },{runs:400});
});
void EXIT_START;

// bug: STAIR-23 step-back (round-2 review): giving the stairs up, the crew steps back along its
// entry stretch; that step must not bring it closer than its body space to someone standing off
// the trips, nor than the stair clearance to a walker behind it.
test('bug: STAIR-23 step-back - backHeld refuses a step back toward anyone within reach, and allows it otherwise',()=>{
  forAll(gen.record({pair:gen.pick([[2,1],[1,2],[1,0],[0,1]]),t:gen.float(.2,.98),gap:gen.float(.05,1.2),kind:gen.pick(['crew','cat']),behind:gen.pick(['body','walker'])}),c=>{
    const trip=stairTrip(...c.pair),stairs=new CabinStairs(),me={},other={};
    stairs.enter(me,'crew',trip,c.t);
    const back=Math.max(0,c.t-.01),from=trip.frame(c.t),to=trip.frame(back);
    // someone c.gap metres behind him, on the way he steps back along
    const dx=to.x-from.x,dz=to.z-from.z,l=Math.hypot(dx,dz)||1,p={x:from.x+dx/l*c.gap,y:from.y,z:from.z+dz/l*c.gap};
    let r;
    if(c.behind==='body'){stairs.bodies=()=>[{agent:other,...p,small:c.kind==='cat'}];r=c.kind==='cat'?T.body.cat:T.body.space;}
    else{stairs.enter(other,c.kind,trip,Math.max(0,c.t-c.gap));r=c.kind==='cat'?T.clearance.cat:T.clearance.default;
      const q=stairs.position(stairs.walker(other));p.x=q.x;p.y=q.y;p.z=q.z;}
    const before=Math.hypot(from.x-p.x,from.z-p.z),after=Math.hypot(to.x-p.x,to.z-p.z);
    assert.equal(stairs.backHeld(me,back),after<r&&after<before-1e-9);
  },{runs:300});
});
