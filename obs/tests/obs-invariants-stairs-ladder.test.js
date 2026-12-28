// Implicit invariants of the stairs and the ladder (unit "stairs-ladder"), checked exhaustively
// where the domain is finite and with generated inputs otherwise. Statuses, proofs and accepted
// counterexamples are in docs/motion-invariants/stairs-ladder.md (ids SL-xx).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {forAll,gen} from './support/property.js';
import {CabinStairs,STAIR_TRAFFIC as T} from '../src/obs/stair-traffic.js';
import {stairTrip,rightStairTrip,servedByRightTower} from '../src/obs/stair-trip.js';
import {STAIRS,STAIR_SEGMENTS,STAIR_ROUTE_LENGTH as L,EXIT_START,HUMAN_EXIT,humanExitPoint,stairPoint,walkPoint,STAIR_LANE,treadHeight} from '../src/obs/stair-route.js';
import {STAIR_TOWER} from '../src/obs/stair-tower.js';
import {droidStairFeet,droidStairPose} from '../src/obs/droid-stair-pose.js';
import {ladderPathsConflict,LADDER_BODY_CLEARANCE} from '../src/obs/ladder-traffic.js';
import {updateCabinClimb,applyCabinLadder,CABIN_LADDER,ladderStanceDepth} from '../src/obs/cabin-ladder.js';
import {crewWalkway} from '../src/obs/cabin-walkway.js';
import {createLucy} from '../src/obs/lucy.js';
import {sampleCatPath,catStudyPath} from '../src/obs/cat-stair-gait.js';
import {CABIN_FLOOR_Y,ladderApproachDepth,CABIN_AISLE} from '../src/obs/layout.js';
import {createMilo} from '../src/obs/characters.js';
import {MeshStandardMaterial} from 'three';

const PAIRS=[[2,1],[1,0],[2,0],[1,2],[0,1],[0,2]],LANES=[.78,1.48,2.2];
const TRIPS=[...PAIRS.flatMap(p=>[...LANES,.23,-.33].map(z=>stairTrip(...p,{fromZ:z}))),...[[1,2],[2,1]].flatMap(p=>LANES.map(z=>rightStairTrip(...p,{fromZ:z})))];

// ---- Stair traffic (stair-traffic.js)

// A small traffic simulation: walkers on random trips that pause for up to `pause` seconds.
function traffic(c,observe){
  const stairs=new CabinStairs({right:c.right});
  const walkers=c.walkers.map((w,id)=>({...w,id,state:'idle',trip:stairs.trip(...w.pair,w.fromX,w.toX,{fromZ:w.lane})}));
  for(let f=0;f*c.dt<c.seconds;f++){
    const time=f*c.dt;stairs.update(c.dt);
    for(const w of walkers){
      if(w.state==='idle'&&time>=w.start){if(stairs.available(w,w.trip)){stairs.enter(w,w.kind,w.trip,0);w.state='on';}else w.start=time+1;}
      if(w.state!=='on')continue;
      const k=stairs.walker(w),paused=time>=w.pauseAt&&time<w.pauseAt+w.pauseFor;
      const want=paused?0:w.speed*c.dt,before=k.t,res=stairs.advance(w,want,c.dt);
      w.last={want,travel:res.travel,before};
      if(res.stuck){stairs.giveUp(w);w.state='ladder';continue;}
      if(k.t>=w.trip.length){stairs.leave(w);w.state='done';}
    }
    observe?.({time,stairs,walkers});
  }
  return walkers;
}
const trafficGen=pauses=>gen.record({right:gen.bool(),dt:gen.pick([1/30,1/60,1/120]),seconds:gen.constant(70),
  walkers:gen.array(gen.record({pair:gen.pick(PAIRS),lane:gen.pick(LANES),kind:gen.pick(['crew','droid','cat']),speed:gen.float(.35,.9),
    start:gen.float(0,12),fromX:gen.float(-14,14),toX:gen.float(-14,14),pauseAt:gen.float(0,30),pauseFor:gen.pick(pauses)}),2,5)});

