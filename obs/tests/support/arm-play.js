// Plays a motion and fails at the first frame in which an arm does what no arm can.
import assert from 'node:assert/strict';
import {MILO_POSE_BLEND} from '../../src/obs/milo-pose-blend.js';
import {measureArm,armExcess} from '../../src/obs/arm-limits.js';

export const FRAME=1/60,NAMES={'-1':'right','1':'left'};
// A hand that had to be turned off its grip by the last safeguard is a grip put in the wrong way.
const FORCED=2;
export function playArms(name,root,frames){
  // (a blow with all his might is quicker than anything else he does: a thrower's elbow goes at 40 rad/s)
  const most=MILO_POSE_BLEND.turn.arm*(/swinging/.test(name)?1.55:1);let before=null;
  for(const t of frames){
    for(const rig of root.userData.arms){
      const where=`${name}, ${NAMES[rig.side]} arm at ${t.toFixed(2)} s`,over=armExcess(rig);
      for(const [joint,degrees]of Object.entries(over))assert.ok(degrees<.01,`${where}: ${joint} ${degrees.toFixed(1)} degrees past its limit`);
      assert.ok((rig.forced??0)<FORCED,`${where}: the grip leaves the wrist ${rig.forced?.toFixed(1)} degrees short`);
    }
    const now=root.userData.arms.flatMap(({arm,elbow,hand})=>[arm,elbow,hand]).map(joint=>joint.quaternion.clone());
    before?.forEach((q,i)=>{const speed=q.angleTo(now[i])/FRAME;assert.ok(speed<most,`${name} at ${t.toFixed(2)} s: ${['arm','elbow','hand'][i%3]} ${i<3?'right':'left'} turns ${speed.toFixed(0)} rad/s`);});
    before=now;
  }
}
