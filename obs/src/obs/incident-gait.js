import {CREATURE,ease} from './curtis-incident.js';
import {STAIRS,STAIR_RAIL,treadHeight} from './stair-route.js';

const mix=(a,b,u)=>a+(b-a)*u;

// How far out each fist lands, right then left, in metres: striding freely,
// and drawn in past furniture and through the stairs.
export const FIST_LANE=[.70,.58],TUCKED_LANE=.40;

// Distances are in metres along Curtis's facing axis. Move the root past
// a fixed contact, then transfer that limb to the next footprint in an arc.
function contact(distance,anchor,period,height,weight,ground=()=>0){
  const cycle=(distance-anchor)/period+.30;
  const i=Math.floor(cycle),swing=ease(.60,1,cycle-i);
  const a=anchor+i*period,b=a+period;
  return {
    z:(mix(a,b,swing)-distance)/CREATURE.depth,
    lift:(mix(ground(a),ground(b),swing)+4*swing*(1-swing)*height*weight)/CREATURE.height,
    // Where the limb is in its step: 0 at touchdown, .60 at lift-off.
    step:cycle-i,moving:weight
  };
}

// One shoulder takes the weight each time the opposite arm reaches
// down. The cycle is tied to the same tread centres as the hand IK.
const DOWN_REACH=1.04;
function descentBeat(x){
  return 2*((x+DOWN_REACH-.5*STAIRS.tread)/(4*STAIRS.tread)+.30);
}

function crawlDown(gait,x,flight){
  const weight=ease(-1.30,-.12,x)*(1-ease(flight.run-.74,flight.run+.34,x));
  if(!weight)return;
  const beat=descentBeat(x),u=beat-Math.floor(beat);
  const load=1-ease(.12,.74,u)+ease(.83,1,u);
  const shoulder=Math.cos((beat-.12)*Math.PI);
  // Keep the hips high behind the shoulders. Sink onto the supporting
  // arm, then lift the chin to look down the next flight.
  gait.lean=mix(gait.lean,.15*shoulder,weight);
  gait.sway=mix(gait.sway,-.038*shoulder,weight);
  gait.forward+=(.14+.11*load)*weight;
  gait.hip+=.11*weight;
  gait.bob=mix(gait.bob,-.12-.055*load,weight);
  gait.headPitch-=(.19+.08*load)*weight;
  gait.headYaw=-.10*shoulder*weight;
  for(const [i,foot] of gait.feet.entries()){
    const push=.5+.5*(i===0?1:-1)*shoulder;
    foot.brace=.65*push*weight;
  }
}

// Always follow Curtis's stride, even when Milo is already in another
// stairwell. Outside a flight the regular knuckle beat continues.
export function pursuitContact(route,previous,distance){
  if(distance<=previous)return null;
  if(route){
    const {trip,chaser}=route;
    // On the descent the first fist lands just before the hips reach
    // the top riser, including after the turn.
    const lead=trip.direction<0?.15:0;
    const section=trip.flights.find(f=>chaser>=f.t0-lead&&chaser<f.t1);
    if(section){
      const {flight,t0}=section;
      const x=(chaser-t0)*flight.cos,last=x-(distance-previous)*flight.cos;
      const descending=trip.direction<0;
      const beat=descending?descentBeat:d=>d/(2*STAIRS.tread);
      const strike=Math.floor(beat(x));
      if(strike===Math.floor(beat(last)))return null;
      return {cue:descending?'tread':'scrape',right:strike%2===0};
    }
  }
  const strike=handBeat(distance);
  return handBeat(previous)!==strike?{cue:'stomp',right:strike%2===0}:null;
}

