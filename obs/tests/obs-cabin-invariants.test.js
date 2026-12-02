// Cross-actor invariants of the whole cabin in its production configuration (Milo, Curtis, the
// droid and Lucy together, main.js's fixed 60 Hz order). A short version of
// scripts/motion-soak.mjs: the invariants that hold today are asserted over a few seeds; the ones
// that fail today are test.todo with their counterexample (see docs/motion-invariants/cabin.md).
//   full soak: node scripts/motion-soak.mjs --seeds 1..32 --minutes 30
import test from 'node:test';
import assert from 'node:assert/strict';
import {soakSeed,createCabin,createChecker,bodies,DT} from '../scripts/motion-soak.mjs';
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
// The give-way walk before the sofa hop leaves her away from the floor point the hop flight starts
// from, and the flight snaps her back (survey CM-01/CM-02).
test.todo('TELEPORT cat: the sofa hop starts where Lucy stands (seed 2 t=1733.15 s: 1.389 m in one tick)',()=>{
  const r=soakSeed({seed:2,minutes:29});
  assert.equal(r.violations.TELEPORT,undefined,r.violations.TELEPORT&&describe(r.violations.TELEPORT));
});

// Found only by longer runs (node scripts/motion-soak.mjs --seeds 1..32 --minutes 120); too slow to
// replay here, see cabin.md for the replay commands.
test.todo('MUTUAL-HOLD droid-curtis: the droid and Curtis lock at the deck-0 rear-room doorway, 0.640 m apart (seed 6, t~5879.5 s to the end of a 120 min run)');
test.todo('CLEARANCE milo-droid: the droid crossing the crew lane at the deck-2 rear-room doorway walks through a held Milo (seed 25, t=2497.65 s: 0.138 m)');
// Milo's smoking visit walks him from the aisle to the ashtray ledge by the left tower's foot whoever
// stands there; Lucy, coming off the stairs, has stopped short of him at the stair traffic's arm's length.
test.todo('CLEARANCE milo-cat: Milo\'s walk to the smoking ledge passes Lucy stopped at the foot of the left stair tower on deck 1 (seed 12, t=1217.05 s: 0.295 m)');
test.todo('WAIT-60 curtis: Curtis waits beside the sofa with Lucy resting in her lane (seed 25, t~2285-2391 s: 106.2 s)');