// SL-06 (PROVED; checked here too): advance never moves a walker back nor further than asked
test('SL-06 - advance returns 0 <= travel <= max(0, want) and moves the walker by exactly that',()=>{
  forAll(trafficGen([0,3,12]),c=>{
    traffic(c,({stairs,walkers})=>{for(const w of walkers)if(w.last&&w.state==='on'){
      assert.ok(w.last.travel>=0&&w.last.travel<=Math.max(0,w.last.want)+1e-12,`travel ${w.last.travel} for ${w.last.want}`);
      assert.ok(Math.abs(stairs.walker(w).t-w.last.before-w.last.travel)<1e-12);w.last=null;}});
  },{runs:25});
  // a walker not registered goes on as asked (want may even be negative)
  const stairs=new CabinStairs();assert.deepEqual(stairs.advance({},.3,1/60),{travel:.3,waiting:false,stuck:false});
});

// SL-01 (COUNTEREXAMPLE-FIXED), SL-05 (PROPERTY-TESTED): nobody who wants to walk stands for good
test('SL-01, SL-05 - in any traffic a walker that wants to move stands at most T.patience at a time, and every trip ends',()=>{
  forAll(trafficGen([0,3,12,30]),c=>{
    const stand=new Map();
    const walkers=traffic({...c,seconds:110},({walkers})=>{for(const w of walkers)if(w.state==='on'&&w.last){
      const s=w.last.want>0&&w.last.travel===0?(stand.get(w)??0)+c.dt:0;stand.set(w,s);
      assert.ok(s<=T.patience+2*c.dt+1e-9,`${w.kind} on ${w.trip.key} has stood ${s.toFixed(2)} s`);}});
    for(const w of walkers)assert.ok(w.state!=='on',`${w.kind} on ${w.trip.key} never got off the stairs`);
  },{runs:25});
});

// SL-02 (COUNTEREXAMPLE-ACCEPTED): one stream at a time in a deck crossing, for walkers coming from outside it
const crossingOf=p=>{const x=Math.abs(p.x);if(x<11.6||x>13.45)return null;const deck=CABIN_FLOOR_Y.findIndex(y=>Math.abs(p.y-y)<.06);return deck<0?null:`${Math.sign(p.x)}:${deck}`;};
const roleIn=(trip,c)=>{const deck=+c.split(':')[1];return trip.fromFloor===deck?'enter':trip.toFloor===deck?'exit':`through${trip.direction}`;};
test('SL-02 - a walker steps into a deck crossing used by another stream only after waiting T.crossing there (walkers that start inside one are the accepted exception)',()=>{
  forAll(trafficGen([0,3,12]),c=>{
    const prevWait=new Map();
    traffic(c,({stairs,walkers})=>{
      for(const w of walkers){
        if(w.state!=='on'||!w.last){continue;}
        const k=stairs.walker(w),before=crossingOf(w.trip.frame(w.last.before)),now=crossingOf(w.trip.frame(k.t));
        if(now&&now!==before&&w.last.before>0){
          const others=walkers.filter(o=>o!==w&&o.state==='on'&&crossingOf(stairs.position(stairs.walker(o)))===now&&roleIn(o.trip,now)!==roleIn(w.trip,now));
          if(others.length)assert.ok((prevWait.get(w)??0)>=T.crossing-1e-9||k.pushing||k.waiting>=T.patience,
            `${w.kind} on ${w.trip.key} stepped into ${now} with ${others.map(o=>o.trip.key)} in it after ${(prevWait.get(w)??0).toFixed(2)} s`);
        }
        prevWait.set(w,k.crossingWait??0);
      }
    });
  },{runs:30});
  // the exception: every trip starts inside its own deck's crossing band
  for(const trip of TRIPS.filter(t=>t.side<0))assert.equal(crossingOf(trip.frame(0)),`-1:${trip.fromFloor}`);
});

// SL-04 (COUNTEREXAMPLE-ACCEPTED): someone standing on a trip is passed only after T.body.limit
test('SL-04 - a walker keeps T.body.space from someone standing in its way until T.body.limit, then walks on',()=>{
  forAll(gen.record({trip:gen.int(0,TRIPS.length-1),at:gen.float(1.5,4),start:gen.float(0,1),speed:gen.float(.3,.9),dt:gen.pick([1/30,1/60,1/120]),kind:gen.pick(['crew','droid','cat'])}),c=>{
    const trip=TRIPS[c.trip],t0=trip.exitStart+c.start*.5;if(t0+c.at>trip.length)return;
    const p=trip.frame(t0+c.at),stairs=new CabinStairs(),me={},other={};stairs.bodies=()=>[{agent:other,x:p.x,y:p.y,z:p.z}];stairs.enter(me,c.kind,trip,t0);
    let time=0,closest=Infinity,firstHeld=null;
    for(;time<T.body.limit+8&&stairs.walker(me);time+=c.dt){
      stairs.update(c.dt);const k=stairs.walker(me),r=stairs.advance(me,c.speed*c.dt,c.dt),q=stairs.position(k),d=Math.hypot(q.x-p.x,q.z-p.z);
      if(r.travel===0&&firstHeld===null)firstHeld=time;
      if(firstHeld===null||time<firstHeld+T.body.limit-2*c.dt)closest=Math.min(closest,d);
      if(k.t>=trip.length)stairs.leave(me);
    }
    assert.ok(closest>=T.body.space-1e-9,`came to ${closest.toFixed(3)} m before the limit`);
    assert.ok(firstHeld===null||!stairs.walker(me)||stairs.walker(me).t>t0+c.at,'walks on past after the limit');
  },{runs:60});
});

