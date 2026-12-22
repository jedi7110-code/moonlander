import {CABIN_AISLE,EVA_PASSAGE,GYM,LOUNGE_TABLE,MEDICAL} from './layout.js';

const world=x=>(x-700)*.022;
export const HATCH_STOP=world(EVA_PASSAGE.x)-.78;
const MILO_LANE=1.52,CURTIS_LANE=1.35;
const table=LOUNGE_TABLE;
const fixtures=[
  // Left edge, right edge, front face in world metres. The three console
  // seats form one obstacle so nobody weaves between adjacent armrests.
  [[-10.66,-6.48,1.31],[world(MEDICAL.x)-1.4,world(MEDICAL.x)+1.4,.36]],
  [[-5.54,-2.83,.49],[5.24,9.57,.30],
    [table.x-table.width/2,table.x+table.width/2,table.z+table.depth/2]],
  [[world(GYM.x)-.66,world(GYM.x)+1.22,.78],[7.885,10.155,.74]]
];
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// A side-scrolling control has no depth input. Reserve the entire swept
// footprint, including the leading fist when backing up or turning around.
export function deckPath(floor,x,monster=false){
  const base=monster?CURTIS_LANE:MILO_LANE;
  let z=base,tuck=0;
  for(const [left,right,front] of fixtures[floor]){
    const gap=Math.max(left-x,x-right,0);
    const narrow=front>1;
    const lead=monster?(narrow?2.05:1.8):.47;
    const weight=1-smooth((gap-lead)/(monster?1.55:1.15));
    if(!weight)continue;
    const clearance=monster?(narrow?.56:1.12):.48;
    z=Math.max(z,base+(front+clearance-base)*weight);
    if(monster)tuck=Math.max(tuck,weight*(narrow?1:.35));
  }
  return {z,tuck};
}

// Lying down, Curtis covers .94 m to either side. Where the open edge is
// closer than that, he has to come down this much nearer the back wall.
export const fallShift=z=>Math.max(0,z+.97-CABIN_AISLE.deckFront);

// Prefer the unobstructed side of the droid. Never sidestep over the
// hull edge or into a table if the robot is parked in a narrow passage.
export function passDroid(floor,x,guard,avoid,wreck){
  const {z}=deckPath(floor,x);
  if(!avoid&&!wreck)return z;
  // Choose once at the obstacle, to keep the same side through the bend.
  let rear=.42,atRobot=.42;
  for(const [left,right,front] of fixtures[floor]){
    const gap=Math.max(left-x,x-right,0);
    if(guard.x>=left-1&&guard.x<=right+1)atRobot=Math.max(atRobot,front+.38);
    rear=Math.max(rear,.42+(front+.38-.42)*(1-smooth((gap-.30)/.85)));
  }
  const edge=CABIN_AISLE.deckFront-.16;
  const front=guard.z<=MILO_LANE||guard.z-.96<atRobot;
  const offset=front?guard.z+.99-z:z-guard.z+.99;
  const step=Math.max(0,offset*avoid,.34*wreck);
  return Math.max(rear,Math.min(edge,z+(front?step:-step)));
}

export const combatLane=(from,to,side)=>({
  singleFile:true,fromZ:deckPath(from,side*11.9).z,
  toZ:deckPath(to,side*10.53).z
});
