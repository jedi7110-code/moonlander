import {actorWalkway} from './cabin-walkway.js';
import {crewLadderPath,ladderPathsConflict} from './ladder-traffic.js';

export const CREW_CLEARANCE=.72,CAT_CLEARANCE=.62;
// (aside: he is off his lane at the moment, in the pilot's chair: console-visit.js)
export const worldActor=a=>({x:(a.x-700)*.022,y:(870-a.y)*.016,z:a.aside?.z??actorWalkway(a).z});
export const worldCat=m=>({x:(m.x-700)*.022,y:(870-m.y)*.016,z:m.z});
export const close=(a,b,r)=>Math.abs(a.y-b.y)<1.4&&Math.hypot(a.x-b.x,a.z-b.z)<r;
// Permit an already-close actor to leave, but never to move farther into a body.
export function approaches(from,to,obstacle,r){
  if(Math.abs(to.y-obstacle.y)>=1.4)return false;
  const before=Math.hypot(from.x-obstacle.x,from.z-obstacle.z),after=Math.hypot(to.x-obstacle.x,to.z-obstacle.z);
  return after<r&&after<before+1e-8;
}
// The same for a body that walks the segment a-b (horizontal): not farther onto its way.
export function approachesWay(from,to,a,b,r){
  if(Math.abs(to.y-a.y)>=1.4)return false;
  const ax=b.x-a.x,az=b.z-a.z,l=ax*ax+az*az;
  const gap=q=>{const u=l>0?Math.max(0,Math.min(1,((q.x-a.x)*ax+(q.z-a.z)*az)/l)):0;return Math.hypot(q.x-a.x-ax*u,q.z-a.z-az*u);};
  const after=gap(to);
  return after<r&&after<gap(from)+1e-8;
}
// least: look at least this far (m) along a walk under way or about to set off
export function nextActor(a,dt,least=0){
  const from=worldActor(a),s=a.queue?.[0];
  if(s?.type!=='walk')return from;
  const x=a.x+Math.sign(s.x-a.x)*Math.min(Math.abs(s.x-a.x),Math.max(a.walkStep?.(dt)??a.walkSpeed*dt,least/.022));
  return worldActor({...a,x});
}
export function nextDroid(d,dt){
  const s=d.step;if(!s?.to)return d.position;
  const u=Math.min(1,(d.age+dt)/s.duration);
  return Object.fromEntries(['x','y','z'].map(k=>[k,s.from[k]+(s.to[k]-s.from[k])*u]));
}
// Does a ladder claim (the claimant's remaining vertical sweep) hold the crew member, who waits
// `waitX` metres from the shaft? Climbing into it, or walking up to the wait point, he is held;
// retargeting away from the shaft is always allowed, even from inside a hold.
export function ladderHoldsCrew(claim,actor,waitX,dt){
  if(!ladderPathsConflict(claim,crewLadderPath(actor)))return false;
  if(actor.climbing)return true;
  const walk=actor.queue?.[0];
  if(walk?.type!=='walk')return false;
  const from=(actor.x-700)*.022,to=(walk.x-700)*.022;
  if(from*to>0&&(Math.abs(to)>=Math.abs(from)||Math.abs(to)>waitX))return false;
  return Math.max(0,Math.abs(from)-Math.max(actor.walkSpeed*Math.max(0,dt),actor.reach??0)*.022)<=waitX;
}