function onFlight(gait,stairs){
  const {trip,chaser}=stairs;
  const level=trip.frame(chaser).y;
  for(const {flight,t0} of trip.flights){
    // Nine exposed treads between the landings. Alternate sides every
    // two treads and land the knuckles before the hind feet follow.
    const x=(chaser-t0)*flight.cos;
    const ground=d=>treadHeight(flight,trip.direction>0?d:flight.run-d)-level;
    const tread=STAIRS.tread;
    const place=(limb,base,reach,index,height)=>{
      const d=x+reach;
      const blend=ease(-.55,.02,d)*(1-ease(flight.run-.02,flight.run+.55,d));
      if(!blend)return;
      const plant=contact(d,(index+.5)*tread,4*tread,height,1,ground);
      limb.z=mix(limb.z,plant.z+reach/CREATURE.depth-base,blend);
      limb.lift=mix(limb.lift,plant.lift,blend);
      // The roll of the wrist or sole passes from one rhythm to the other.
      limb.onto=[...limb.onto??[],{step:plant.step,moving:1,blend}];
    };
    const down=trip.direction<0;
    if(down)crawlDown(gait,x,flight);
    const reach=down?DOWN_REACH:1.20;
    place(gait.hands[0],.72,reach,0,down?.25:.37);
    place(gait.hands[1],.68,reach,2,down?.25:.37);
    place(gait.feet[0],0,-.07,1,.31);
    place(gait.feet[1],0,-.07,3,.31);
  }
}

// Keep the supporting palm fixed on the sloped tube while the other
// reaches for the next grip. The rail stops before the landing turns.
function pullOnRails(gait,{trip,chaser,point}){
  for(const {flight,t0,t1} of trip.flights){
    if(chaser<t0-1.65||chaser>t1)continue;
    const forward=trip.frame(t0+.1).dx;
    const x=(point.x-trip.frame(t0).x)*forward;
    const slope=(flight.b[1]-flight.a[1])/flight.run;
    const load=ease(t0-1.50,t0-.42,chaser)*(1-ease(t1-1.22,t1-.52,chaser));
    if(!load)continue;
    const period=4*STAIRS.tread;
    for(const [i,hand] of gait.hands.entries()){
      const side=i===0?-1:1,base=i===0?.72:.68;
      const grip=contact(x+1.23,.19+i*period/2,period,.19,1);
      const along=Math.max(.12,Math.min(flight.run-.09,x+1.23+grip.z*CREATURE.depth));
      const top=flight.a[1]+along*slope+STAIR_RAIL.height+STAIR_RAIL.radius;
      hand.rail=load;
      // The curled fingers extend outwards from the wrist. Their lowest
      // point sits below the bearing surface on the inclined tube.
      const from=Math.abs(hand.x??mix(FIST_LANE[i],TUCKED_LANE,gait.armTuck)/CREATURE.width);
      hand.x=side*mix(from,(STAIR_RAIL.offset-.132)/CREATURE.width,load);
      hand.z=mix(hand.z,(along-x)/CREATURE.depth-base,load);
      hand.lift=mix(hand.lift,(top-point.y)/CREATURE.height+grip.lift,load);
      hand.slope=Math.atan(slope);
    }
    // Haul the chest towards the planted arm. Alternate the trailing
    // leg against the curb, keeping both soles on their scheduled treads.
    const pull=Math.sin((x+1.23-.19)*2*Math.PI/period);
    gait.lean+=.067*pull*load;
    gait.bob+=.023*load*(1-Math.cos((x+1.23-.19)*4*Math.PI/period));
    for(const [i,foot] of gait.feet.entries()){
      foot.brace=load*(.5+(i===0?1:-1)*.5*pull);
    }
  }
}

