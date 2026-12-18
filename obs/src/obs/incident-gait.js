import {CREATURE,ease} from './curtis-incident.js';
import {STAIRS,treadHeight} from './stair-route.js';

const mix=(a,b,u)=>a+(b-a)*u;

// Distances are in metres along Curtis's facing axis. Move the root past
// a fixed contact, then transfer that limb to the next footprint in an arc.
function contact(distance,anchor,period,height,weight,ground=()=>0){
  const cycle=(distance-anchor)/period+.30;
  const i=Math.floor(cycle),swing=ease(.60,1,cycle-i);
  const a=anchor+i*period,b=a+period;
  return {
    z:(mix(a,b,swing)-distance)/CREATURE.depth,
    lift:(mix(ground(a),ground(b),swing)+4*swing*(1-swing)*height*weight)/CREATURE.height
  };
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
    };
    const reach=trip.direction<0?.94:1.20;
    place(gait.hands[0],.72,reach,0,.37);
    place(gait.hands[1],.68,reach,2,.37);
    place(gait.feet[0],0,-.07,1,.31);
    place(gait.feet[1],0,-.07,3,.31);
  }
}

export function pursuitGait(frame,t,fight){
  const distance=frame.advance+(fight?.stride??0);
  const weight=fight?fight.stepWeight:
    ease(12.74,13.10,t)*(1-ease(14.19,14.52,t))+ease(16.26,16.56,t)*(1-ease(17.50,17.8,t));
  const period=1.34,phase=distance/period*2*Math.PI;
  const step=(offset,height,setback=0)=>{
    const limb=contact(distance,period*offset,period,height,weight);
    limb.z=(limb.z-setback)*ease(12,12.9,t);
    return limb;
  };
  const shift=Math.sin(phase)*weight;
  const gait={
    // Keep the leading knuckle within the bent arm's reach at touchdown.
    hands:[step(0,.36,.10),step(.5,.36,.07)],feet:[step(.32,.27),step(.82,.27)],
    sway:.043*shift,bob:(-.018-.033*Math.cos(2*phase))*weight,
    lean:.068*shift,forward:.046*weight+.022*shift,hip:.034*weight,headPitch:-.08
  };
  const stairs=fight?.stairs;
  if(stairs){
    const {trip,chaser}=stairs;
    const rise=(trip.frame(chaser+1.12).y-trip.frame(chaser).y)/CREATURE.height;
    const tuck=ease(-.6,1,chaser)*(1-ease(trip.length-1.4,trip.length,chaser));
    gait.tuck=tuck;
    gait.bob-=.08*tuck;gait.hip+=.22*tuck-rise*.85;
    for(const hand of gait.hands)hand.lift+=rise;
    onFlight(gait,stairs);
  }
  return gait;
}
