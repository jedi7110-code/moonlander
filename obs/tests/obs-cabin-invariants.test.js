// Cross-actor invariants of the whole cabin in its production configuration (Milo, Curtis, the
// droid and Lucy together, main.js's fixed 60 Hz order). A short version of
// scripts/motion-soak.mjs: the invariants that hold today are asserted over a few seeds; the ones
// that fail today are test.todo with their counterexample (see docs/motion-invariants/cabin.md).
//   full soak: node scripts/motion-soak.mjs --seeds 1..32 --minutes 30
import test from 'node:test';
import assert from 'node:assert/strict';
import {soakSeed,createCabin,createChecker,bodies,DT} from '../scripts/motion-soak.mjs';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {CatMotion,CrewMotion,FLOORS,getStation,advanceCabinTraffic} from '../src/obs/state.js';
import {CAT_BOWL,CAT_PORT} from '../src/obs/layout.js';

const SEEDS=[1,3,5,7],MINUTES=6;
let cached=null;
const runs=()=>cached??=SEEDS.map(seed=>soakSeed({seed,minutes:MINUTES}));
const describe=f=>`seed ${f.first.seed} t=${f.first.t}s [${f.first.key}] value ${f.first.value}; replay: node scripts/motion-soak.mjs --seeds ${f.first.seed} --minutes ${Math.ceil((f.first.t+5)/60)} --trace ${Math.max(0,Math.floor(f.first.t-2))}..${Math.ceil(f.first.t+1)}`;
function holds(id,keys=null){
  for(const r of runs()){
    const f=r.violations[id];if(!f)continue;
    const bad=keys?Object.keys(f.keys).filter(k=>keys.includes(k)):Object.keys(f.keys);
    assert.deepEqual(bad,[],`${id} violated: ${describe(f)}`);
  }
}

test('the soak runs the whole cabin: every seed completes its minutes with a visit and a droid job',()=>{
  for(const r of runs()){
    assert.equal(r.ticks,MINUTES*3600,`seed ${r.seed} stopped early`);
    assert.ok(r.visits>=1,`seed ${r.seed}: Curtis visits`);
    assert.ok(r.stats['longest job droid (s)'].value>0,`seed ${r.seed}: the droid works`);
  }
});
test('no tick throws and every position, need and clock stays finite',()=>{holds('EXCEPTION');holds('NAN');});
test('no actor keeps a waiting flag up for more than 60 s, and none with somewhere to go stands still for 60 s',()=>{holds('WAIT-60');holds('STALL-60');});
test('no two actors hold each other longer than the pair allows (crew/cat and droid/cat never at once)',()=>holds('MUTUAL-HOLD'));
test('ladder users never have conflicting vertical sweeps, and nobody climbs without a claim',()=>holds('LADDER-MUTEX'));
test('walkers in one stair lane keep the stair clearance',()=>holds('STAIR-SPACING'));
test('every trip, droid job and visit finishes within its bound',()=>holds('VISIT-FINISH'));
test('bodies keep their clearance: Milo/Curtis, Milo/droid, droid/Curtis, droid/Lucy, Lucy/Curtis',()=>
  holds('CLEARANCE',['milo-curtis','milo-droid','droid-curtis','droid-cat','cat-curtis']));
test('Milo, Curtis and the droid never move faster in a tick than they walk',()=>holds('TELEPORT',['milo','curtis','droid']));

test('the soak is deterministic: one seed gives the same result twice',()=>{
  const strip=r=>JSON.stringify({...r,runtime:0});
  assert.equal(strip(soakSeed({seed:5,minutes:2})),strip(soakSeed({seed:5,minutes:2})));
});