// The right hand lands harder. Load the opposite shoulder on the
// upswing, then let the head and rib cage drop over the planted fist.
const PERIOD=1.34;
export const handBeat=distance=>Math.floor(2*(distance/PERIOD+.30));
function charge(gait,distance,fight,weight){
  const cycle=distance/PERIOD+.30,beat=2*cycle;
  const hit=beat-Math.floor(beat);
  const landing=1-ease(.02,.48,hit)+ease(.84,1,hit);
  const shoulder=Math.cos(cycle*2*Math.PI-.34);
  const power=weight*ease(0,.35,fight.time??0);
  gait.sway-=.058*shoulder*power;
  gait.lean=mix(gait.lean,.205*shoulder,power);
  gait.forward+=(.17*landing-.053)*power;
  gait.hip+=.064*(landing-.33)*power;
  gait.bob+=(.039-.098*landing)*power;
  gait.headPitch+=(.12*landing-.057)*power;
  gait.headYaw=-.17*shoulder*power;
  gait.hands[0].lift*=1+1.04*power;
  gait.hands[1].lift*=1+.68*power;
  gait.feet[0].lift*=1+.42*power;
  gait.feet[1].lift*=1+.29*power;
}

export function pursuitGait(frame,t,fight){
  const distance=frame.advance+(fight?.stride??0);
  const weight=fight?fight.stepWeight:
    ease(12.74,13.10,t)*(1-ease(14.19,14.52,t))+ease(16.26,16.56,t)*(1-ease(17.50,17.8,t));
  const period=PERIOD,phase=distance/period*2*Math.PI;
  const step=(offset,height,setback=0)=>{
    const limb=contact(distance,period*offset,period,height,weight);
    limb.z=(limb.z-setback)*ease(12,12.9,t);
    return limb;
  };
  const shift=Math.sin(phase)*weight;
  const gait={
    // Keep the leading knuckle within the bent arm's reach at touchdown. A hand
    // lands .525 of a stride after the foot on its own side, as in gorillas.
    hands:[step(0,.36,.10),step(.5,.36,.07)],feet:[step(.475,.27),step(.975,.27)],
    cycle:distance/period,weight,
    sway:.043*shift,bob:(-.018-.033*Math.cos(2*phase))*weight,
    lean:.068*shift,forward:.046*weight+.022*shift,hip:.034*weight,headPitch:-.08
  };
  const stairs=fight?.curtisStairs;
  // Release the elbows as the shoulders clear the last rail. Some
  // exits lead straight past a chair, others straight into another route.
  const tuck=stairs?ease(-2,0,stairs.chaser)*
    (1-ease(-.32,.56,stairs.chaser-stairs.trip.exitStart)):0;
  gait.armTuck=tuck;
  const furniture=fight?.curtisPath?.tuck??0;
  gait.tuck=Math.max(tuck,furniture);
  if(furniture>tuck){
    // Avoid the furniture with the inside fist only. Both elbows keep
    // the same outward bend and swing as on an unobstructed deck.
    const side=stairs?-Math.sign(Math.sin(stairs.point.yaw)):fight.side;
    const i=side===1?0:1;
    gait.hands[i].x=-side*mix(FIST_LANE[i],TUCKED_LANE,furniture)/CREATURE.width;
  }
  if(fight&&!fight.down&&!fight.pushed&&!fight.stun&&!fight.smash&&!fight.tableStrike&&fight.waking==null){
    const open=stairs?1-ease(-2.8,-1.4,stairs.chaser)+ease(0,.70,stairs.chaser-stairs.trip.exitStart):1;
    charge(gait,distance,fight,weight*open);
  }
  if(stairs){
    const {trip,chaser}=stairs;
    const rise=(trip.frame(chaser+1.12).y-trip.frame(chaser).y)/CREATURE.height;
    gait.bob-=.08*tuck;gait.hip+=.22*tuck;gait.rise=rise;
    for(const hand of gait.hands)hand.lift+=rise;
    onFlight(gait,stairs);
    // Raise the shoulders above the uphill rail and plant the hands
    // closer to the chest to turn without changing the mesh dimensions.
    if(trip.direction>0){
      gait.bob+=.12*tuck;
      gait.forward-=.095*tuck;
    }
    for(const hand of gait.hands)hand.z=mix(hand.z,-.26,stairs.point.fold??0);
    if(trip.direction>0)pullOnRails(gait,stairs);
  }
  return gait;
}