// SL-26 (COUNTEREXAMPLE-ACCEPTED): on curved connectors a bystander can still end up holding the
// walker while held by it; the limit ends it
test('SL-26 - a mutual hold of a trip walker and someone crossing its way never outlasts T.body.limit',()=>{
  forAll(gen.record({trip:gen.int(0,TRIPS.length-1),exit:gen.bool(),u:gen.float(0,1),ahead:gen.float(.3,3),offset:gen.float(.8,3),side:gen.pick([-1,1]),
    speed:gen.float(.3,.9),walk:gen.float(.3,.8),delay:gen.float(0,4),dt:gen.pick([1/30,1/60,1/120]),kind:gen.pick(['crew','droid','cat'])}),c=>{
    const trip=TRIPS[c.trip],t0=c.exit?trip.exitStart+c.u*(trip.length-trip.exitStart):c.u*Math.max(0,trip.enterLength-c.ahead);
    const X=trip.frame(t0+c.ahead),n={x:X.dz*c.side,z:-X.dx*c.side},stairs=new CabinStairs(),W={},B={};
    let pos={x:X.x-n.x*c.offset,y:X.y,z:X.z-n.z*c.offset},mutual=0;stairs.enter(W,c.kind,trip,t0);stairs.bodies=()=>[{agent:B,...pos}];
    for(let f=0;f*c.dt<25&&stairs.walker(W);f++){
      stairs.update(c.dt);let held=false;
      if(f*c.dt>=c.delay){const to={x:pos.x+n.x*c.speed*c.dt,y:pos.y,z:pos.z+n.z*c.speed*c.dt};held=stairs.blocksBystander(B,pos,to,c.dt);if(!held)pos=to;}
      const k=stairs.walker(W),r=stairs.advance(W,c.walk*c.dt,c.dt);
      mutual=r.travel===0&&k.bodyAt===stairs.time&&held?mutual+c.dt:0;
      assert.ok(mutual<=T.body.limit+2*c.dt,`held each other ${mutual.toFixed(2)} s`);
      if(k.t>=trip.length)stairs.leave(W);
    }
  },{runs:300});
});

// SL-23 (PROVED): traffic is a pure function of the call sequence
test('SL-23 - the same calls in the same order give the same traffic',()=>{
  forAll(trafficGen([0,3,12]),c=>{
    const trace=()=>{const out=[];traffic(c,({stairs,walkers})=>{out.push(walkers.map(w=>stairs.walker(w)?.t??w.state).join(','));});return out.join('|');};
    assert.equal(trace(),trace());
  },{runs:6});
});

// ---- Stair geometry (stair-route.js, stair-trip.js, stair-tower.js)

// SL-08 (PROVED): the decks are equally spaced by twenty risers, and the crossings use those heights
test('SL-08 - the cabin floors are 2D, D and 0 with D twenty risers, and every flight climbs ten of them',()=>{
  const D=20*STAIRS.rise;
  assert.deepEqual(CABIN_FLOOR_Y,[2*D,D,0]);
  for(const s of STAIR_SEGMENTS.filter(g=>g.kind==='flight'))assert.ok(Math.abs(Math.abs(s.b[1]-s.a[1])-10*STAIRS.rise)<1e-12);
});