test('the checker reports an injected teleport, a body walked into and a ladder conflict',()=>{
  const c=createCabin({seed:1});
  try{
    const checker=createChecker(c);
    for(let i=0;i<60*60&&c.droid.docked;i++){c.step();checker.tick(c.elapsed);}
    assert.equal(c.droid.docked,false,'the droid leaves its dock');
    const milo=bodies(c).milo;c.droid.position={...c.droid.position,x:milo.x,y:milo.y,z:milo.z};
    checker.tick(c.elapsed+DT);
    const found=checker.recorder.found;
    assert.ok(found.TELEPORT?.keys.droid,'droid teleport');
    assert.ok(found.CLEARANCE?.keys['milo-droid'],'the droid inside Milo');
    c.curtis.ladderClaim=true;c.curtis.claimEnd=c.curtis.position.y;c.droid.ladderClaim=true;c.droid.ladderRoute={to:c.droid.position.y};
    c.curtis.position.y=c.droid.position.y;checker.tick(c.elapsed+2*DT);
    assert.ok(found['LADDER-MUTEX']?.keys['curtis+droid'],'two claims on one stretch of the shaft');
  }finally{c.dispose();}
});

// --- fixed: Lucy and the crew (cabin.md, cat-mouse.md CABIN-CAT-*; the properties are in
// obs-pbt-cat-cabin-traffic.test.js) -------------------------------------------------------------
// Lucy leaving the bowl crossed the crew aisle while Milo stood next to her: her crossing counted as
// "in progress" from the start (she starts behind the aisle), so he was held but she walked on, past his feet.
test('CLEARANCE milo-cat: Lucy leaving the bowl keeps 0.38 m from Milo (was seed 11 t=140.35 s: 0.158 m)',()=>{
  const r=soakSeed({seed:11,minutes:2.4});
  assert.equal(r.violations.CLEARANCE,undefined,r.violations.CLEARANCE&&describe(r.violations.CLEARANCE));
});
// Milo stepped on to his stair trip where its entry stretch joins the flight just in front of Lucy.
test('STAIR-SPACING: Milo does not step into Lucy\'s stair lane just in front of her (was seed 17 t=190.817 s: 0.633 m of 0.65 m)',()=>{
  const r=soakSeed({seed:17,minutes:3.3});
  assert.equal(r.violations['STAIR-SPACING'],undefined,r.violations['STAIR-SPACING']&&describe(r.violations['STAIR-SPACING']));
});
// Lucy waited at the start of her crossing to the bowl for the whole harvest delivery while Milo stood
// at the plant, 0.95 m beside her crossing: a crew member standing still held her for the whole band.
test('STALL-60 cat: Lucy crosses to the bowl past Milo standing at the plant (was seed 28 t=473 s: 60.25 s)',()=>{
  const r=soakSeed({seed:28,minutes:8.2});
  for(const id of ['STALL-60','WAIT-60'])assert.ok(!r.violations[id]?.keys.cat,r.violations[id]&&describe(r.violations[id]));
  const plant=getStation('plant'),actor=new CrewMotion({floor:plant.floor,x:plant.x,planned:true}),m=new CatMotion({turns:true});
  Object.assign(m,{floor:CAT_BOWL.floor,y:FLOORS[CAT_BOWL.floor].y,x:CAT_BOWL.approachX,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:Math.PI/2});
  let arrived=false;m.goTo({floor:CAT_BOWL.floor,x:CAT_BOWL.approachX,z:CAT_BOWL.depth},()=>{arrived=true;});
  for(let i=0;i<12*60&&!arrived;i++){advanceCabinTraffic(actor,{motion:m,update:(dt,a,d)=>m.update(dt,a,d)},DT);assert.equal(m.waitingForCrew,false);}
  assert.ok(arrived,'Lucy reaches the bowl');
});
// The give-way walk before the sofa hop left her away from the floor point the hop flight starts
// from, and the flight snapped her back (survey CM-01/CM-02; fixed in the cat-mouse unit).
test('TELEPORT cat: the sofa hop starts where Lucy stands (was seed 2 t=1733.15 s: 1.389 m in one tick)',()=>{
  const r=soakSeed({seed:2,minutes:29});
  assert.equal(r.violations.TELEPORT,undefined,r.violations.TELEPORT&&describe(r.violations.TELEPORT));
});

