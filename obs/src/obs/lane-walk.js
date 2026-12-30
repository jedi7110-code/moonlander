import {crewWalkway} from './cabin-walkway.js';
import {angleDelta} from './heading.js';

// Walking round a bend. The planned walk (milo-gait.js) knows how far along his way each foot comes down, and lays
// the feet out straight ahead of the figure. Where the aisle bends (behind the pilots' chairs, in to the ladder, round
// the lounge table) the figure turns as it goes, and feet laid out from the figure turn with it: the foot he stands on
// was swept some twenty centimetres over the floor. Here each foot is put down on the lane itself instead, at the place
// and the angle the lane has there, and the figure is posed over it.

const STEP=.06;                      // m: the lane is followed in steps no longer than this
const VIEW=[-.20,-.05,.10,.25,.40];  // m before and behind him: he faces the way the lane goes over this stretch, on average

// The lane `ahead` metres on from here (or, below 0, back): {x,z,yaw}. direction: which way along the aisle he walks.
export function laneAhead(actor,ahead,direction=actor.gaitDirection){
  const at=x=>crewWalkway(x,actor.floor,direction,actor.loungeAvoidance,actor.loungeTableAccess,actor.ladderSide),turn=lane=>lane.yaw??direction*Math.PI/2;
  let x=(actor.x-700)*.022;const n=Math.ceil(Math.abs(ahead)/STEP),h=n?ahead/n:0;
  for(let i=0;i<n;i++){const half=x+Math.sin(turn(at(x)))*h/2;x+=Math.sin(turn(at(half)))*h;}
  const lane=at(x);return {x,z:lane.z,yaw:turn(lane)};
}

// Lay a walk's pose state (MiloWalker.pose) along its lane: turns the figure, and gives each foot `bend`, which takes a
// place in the straight walk to the one beside the lane, both seen from the figure.
//   state.lane  (ahead) => {x,z,yaw}, the lane from where the root stands
export function bendWalk(root,state){
  const {lane}=state,here=root.position;
  const facing=lane(0).yaw,mean=facing+VIEW.reduce((sum,ahead)=>sum+angleDelta(facing,lane(ahead).yaw),0)/VIEW.length;
  root.rotation.y+=angleDelta(root.rotation.y,mean)*state.walk;
  const yaw=root.rotation.y,cos=Math.cos(yaw),sin=Math.sin(yaw),feet={};
  for(const foot of ['Left','Right']){
    const f=state.feet[foot],hold=f.hold-state.x,on=lane(hold),turned=angleDelta(yaw,on.yaw)*(1-f.rest),c=Math.cos(on.yaw),s=Math.sin(on.yaw);
    feet[foot]={...f,bend(x,z){
      const along=z-hold,dx=on.x+c*x+s*along-here.x,dz=on.z-s*x+c*along-here.z,w=1-f.rest;
      return {x:x+(cos*dx-sin*dz-x)*w,z:z+(sin*dx+cos*dz-z)*w,yaw:turned};
    }};
  }
  return {...state,feet};
}
