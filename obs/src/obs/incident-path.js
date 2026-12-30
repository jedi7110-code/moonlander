import {CABIN_AISLE,EVA_PASSAGE,GYM,LOUNGE_TABLE,MEDICAL} from './layout.js';

const world=x=>(x-700)*.022;
export const HATCH_STOP=world(EVA_PASSAGE.x)-.78;
const MILO_LANE=1.52,CURTIS_LANE=1.35;
const table=LOUNGE_TABLE;
const loungeTable=[table.x-table.width/2,table.x+table.width/2,table.z+table.depth/2];
const fixtures=[
  // Left edge, right edge, front face in world metres. The three console
  // seats form one obstacle so nobody weaves between adjacent armrests.
  [[-10.66,-6.48,1.31],[world(MEDICAL.x)-1.4,world(MEDICAL.x)+1.4,.36]],
  [[-5.54,-2.83,.49],[5.24,9.57,.30],
    loungeTable],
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

// Where he comes to lie: in nothing that stands at the back, and not over the open edge. How far he reaches to his right and
// to his left (m), from lying as he likes to elbows and knees drawn in (LYING and LYING_NARROW in creature-motion.js);
// ahead and behind. (Measured on his skin; a test holds them to it.)
export const FALLEN={right:[1.03,1.01,1.00,1.00,1.00,.97,.95,.92,.90,.90,.90],left:[.90,.92,.93,.93,.92,.89,.85,.80,.73,.69,.68],ahead:2.14,behind:.92};
const CLEAR=.02,FEET=.30;                                  // (Milo's, in front of his face)
// Beside the lounge table there is no room for him: it goes down under him, if it has not gone before (incident-table.js).
// What is left of it lies this high, and where. An arm or a leg that comes down there lies on it.
export const WRECK={height:.19,left:table.x-table.width/2-.22,right:table.x+table.width/2+.22,back:table.z-table.depth/2-.30,front:table.z+table.depth/2-.30};
const LIMBS={RF:[-.70,1.27],LF:[.68,1.57],RH:[-.62,-.03],LH:[.70,-.03]};      // (hands and knees: to his left, ahead)
// gap: how far off Milo stands. If that is no more than his own length, the blow throws him back (recoil, m).
export function fallPlace(floor,stands,side,lane,gap=Infinity){
  const recoil=Math.max(0,Math.min(.75,FALLEN.ahead+FEET-gap)),x=stands+side*recoil;
  const edge=CABIN_AISLE.deckFront-CLEAR,ends=[x-side*FALLEN.ahead,x+side*FALLEN.behind],left=Math.min(...ends),right=Math.max(...ends);
  const near=fixtures[floor].filter(([l,r])=>l<right&&r>left),onTable=floor===1&&WRECK.left<right&&WRECK.right>left;
  const back=Math.max(CABIN_AISLE.deckBack,...near.filter(f=>f!==loungeTable).map(f=>f[2]))+CLEAR,steps=FALLEN.right.length-1;
  let k=0;while(k<steps&&FALLEN.right[k]+FALLEN.left[k]>edge-back)k++;
  // (he faces along the aisle: his right is at the back on one side of Milo, his left on the other)
  const [toBack,toEdge]=(side>0?['right','left']:['left','right']).map(which=>FALLEN[which][k]);
  const z=Math.max(back+toBack,Math.min(edge-toEdge,lane));
  const lift=Object.fromEntries(Object.entries(LIMBS).map(([limb,[a,b]])=>{const X=x-side*b,Z=z+side*a;return [limb,onTable&&X>WRECK.left-.1&&X<WRECK.right+.1&&Z<WRECK.front+.12?WRECK.height:0];}));
  return {shift:lane-z,recoil,narrow:k/steps,onTable,lift,from:left,to:right,back:z-toBack,front:z+toEdge};
}
// What lies loose where he comes down is shoved along the deck by him, out at his head or at his feet: whichever is
// nearer, but not up against Milo. x, z: where it lies; size: how far it reaches (m). Returns how far it goes.
export function shoved(place,x,z,size,miloX){
  if(z+size<place.back||z-size>place.front||x+size<place.from||x-size>place.to)return 0;
  const ways=[place.from-size-x,place.to+size-x].sort((a,b)=>Math.abs(a)-Math.abs(b));
  return ways.find(way=>Math.abs(x+way-miloX)>size+.35)??ways[0];
}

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