// --- fixed: the droid and Curtis, the droid and Lucy (cabin.md CABIN-DC-*, CABIN-CAT-04) ---------
const pairHeld=(r,keys)=>{for(const id of ['MUTUAL-HOLD','WAIT-60','STALL-60','VISIT-FINISH']){
  const f=r.violations[id];const bad=f?Object.keys(f.keys).filter(k=>keys.some(x=>k.includes(x))):[];
  assert.deepEqual(bad,[],f&&`${id}: ${describe(f)}`);}};
// Curtis, waiting for the shaft the droid had claimed, stepped aside onto the lane of the droid's
// next walk (its current step ended short of him, the next ran through him): both then held for good.
test('MUTUAL-HOLD droid-curtis: Curtis does not step aside onto the droid\'s next walk (was seed 10 t=1019 s to the end)',()=>{
  pairHeld(soakSeed({seed:10,minutes:18.5}),['droid','curtis']);
});
test('MUTUAL-HOLD droid-curtis: the same at the deck-1 landing (was seed 28 t~960 s to the end)',()=>{
  pairHeld(soakSeed({seed:28,minutes:17}),['droid','curtis']);
});
// The rear-room doorway lock of the merged branch (Curtis waiting for a droid he held himself).
test('MUTUAL-HOLD droid-curtis: no lock at the deck-0 rear-room doorway (was seed 24 t~318 s to the end)',()=>{
  pairHeld(soakSeed({seed:24,minutes:6.5}),['droid','curtis']);
});
// A turn on the spot at the bowl left Lucy's wait for the droid standing while her crossing
// counted as active, so the droid waited for her as she "waited" for it (2.8 s); and a plan change
// within a tick could leave both flags up for one tick.
test('MUTUAL-HOLD droid-cat: the droid and Lucy never wait for each other at the bowl (was seed 39 t=470.9 s: 2.8 s)',()=>{
  const r=soakSeed({seed:39,minutes:8});
  assert.ok(!r.violations['MUTUAL-HOLD']?.keys['droid-cat'],r.violations['MUTUAL-HOLD']&&describe(r.violations['MUTUAL-HOLD']));
});

// Found only by longer runs (node scripts/motion-soak.mjs --seeds 1..16,25 --minutes 120): all hold
// since the round-2 fixes. The droid/Curtis lock at the deck-0 rear-room doorway (seed 6,
// t~5879.5 s to the end of a 120 min run) is too slow to replay here; that soak covers it.
let seed25=null;const run25=()=>seed25??=soakSeed({seed:25,minutes:42});
test('CLEARANCE milo-droid: the droid crossing the crew lane at the deck-2 rear-room doorway keeps clear of a held Milo (was seed 25 t=2497.65 s: 0.138 m)',()=>{
  const r=run25();assert.ok(!r.violations.CLEARANCE?.keys['milo-droid'],r.violations.CLEARANCE&&describe(r.violations.CLEARANCE));
});
test('WAIT-60 curtis: Curtis does not wait beside the sofa while Lucy rests in her lane (was seed 25 t~2285-2391 s: 106.2 s)',()=>{
  const r=run25();assert.ok(!r.violations['WAIT-60']?.keys.curtis,r.violations['WAIT-60']&&describe(r.violations['WAIT-60']));
});
// Milo's smoking visit walked him from the aisle to the ashtray ledge by the left tower's foot past
// Lucy stopped there at the stair traffic's arm's length.
test('CLEARANCE milo-cat: Milo\'s walk to the smoking ledge keeps clear of Lucy at the foot of the left stair tower (was seed 12 t=1217.05 s: 0.295 m)',()=>{
  const r=soakSeed({seed:12,minutes:21});
  assert.ok(!r.violations.CLEARANCE?.keys['milo-cat'],r.violations.CLEARANCE&&describe(r.violations.CLEARANCE));
});