// SL-09 (EXHAUSTIVE): the floor index domain of the trips
test('SL-09 - stairTrip serves exactly the six pairs of distinct floors, the right tower exactly LEVEL 3 <-> LEVEL 2',()=>{
  for(const a of [-1,0,1,2,3])for(const b of [-1,0,1,2,3]){
    const ok=a!==b&&[0,1,2].includes(a)&&[0,1,2].includes(b);
    if(ok){const trip=stairTrip(a,b);assert.equal(trip.direction,CABIN_FLOOR_Y[b]>CABIN_FLOOR_Y[a]?1:-1);assert.ok(trip.flights.length===Math.abs(a-b)*2);}
    else assert.throws(()=>stairTrip(a,b));
    const right=a!==b&&[1,2].includes(a)&&[1,2].includes(b);
    assert.equal(servedByRightTower(a,b),right);
    if(right)assert.equal(rightStairTrip(a,b).mirrorOf,stairTrip(a,b));else assert.throws(()=>rightStairTrip(a,b));
  }
});

// SL-07 (PROPERTY-TESTED; the joins EXHAUSTIVE): trip frames are continuous, with bounded speed and turning
test('SL-07 - a trip frame moves at most 1.34 m per metre of travel, turns at most 2.1 rad per metre, and meets the floors exactly',()=>{
  for(const trip of TRIPS){
    assert.equal(trip.frame(0).y,CABIN_FLOOR_Y[trip.fromFloor]);assert.equal(trip.frame(trip.length).y,CABIN_FLOOR_Y[trip.toFloor]);
    for(const t of [trip.enterLength,trip.exitStart])for(const e of [-1e-7,1e-7]){const a=trip.frame(t),b=trip.frame(t+e);assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-6,'joins');}
  }
  forAll(gen.record({trip:gen.int(0,TRIPS.length-1),u:gen.float(-.05,1.05),h:gen.float(1e-4,.02)}),({trip:i,u,h})=>{
    const trip=TRIPS[i],t=u*trip.length,a=trip.frame(t),b=trip.frame(t+h);
    const move=Math.hypot(b.x-a.x,b.z-a.z)/h,turn=Math.acos(Math.max(-1,Math.min(1,a.dx*b.dx+a.dz*b.dz)))/h;
    assert.ok(move<=(STAIRS.radius+STAIR_LANE)/STAIRS.radius+1e-6,`moves ${move.toFixed(4)} m per m at t=${t.toFixed(3)}`);
    assert.ok(turn<=2.1,`turns ${turn.toFixed(3)} rad per m at t=${t.toFixed(3)}`);
    assert.ok(Math.abs(Math.hypot(a.dx,a.dz)-1)<1e-9,'unit heading');
  },{runs:3000});
});

// SL-10 (PROVED; the facts the proof uses are checked on every trip, at 5 mm steps):
// on the flights the up and down lanes are lines along x whose z values differ by at least 0.64 m
test('SL-10 - on the flights the up and down lanes run along x at z values at least 2 x STAIR_LANE apart, so blockers never pairs two opposite walkers there',()=>{
  assert.ok(2*STAIR_LANE>T.width);
  const lanes={1:new Set(),[-1]:new Set()};
  for(const trip of TRIPS)for(let t=0;t<=trip.length;t+=.005){
    const s=trip.routeS(t);if(s===null||STAIR_SEGMENTS.find(g=>s>=g.start&&s<=g.end).kind!=='flight')continue;
    const f=trip.frame(t);
    assert.ok(f.dz===0&&Math.abs(f.dx)===1,`heading (${f.dx}, ${f.dz}) on a flight`);
    lanes[trip.direction].add(+f.z.toFixed(9));
  }
  for(const a of lanes[1])for(const b of lanes[-1])assert.ok(Math.abs(a-b)>=2*STAIR_LANE-1e-9,`lanes at z ${a} and ${b}`);
  // and blockers agrees, wherever on the flights two opposite walkers stand (any two trips, any heights)
  const ups=TRIPS.filter(t=>t.direction>0),downs=TRIPS.filter(t=>t.direction<0);
  forAll(gen.record({up:gen.int(0,ups.length-1),down:gen.int(0,downs.length-1),a:gen.float(0,1),b:gen.float(0,1),want:gen.float(0,.05)}),c=>{
    const up=ups[c.up],down=downs[c.down],g=STAIR_SEGMENTS.filter(g=>g.kind==='flight');
    const at=(trip,u)=>{const k=Math.min(g.length-1,Math.floor(u*g.length)),v=u*g.length-k;return trip.tOfRouteS(g[k].start+(g[k].end-g[k].start)*v);};
    const stairs=new CabinStairs({right:true}),U={},D={};stairs.enter(U,'crew',up,at(up,c.a));stairs.enter(D,'crew',down,at(down,c.b));
    for(const w of [stairs.walker(U),stairs.walker(D)]){
      const s=w.trip.routeS(w.t+c.want);if(s===null||STAIR_SEGMENTS.find(g=>s>=g.start&&s<=g.end).kind!=='flight')continue;
      assert.equal(stairs.blockers(w,c.want).length,0,`${JSON.stringify(c)}`);
    }
  },{runs:1500});
});

