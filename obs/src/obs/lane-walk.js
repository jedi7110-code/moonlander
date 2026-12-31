import {walkwayFor,leadAlong} from './cabin-walkway.js';
import {angleDelta} from './heading.js';

// Walking round a bend. The planned walk (milo-gait.js) knows how far along his way each foot comes down, and lays
// the feet out straight ahead of the figure. Where the aisle bends (behind the pilots' chairs, in to the ladder, round
// the lounge table) the figure turns as it goes, and feet laid out from the figure turn with it: the foot he stands on
// was swept some twenty centimetres over the floor. Here each foot is put down on the lane itself instead, at the place
// and the angle the lane has there, and the figure is posed over it.

const STEP=.06;                      // m: the lane is followed in steps no longer than this
// On the tight bends beside the stairs the foot he leaves behind would end up 60 degrees out of line with his hips: from `from`
// (rad) he more and more turns on its toes (m ahead of the ankle) as the heel comes up, and it is never farther out than `most`.
const PIVOT={from:.4,most:.58,toes:.15},SET_OFF={from:.5,most:.64}; // (and as he sets off turning)
const BESIDE=.12;                    // m: coming past him that foot is let go of over the last of the way behind him (not in one picture)
const VIEW=[-.20,-.05,.10,.25,.40];  // m before and behind him: he faces the way the lane goes over this stretch, on average

// The lane `ahead` metres on from here (or, below 0, back): {x,z,yaw}. direction: which way along the aisle he walks.
export function laneAhead(actor,ahead,direction=actor.gaitDirection){
  const at=x=>walkwayFor(actor,x,direction),turn=lane=>lane.yaw??direction*Math.PI/2;
  let x=(actor.x-700)*.022;
  // (on the way into the stairs from past their start: along the trip, which soon runs across the cabin)
  const lead=actor.lead,here=lead?leadAlong(lead,actor.floor,x):null,along=here===null?-1:here+ahead*Math.sign(direction*lead.direction);
  if(along>=0){const f=lead.trip.frame(along);return {x:f.x,z:f.z,yaw:Math.atan2(f.dx*direction*lead.direction,f.dz*direction*lead.direction)};}
  // (behind him, off the stairs: the trip he came by, for the foot he still has there)
  const trip=ahead<0?actor.gait?.cameBy:null;
  return follow(at,turn,x,ahead,trip&&(x-trip.to.x)*direction>=0?trip:null);
}
function follow(at,turn,x,ahead,trip=null){
  const n=Math.ceil(Math.abs(ahead)/STEP),h=n?ahead/n:0;
  for(let i=0;i<n;i++){
    const half=x+Math.sin(turn(at(x)))*h/2,next=x+Math.sin(turn(at(half)))*h;
    if(trip&&(next-trip.to.x)*(x-trip.to.x)<=0)return trip.frame(trip.length+(n-i-(x===next?0:(x-trip.to.x)/(x-next)))*h);
    x=next;
  }
  const lane=at(x);return {x,z:lane.z,yaw:turn(lane)};
}

// The same on a stair trip, `t` metres along it: the trip's own line, and past either end of it the aisle's there. (Behind
// the pilots' chairs that bends right where the trip ends: seen only once he was off it, he turned ten degrees at once.)
export function laneOnTrip(actor,{trip,t},ahead){
  const at=t+ahead,off=at>trip.length;
  if(at>=0&&!off)return trip.frame(at);
  const end=off?trip.to:trip.from,direction=Math.sign(trip.frame(off?trip.length:0).dx)||1;
  const aisle={floor:off?trip.toFloor:trip.fromFloor,loungeAvoidance:actor?.loungeAvoidance??null};
  return follow(x=>walkwayFor(aisle,x,direction),lane=>lane.yaw??direction*Math.PI/2,end.x,off?at-trip.length:at);
}

// Which way he faces on a lane: the way it goes over the stretch he is on.
export function laneFacing(lane){const here=lane(0).yaw;return here+VIEW.reduce((sum,ahead)=>sum+angleDelta(here,lane(ahead).yaw),0)/VIEW.length;}

const eased=(out,{from,most}=PIVOT)=>{const a=Math.abs(out);return a<=from?out:Math.sign(out)*(from+(most-from)*(1-Math.exp(-(a-from)/(most-from))));};

// Lay a walk's pose state (MiloWalker.pose) along its lane: turns the figure, and gives each foot `bend`, which takes a
// place in the straight walk to the one beside the lane, both seen from the figure.
//   state.lane  (ahead) => {x,z,yaw}, the lane from where the root stands
//   state.tight  0..1, on the bends beside the stairs (PIVOT)
export function bendWalk(root,state){
  const {lane,turned}=state,here=root.position,facing=laneFacing(lane);
  // (setting off another way than he faced: milo-gait.js has him come round, hips and feet each in their own time)
  const turning=Boolean(turned)&&(turned.body!==0||state.feet.Left.yaw!==0||state.feet.Right.yaw!==0);
  const tight=turning?Math.max(state.tight??0,Math.min(1,Math.max(Math.abs(turned.body),Math.abs(state.feet.Left.yaw),Math.abs(state.feet.Right.yaw))/.3)):state.tight??0;
  if(turning)root.rotation.y+=angleDelta(root.rotation.y,facing+turned.body);
  else root.rotation.y+=angleDelta(root.rotation.y,facing)*state.walk;
  // (he stood facing `turn` off the way he would face there, which on a bend is not quite how the lane runs under his feet)
  const from=ahead=>lane(ahead-state.x),skew=turning&&(state.feet.Left.start||state.feet.Right.start)?angleDelta(from(0).yaw,laneFacing(from)):0;
  const yaw=root.rotation.y,cos=Math.cos(yaw),sin=Math.sin(yaw),feet={};
  for(const foot of ['Left','Right']){
    const f=state.feet[foot],hold=f.hold-state.x,on=lane(hold),own=skew*(f.start??0),footYaw=on.yaw+(f.yaw??0)+own,out=angleDelta(yaw,footYaw),kept=hold<0?out+(eased(out,turning?SET_OFF:PIVOT)-out)*tight*Math.min(1,-hold/BESIDE):out,wrung=kept*(1-f.rest),c=Math.cos(footYaw),s=Math.sin(footYaw);
    // (coming round as it sets off, it turns on its toes and goes beside the way: `toes`, `side`)
    const t=f.toes?.share?f.toes.share*PIVOT.toes:0,was=on.yaw+(f.toes?.yaw??0)+own,side=f.side??0;
    const way=yaw+kept,px=(s-Math.sin(way))*PIVOT.toes+(Math.sin(was)-s)*t+Math.cos(on.yaw)*side,pz=(c-Math.cos(way))*PIVOT.toes+(Math.cos(was)-c)*t-Math.sin(on.yaw)*side;
    feet[foot]={...f,bend(x,z){
      const along=z-hold,dx=on.x+c*x+s*along+px-here.x,dz=on.z-s*x+c*along+pz-here.z,w=1-f.rest;
      return {x:x+(cos*dx-sin*dz-x)*w,z:z+(sin*dx+cos*dz-z)*w,yaw:wrung};
    }};
  }
  return {...state,feet,tight};
}
