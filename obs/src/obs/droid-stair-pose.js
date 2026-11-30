// The droid's feet on a stair trip (stair-trip.js), as in the stair study:
// an alternating step of one cycle (0.65 m of travel) per foot placement,
// planted on tread centres on the flights and on the lane on the floors, each
// foot lifted in an arc between its plants. A cycle is a little shorter than
// two treads along the slope (0.692 m), so a foot mostly advances two treads
// and now and then one, when it plants on the tread the other foot holds.
// Pure function of the trip's travel t.
import {stairContact,STAIR_FLIGHTS,alternatingFoot} from './stair-route.js';

const DROID_STAIR_GAIT=Object.freeze({cycle:.65,stance:.62,spread:.137,lift:.20,plant:.28,ankle:.099,hipHeight:.88,lean:.11,handover:.5});
const G=DROID_STAIR_GAIT;
const mix=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

function contact(trip,t,side){
  const lateral=side*G.spread,s=trip.routeS(t);
  if(s!==null&&STAIR_FLIGHTS.some(f=>s>=f.start&&s<=f.end)){const p=stairContact(s,trip.direction,trip.lane+lateral);return {x:p.x,y:p.y,z:p.z};}
  const f=trip.frame(t);return {x:f.x+f.dz*lateral,y:f.y,z:f.z-f.dx*lateral};
}

// World positions of the left and right foot soles at travel t. On a
// right-tower trip: the left-tower trip's feet, reflected (they change sides).
export function droidStairFeet(trip,t){
  if(trip.mirrorOf)return droidStairFeet(trip.mirrorOf,t).map(f=>({...f,x:-f.x})).reverse();
  return [-1,1].map(side=>alternatingFoot(t,side,G,(plant,ahead)=>contact(trip,plant+ahead,side)));
}

// Model-space pose overrides for the droid at travel t: root placement and
// local foot targets, mixed with the cabin walking feet (`cabinFeet`, model
// space) near the trip ends.
export function droidStairPose(trip,t,cabinFeet){
  const frame=trip.frame(t),feet=droidStairFeet(trip,t),y=Math.min(...feet.map(f=>f.y));
  const cos=Math.cos(-frame.yaw),sin=Math.sin(-frame.yaw);
  const local=feet.map(f=>{const dx=f.x-frame.x,dz=f.z-frame.z;return [dx*cos+dz*sin,f.y-y+G.ankle,-dx*sin+dz*cos];});
  const w=Math.min(smooth(t/G.handover),smooth((trip.length-t)/G.handover));
  return {root:{x:frame.x,y,z:frame.z,yaw:frame.yaw},feet:local.map((p,i)=>p.map((v,k)=>mix(cabinFeet[i][k],v,w))),walkPhase:t/G.cycle,weight:w,
    hipHeight:G.hipHeight,lean:G.lean};
}
