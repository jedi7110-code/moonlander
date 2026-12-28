import {FLOORS} from './layout.js';

// Foot-to-foot clearance includes the taller climber's body and raised hands.
// Routes are expressed as the remaining vertical sweep, not an entire shaft lock.
export const LADDER_BODY_CLEARANCE=2.10;
const ladderHeight=y=>(870-y)*.016;

// The climb a crew member is on or walking to (it may be two walks away: out along the aisle to where the way in begins, and in).
export function climbAhead(actor){
  const queue=actor?.queue??[],n=queue.findIndex(seg=>seg.type!=='walk');
  return n>=0&&n<3&&queue[n].type==='climb'?queue[n]:null;
}

export function crewLadderPath(actor){
  const y=Number.isFinite(actor?.y)?actor.y:FLOORS[actor?.floor]?.y;
  if(!Number.isFinite(y))return null;
  const climb=climbAhead(actor);
  return {from:ladderHeight(y),to:climb?ladderHeight(climb.y):ladderHeight(y)};
}

export function ladderPathsConflict(a,b){
  // Older adapters without coordinates must remain conservative.
  if(!a||!b)return true;
  const gap=Math.max(Math.min(a.from,a.to),Math.min(b.from,b.to))-
    Math.min(Math.max(a.from,a.to),Math.max(b.from,b.to));
  return gap<LADDER_BODY_CLEARANCE;
}