// SL-29 (COUNTEREXAMPLE-ACCEPTED): on the flat turn landings the two lanes are at one height, so the
// height skip in blockers does not apply and a walker can wait for one in the other lane. Pinned:
// it happens only with a turn involved, the two are then never closer than 0.80 m (centres), and two
// such walkers both get through, neither standing longer than 3 s (2.68 s measured; the 16 x 30 min
// production soak's longest stair wait is 0.7 s).
test('SL-29 - opposite walkers on a turn landing can hold each other, only there, never closer than 0.80 m, and for at most 3 s',()=>{
  const up=stairTrip(2,0),down=stairTrip(0,2),kind=s=>STAIR_SEGMENTS.find(g=>s>=g.start-1e-9&&s<=g.end+1e-9).kind;
  const turns=STAIR_SEGMENTS.filter(g=>g.kind==='turn');
  // the counterexample (it exists: if it goes, this record and SL-10 should be updated)
  {const stairs=new CabinStairs(),U={},D={};stairs.enter(U,'crew',up,up.tOfRouteS(4.56));stairs.enter(D,'crew',down,down.tOfRouteS(5.14));
    assert.deepEqual(stairs.blockers(stairs.walker(D),.01).map(b=>b.other.agent),[U]);
    assert.equal(stairs.advance(D,.01,1/60).travel,0,'the down walker waits for the up walker in the other lane');}
  // where it happens, and how close
  forAll(gen.record({a:gen.float(0,L),b:gen.float(0,L)}),({a,b})=>{
    const stairs=new CabinStairs(),U={},D={};stairs.enter(U,'crew',up,up.tOfRouteS(a));stairs.enter(D,'crew',down,down.tOfRouteS(b));
    const wu=stairs.walker(U),wd=stairs.walker(D);if(up.routeS(wu.t)===null||down.routeS(wd.t)===null)return;
    for(const [w,s] of [[wu,b],[wd,a]])if(stairs.blockers(w,.01).length){
      const me=w===wu?a:b;assert.ok(kind(me)==='turn'||kind(s)==='turn',`paired on ${kind(me)} / ${kind(s)} at ${a.toFixed(3)}, ${b.toFixed(3)}`);
      const p=stairs.position(wu),q=stairs.position(wd);assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=.8,`${Math.hypot(p.x-q.x,p.z-q.z).toFixed(3)} m apart`);
    }
  },{runs:3000});
  // two walkers meeting on the turns both get through
  forAll(gen.record({i:gen.int(0,turns.length-1),j:gen.int(0,turns.length-1),u:gen.float(0,1),v:gen.float(0,1)}),({i,j,u,v})=>{
    const stairs=new CabinStairs(),U={},D={},dt=1/60,step=1.2*dt,stand=new Map([[U,0],[D,0]]);
    stairs.enter(U,'crew',up,up.tOfRouteS(turns[i].start+(turns[i].end-turns[i].start)*u));
    stairs.enter(D,'crew',down,down.tOfRouteS(turns[j].start+(turns[j].end-turns[j].start)*v));
    for(let k=0;k<30*60&&stairs.walkers.size;k++){
      for(const agent of [U,D]){const w=stairs.walker(agent);if(!w)continue;
        if(w.trip.routeS(w.t)===null){stairs.leave(agent);continue;}
        const r=stairs.advance(agent,step,dt);stand.set(agent,r.travel<step*.3?stand.get(agent)+dt:0);
        assert.ok(stand.get(agent)<=3,`a walker stood ${stand.get(agent).toFixed(2)} s`);
      }
      stairs.time+=dt;
    }
    assert.equal(stairs.walkers.size,0,'both left the stairs');
  },{runs:150});
});