// Lucy turning on the spot at the bowl (a tick that ends in the turn) kept her wait for the droid
// from the tick before: the droid then waited for her crossing while she counted as waiting for it.
test('CatMotion: a tick that ends in a turn on the spot leaves no wait for the crew or the droid',()=>{
  const m=new CatMotion({turns:true});
  Object.assign(m,{floor:CAT_BOWL.floor,y:FLOORS[CAT_BOWL.floor].y,x:CAT_BOWL.approachX,z:CAT_BOWL.depth,onSofa:false,elevation:0,heading:0});
  m.waitingForDroid=true;m.waitingForCrew=true;
  assert.equal(m.face(Math.PI),true,'she starts a turn');
  m.update(DT,null,null);
  assert.ok(m.turn,'the tick ends in the turn');
  assert.equal(m.waitingForDroid,false);assert.equal(m.waitingForCrew,false);
});
// Milo, held at the stair entrance a little way onto its entry stretch, gave up for the ladder and
// was put back in the aisle in one tick (0.097 m); he now steps back along the stretch first.
test('TELEPORT milo: giving up the stairs for the ladder, he steps back to the aisle (was seed 1 t=4853.683 s: 0.097 m)',()=>{
  const r=soakSeed({seed:1,minutes:81});
  assert.ok(!r.violations.TELEPORT?.keys.milo,r.violations.TELEPORT&&describe(r.violations.TELEPORT));
});

// Round-2 review: Curtis, queued for a stretch of the shaft, lost his place for one tick when a walk
// set off (its look-ahead dropped and he no longer counted as entering), and a droid that came to
// wait after him claimed the shaft first (seed 8, t=775.23 s: queued since 758.13 s, droid since
// 769.62 s). A droid never takes the shaft over a visitor queued longer for a stretch they share.
test('LADDER-QUEUE: the droid never claims the shaft over Curtis queued longer for the same stretch (was seed 8 t=775.23 s)',async()=>{
  const {ladderPathsConflict}=await import('../src/obs/ladder-traffic.js');
  const c=createCabin({seed:8}),{curtis,droid}=c,inversions=[];
  let lastQ=null,lastQAt=-1;const update=droid.update.bind(droid);
  droid.update=dt=>{
    const q=curtis.ladderQueue;if(q){lastQ=q;lastQAt=c.elapsed;}
    const before=droid.ladderClaim,s=droid.step;update(dt);
    if(!before&&droid.ladderClaim&&s?.ladderEntry&&curtis.active&&lastQ&&c.elapsed-lastQAt<1&&
      ladderPathsConflict(s.ladderPath,lastQ.path)&&curtis.time-lastQ.since>droid.time-s.since+1e-9)inversions.push(+c.elapsed.toFixed(2));
  };
  try{for(let i=0;i<Math.round(13.5*60/DT);i++)c.step();}finally{c.dispose();}
  assert.deepEqual(inversions,[]);
});

