// SL-14 (EXHAUSTIVE): the crew's footfall schedule on every cabin trip, at every walking speed the
// crew health sets and every arrival phase the schedule cache distinguishes, has strictly later
// steps and strictly alternating feet (buildSchedule throws otherwise, which froze the cabin once:
// STAIR-04). See docs/motion-invariants/stairs-ladder.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import {stairTrip} from '../src/obs/stair-trip.js';
import {humanSchedule,cabinWalkCycle} from '../src/obs/human-stair-gait.js';
import {CREW_WALK_SPEED} from '../src/obs/pace.js';
import {CURTIS_WALK_SPEED} from '../src/obs/curtis-routine.js';

const PAIRS=[[2,1],[1,0],[2,0],[1,2],[0,1],[0,2]];
// brain.js: walkSpeed = base x health.speedFactor (health.js), in px/s; state.js hands it over x 0.022
const SPEEDS=[...new Set([1,.92,.85,.68,.48].map(f=>CREW_WALK_SPEED*f*.022).concat(CURTIS_WALK_SPEED))];
const PHASES=32; // WALK_PHASES in human-stair-gait.js

test('SL-14 - every trip x health speed x arrival phase builds a schedule with strictly later steps and alternating feet',()=>{
  const {cycle}=cabinWalkCycle();let schedules=0;
  for(const pair of PAIRS)for(const speed of SPEEDS)for(let bin=0;bin<PHASES;bin++){
    const steps=humanSchedule(stairTrip(...pair),{speed,entry:bin/PHASES*cycle,mirror:false});schedules++;
    for(let k=1;k<steps.length;k++){
      assert.ok(steps[k].t>steps[k-1].t,`${pair} at ${speed} m/s, phase ${bin}: step ${k} not later`);
      assert.equal(steps[k].side,-steps[k-1].side);
    }
  }
  assert.equal(schedules,PAIRS.length*SPEEDS.length*PHASES);
});
// A right-tower trip walks the left one's schedule with the feet exchanged: the step times are the same.
test('SL-14 - a mirrored schedule has the same step times as its left-tower schedule, with the other foot first',()=>{
  const {cycle}=cabinWalkCycle();
  for(const pair of [[1,2],[2,1]])for(const speed of SPEEDS)for(const bin of [0,7,16,29]){
    const left=humanSchedule(stairTrip(...pair),{speed,entry:bin/PHASES*cycle,mirror:false}),right=humanSchedule(stairTrip(...pair),{speed,entry:bin/PHASES*cycle,mirror:true});
    assert.deepEqual(right.map(s=>s.t),left.map(s=>s.t));
    assert.equal(right[0].side,-left[0].side);
  }
});