// SL-21 (PROPERTY-TESTED): the walking lanes stay inside the tower and the deck
test('SL-21 - every trip stays between the deck back and front and 0.38 m inside the tower lining, also with the feet set out',()=>{
  forAll(gen.record({trip:gen.int(0,TRIPS.length-1),u:gen.float(0,1)}),({trip:i,u})=>{
    const trip=TRIPS[i],f=trip.frame(u*trip.length),x=trip.side>0?-f.x:f.x;
    assert.ok(f.z>=STAIR_TOWER.deckBack-1e-9&&f.z<=STAIR_TOWER.deckFront+1e-9,`z ${f.z}`);
    // (a boot is set out 0.135 m from the lane at most)
    assert.ok(x-.135>=STAIR_TOWER.innerLeft+.38-1e-9,`x ${x.toFixed(3)} against the lining at ${STAIR_TOWER.innerLeft}`);
  },{runs:3000});
});

// SL-11 (PROVED by evaluating the constants): the crew exit path is well formed
test('SL-11 - the crew exit path has non-negative straights and joins the route at both ends',()=>{
  for(const [direction,e] of [[1,HUMAN_EXIT.up],[-1,HUMAN_EXIT.down]]){
    assert.ok(e.cross>=0,'cross');assert.ok(e.length-Math.PI*e.R-e.cross>=0,`run ${(e.length-Math.PI*e.R-e.cross).toFixed(3)} >= 0`);
    // up: from the lane at EXIT_START to the route end shifted onto the lane; down: the reverse, on the other side
    const start=humanExitPoint(0,direction),end=humanExitPoint(e.length,direction),top=stairPoint(L),bottom=stairPoint(EXIT_START);
    const [from,to]=direction>0?[{x:bottom.x,z:bottom.z-STAIR_LANE},{x:top.x,z:top.z-STAIR_LANE}]:[{x:top.x,z:top.z+STAIR_LANE},{x:bottom.x,z:bottom.z+STAIR_LANE}];
    assert.ok(Math.hypot(start.x-from.x,start.z-from.z)<1e-9,'joins at its start');
    assert.ok(Math.hypot(end.x-to.x,end.z-to.z)<1e-9,'joins at its end');
    let prev=humanExitPoint(0,direction);
    for(let a2=.001;a2<=e.length;a2+=.001){const p=humanExitPoint(a2,direction);assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z)<=.001+1e-9,'walked at constant speed, never jumping');prev=p;}
  }
});

// SL-12 (COUNTEREXAMPLE-ACCEPTED, study only): the cat's lane on the upper exit curve pinches but never reverses
test('SL-12 - the cat study lane always moves forward, at least 8 cm per metre of route',()=>{
  for(const direction of [1,-1])for(let s=EXIT_START+.001;s<L-.001;s+=.002){
    // (the lane is on the walker's right: offset by the walking direction, and walked toward s + direction)
    const p=walkPoint(s),q=walkPoint(s+direction*.001),off=w=>({x:w.x+w.dz*direction*STAIR_LANE,z:w.z-w.dx*direction*STAIR_LANE});
    const a=off(p),b=off(q),along=((b.x-a.x)*p.dx+(b.z-a.z)*p.dz)*direction;
    assert.ok(along/.001>=.08,`lane progress ${(along/.001).toFixed(3)} m per m at s=${s.toFixed(3)}, direction ${direction}`);
  }
});

// ---- Droid on the stairs (droid-stair-pose.js)

// SL-22 (PROVED; checked): the droid's feet, root and hand-over weight are continuous in travel
test('SL-22 - the droid feet, its root height and its hand-over weight move continuously along every trip',()=>{
  forAll(gen.record({trip:gen.int(0,TRIPS.length-1),u:gen.float(0,1),h:gen.float(1e-6,1e-4)}),({trip:i,u,h})=>{
    const trip=TRIPS[i],t=u*(trip.length-h),a=droidStairFeet(trip,t),b=droidStairFeet(trip,t+h);
    a.forEach((f,k)=>assert.ok(Math.hypot(f.x-b[k].x,f.y-b[k].y,f.z-b[k].z)<=h*40+1e-9,`foot ${k} jumps at t=${t}`));
    const cabin=[[-.137,.099,.045],[.137,.099,.045]],p=droidStairPose(trip,t,cabin),q=droidStairPose(trip,t+h,cabin);
    assert.ok(Math.abs(p.root.y-q.root.y)<=h*40+1e-9&&Math.abs(p.weight-q.weight)<=h*4+1e-9);
  },{runs:3000});
});
// SL-03 (COUNTEREXAMPLE-ACCEPTED): a foot advances one or two treads per placement, never more
test('SL-03 - on every flight each droid foot plants on a tread centre and advances one or two treads at a time',()=>{
  for(const trip of TRIPS){
    for(const side of [0,1]){
      let last=null;
      for(let t=0;t<=trip.length;t+=.004){
        const f=droidStairFeet(trip,t)[side];if(!f.planted)continue;
        if(last&&(f.x!==last.x||f.z!==last.z)){const risers=Math.round((f.y-last.y)/STAIRS.rise);assert.ok(Math.abs(risers)<=2,`${trip.key}: a foot climbs ${risers} risers in one placement`);}
        last=f;
      }
    }
  }
});