// The busy-ladder change (2026-12-02: Milo takes the stairs when the ladder he would wait for is in
// use) put him on the stairs and at the far end of the lounge more often, and three soak seeds found
// what that exposed. On the middle deck the up and the down ways into and out of the stairs run
// head-on along one landing line: Milo setting off there and Lucy coming the other way held each
// other, and the earlier walked through him (STAIR-17). Coming to the lounge from the right tower he
// met Curtis head-on in front of the lounge table, where his way bulges out to Curtis's passing lane,
// and neither moved again (he now steps back the way he came, see VISITOR_BACK_OFF in state.js).
// (Seeds 75 and 122 no longer come to their scenes once Milo rounds a busy ladder only on his side of
// it, so they are not replayed here: STAIR-17 in obs-pbt-stairs-ladder and the step back in
// obs-ladder-busy test the rules themselves. Seed 73 still fails without STAIR-17.)
test('CLEARANCE milo-cat: Milo setting off up the left stairs waits for Lucy coming the other way along the middle landing (was seed 73 t=743.283 s: 0 m)',()=>{
  const r=soakSeed({seed:73,minutes:13});
  assert.ok(!r.violations.CLEARANCE?.keys['milo-cat'],r.violations.CLEARANCE&&describe(r.violations.CLEARANCE));
});
// (seed 3 t=135.833 s after Lucy's way down from the berth changed: giving way to Curtis along her lane she stopped
// short of Milo's place in the aisle while he sat on the sofa behind the table, and she and Curtis stood there for good)
test('WAIT: Lucy walks by in front of the lounge table while Milo sits behind it, and stops short of him while he stands there',()=>{
  const by=(settled,from,to)=>{
    const actor=new CrewMotion({floor:1,x:1080,planned:true}),m=new CatMotion({turns:true});actor.settled=settled;
    Object.assign(m,{floor:1,y:FLOORS[1].y,x:700+from/.022,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:Math.sign(to-from)*Math.PI/2});
    let arrived=false;m.queue=[{type:'walk',x:700+to/.022,giveWay:true}];m.onArrive=()=>{arrived=true;};
    for(let i=0;i<12*60&&!arrived;i++)m.update(DT,actor,null);
    return arrived;
  };
  for(const [from,to] of [[7.6,9.6],[9.6,7.2]]){assert.ok(by(true,from,to),`from ${from}, he sits`);assert.ok(!by(false,from,to),`from ${from}, he stands`);}
  // and the brain says so only while he sits: not on his way in or out
  const c=createCabin({seed:3});let sat=0;
  try{for(let i=0;i<150/DT;i++){c.step();const {brain,actor}=c;if(actor.settled){sat++;assert.ok(brain.isSeatedInLounge()&&!brain.loungeEntry&&!brain.loungeExit);}}}
  finally{c.dispose();}
  assert.ok(sat>600,`${sat}`);
});
// (found by the 120-minute soak after the fixes above: Milo walking the lounge-table bulge passed
// 0.32 m from Lucy standing in her lane there; he now stops short of her and she gives way, CAT_CROWD)
test('CLEARANCE milo-cat: Milo in front of the lounge table keeps clear of Lucy standing in her lane (was seed 10 t=3360.217 s: 0.32 m)',()=>{
  // (the seed no longer comes to that scene since Milo rounds a busy ladder only on his side of it,
  // so the scene is set up here: Lucy standing in her lane by the table, Milo walking by from either side)
  const worldCat=m=>({x:(m.x-700)*.022,z:m.z});
  // (and Lucy walking toward him along her lane, CABIN-CAT-07: seed 25 t=7122.683 s, 0.32 m)
  for(const [from,to] of [[11.3,6.91],[5.2,10.4]])for(const catX of [7.3,7.8,8.25,8.55,9.1])for(const walks of [false,true]){
    const actor=new CrewMotion({floor:1,x:700+from/.022,planned:true}),m=new CatMotion({turns:true});
    Object.assign(m,{floor:1,y:FLOORS[1].y,x:700+catX/.022,z:CAT_PORT.walkZ,onSofa:false,elevation:0,heading:Math.PI/2});
    if(walks)m.goTo({floor:1,x:700+(from>to?10.6:5.6)/.022,z:CAT_PORT.walkZ});
    let arrived=false,closest=9;actor.goTo({floor:1,x:700+to/.022},()=>{arrived=true;});
    for(let i=0;i<30*60&&!arrived;i++){
      advanceCabinTraffic(actor,{motion:m,update:(dt,a,d)=>m.update(dt,a,d)},DT);
      const p=worldActor(actor),c=worldCat(m);closest=Math.min(closest,Math.hypot(p.x-c.x,p.z-c.z));
    }
    assert.ok(arrived,`Milo gets by (from ${from}, Lucy at ${catX}${walks?', walking':''})`);
    assert.ok(closest>=.38,`from ${from}, Lucy at ${catX}${walks?', walking':''}: ${closest.toFixed(3)} m`);
  }
});