// ---- The central ladder (ladder-traffic.js, cabin-ladder.js)

// SL-16 (PROVED; checked): the vertical exclusion predicate
test('SL-16 - ladderPathsConflict is symmetric, conservative for a missing path, and monotone in both sweeps',()=>{
  const path=gen.map(gen.tuple(gen.float(0,7),gen.float(0,7)),([from,to])=>({from,to}));
  forAll(gen.record({a:path,b:path,grow:gen.float(0,2),end:gen.bool()}),({a,b,grow,end})=>{
    assert.equal(ladderPathsConflict(a,b),ladderPathsConflict(b,a));
    assert.equal(ladderPathsConflict(a,null),true);assert.equal(ladderPathsConflict(null,b),true);
    const lo=Math.min(a.from,a.to),hi=Math.max(a.from,a.to),wider=end?{from:lo,to:hi+grow}:{from:lo-grow,to:hi};
    if(ladderPathsConflict(a,b))assert.equal(ladderPathsConflict(wider,b),true);
    const gap=Math.max(Math.min(a.from,a.to),Math.min(b.from,b.to))-Math.min(Math.max(a.from,a.to),Math.max(b.from,b.to));
    assert.equal(ladderPathsConflict(a,b),gap<LADDER_BODY_CLEARANCE);
  },{runs:2000});
});
// SL-17 (COUNTEREXAMPLE-ACCEPTED): the retargeted pose bounds span a climb, except when a climb that
// has not left its deck is sent back to it (unreachable from the cabin; the rest pose is shown)
test('SL-17 - after any retarget the pose bounds are at least two transfers apart, but for a climb sent back to the deck it has not left',()=>{
  const D=CABIN_FLOOR_Y,X=CABIN_LADDER.transfer,root=createMilo(new Proxy({},{get:()=>new MeshStandardMaterial()}));
  for(const a of [0,1,2])for(const b of [0,1,2]){if(a===b)continue;const s=D[a],e=D[b],sign=Math.sign(e-s);
    for(const h of [s,s+sign*X/2,s+sign*X,(s+e)/2,e-sign*X,e-sign*X/2])for(const r of [0,1,2]){
      const previous=updateCabinClimb(null,{height:s,startHeight:s,endHeight:e,startYaw:0,endYaw:1,startDepth:.2,endDepth:.2});
      const next=updateCabinClimb(previous,{height:h,startHeight:s,endHeight:D[r],startYaw:0,endYaw:1,startDepth:.2,endDepth:.2});
      const degenerate=Math.abs(next.endHeight-next.startHeight)<2*X-1e-9;
      assert.equal(degenerate,h===s&&r===a,`${a}->${b} at ${h.toFixed(3)} sent to ${r}`);
      if(degenerate)assert.equal(applyCabinLadder(root,next).weight,0,'the degenerate climb shows the rest pose');
    }}
});
// SL-18 (PROVED; the real applyCabinLadder checked on a grid of every deck pair, with the boundaries):
// the branch it takes is the one the rule below names, so exactly one applies at every height
test('SL-18 - applyCabinLadder takes the entry within a transfer of the start, the upward arrival or descending landing within one of the end, and the climb elsewhere',()=>{
  const X=CABIN_LADDER.transfer,root=createMilo(new Proxy({},{get:()=>new MeshStandardMaterial()}));
  const branchOf=r=>r.entry?'entry':r.arrival?'arrival':r.landing?'landing':'climb';
  // the rule, from distances alone (the climb is what is left)
  const rule=(s,e,height)=>{const from=Math.abs(height-s),to=Math.abs(e-height);
    return from<X&&from<to?'entry':to<=X&&from>=X&&(s<e?e>0:s>e)?(s<e?'arrival':'landing'):'climb';};
  // every deck pair, and (as in a retarget, SL-17) climbs shorter than two transfers, where the
  // entry and end windows overlap and only the `from >= X` clauses keep the branches apart
  const short=[[0,2*X],[2*X,0],[0,.6],[.6,0],[0,.3],[.3,0]];
  const pairs=[...CABIN_FLOOR_Y.flatMap(s=>CABIN_FLOOR_Y.filter(e=>e!==s).map(e=>[s,e])),...short];
  const seen=new Set();
  for(const [s,e] of pairs){const sign=Math.sign(e-s);
    // (with the transfer boundaries, exact where the deck is at height 0)
    const heights=[...Array.from({length:61},(_,k)=>s+(e-s)*k/60),s+sign*X,s+sign*X*(1-1e-12),e-sign*X,e-sign*X*(1+1e-12)];
    for(const height of heights){
      const branch=branchOf(applyCabinLadder(root,{height,startHeight:s,endHeight:e,startYaw:0,endYaw:1,startDepth:.2,endDepth:.2}));
      assert.equal(branch,rule(s,e,height),`${s}->${e} at ${height}`);seen.add(branch);
    }
  }
  assert.deepEqual([...seen].sort(),['arrival','climb','entry','landing']);
});
// SL-19 (PROVED for the callers; EXHAUSTIVE over the decks): the well-deck predicates agree
test('SL-19 - the approach depth of a deck is in the well stance exactly on the decks above the bottom one, where the walkway meets the ladder',()=>{
  for(const floor of [0,1,2]){
    const depth=ladderApproachDepth(floor),height=CABIN_FLOOR_Y[floor];
    assert.equal(ladderStanceDepth(depth)!==depth,height>0,`deck ${floor}`);
    assert.ok(Math.abs(crewWalkway(0,floor,1,null,false,1).z-depth)<1e-12,'the way in to the ladder ends at the approach depth');
  }
});

// ---- Walkway (cabin-walkway.js)

// SL-20 (PROPERTY-TESTED): the crew walkway is C1 and its heading continuous, along the aisle and on the way in to the ladder
test('SL-20 - the crew walkway depth is continuous with a continuous slope, and its heading never jumps',()=>{
  forAll(gen.record({floor:gen.int(0,2),x:gen.float(-14,14),facing:gen.pick([1,-1]),access:gen.bool(),avoid:gen.bool(.3),ladder:gen.bool(.5),beside:gen.float(.001,2.5)}),c=>{
    const avoidance=c.avoid?{floor:c.floor,x:c.x+.3,halfWidth:1.1,depth:CABIN_AISLE.crewZ+.5}:null,h=1e-4;
    if(c.ladder)c.x=Math.sign(c.x||1)*c.beside; // (the way in ends at the ladder: it is one side's)
    const f=x=>crewWalkway(x,c.floor,c.facing,avoidance,c.access,c.ladder?Math.sign(c.x):0);
    const a=f(c.x-h),b=f(c.x),d=f(c.x+h);
    assert.ok(Math.abs(d.z-b.z)<=h*5&&Math.abs(b.z-a.z)<=h*5,`depth jumps at ${c.x}`);
    assert.ok(Math.abs((d.z-b.z)-(b.z-a.z))<=h*h*1e4+1e-9,`slope jumps at ${c.x}`);
    const yaw=w=>w.yaw??Math.atan2(c.facing,0);
    assert.ok(Math.abs(Math.atan2(Math.sin(yaw(d)-yaw(a)),Math.cos(yaw(d)-yaw(a))))<=2*h*40,`heading jumps at ${c.x}`);
  },{runs:3000});
});

// ---- Cat stair gait (cat-stair-gait.js)
const glb=fs.readFileSync(new URL('../public/assets/obs/lucy/lucy-cabin.glb',import.meta.url));
const cat=createLucy(await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),''),{random:()=>.5});
// SL-13 (PROPERTY-TESTED): the gait phase grows strictly with travel on every cat trip and study path
test('SL-13 - the cat gait phase strictly increases with travel on every path',()=>{
  const paths=[catStudyPath(1),catStudyPath(-1),...PAIRS.map(p=>stairTrip(...p,{fromZ:2.2})),...[[1,2],[2,1]].map(p=>rightStairTrip(...p,{fromZ:2.2}).mirrorOf)];
  forAll(gen.record({path:gen.int(0,paths.length-1),u:gen.float(0,1)}),({path:i,u})=>{
    const path=paths[i],t=u*(path.length-.005),a=sampleCatPath(cat,path,t).phase,b=sampleCatPath(cat,path,t+.005).phase;
    assert.ok(b>a,`phase ${a} -> ${b} at t=${t.toFixed(3)}`);
  },{runs:200});
});
void treadHeight;
