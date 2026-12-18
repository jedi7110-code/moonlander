import {animateMilo} from './characters.js';
import {poseHumanTrip,humanTripDistance} from './human-stair-gait.js';

// The pursuit keeps moving for a few strides after the last riser. Blending
// to the cabin gait lets both boots travel with the pelvis beyond the last
// scheduled stair footprint, instead of stretching back toward the landing.
export function posePursuitStairs(milo,{trip,at,entry},time,moving,health){
  const lane=trip.frame(at);
  const turn=Math.min(1,Math.max(0,(at-trip.length-2.46)/.79));
  const yaw=lane.yaw+trip.side*Math.PI*turn*turn*(3-2*turn);
  milo.position.set(lane.x,lane.y,lane.z);
  milo.rotation.set(0,yaw,0);
  const arrival={entry};
  if(at>=trip.length){
    const walkDistance=humanTripDistance(trip,trip.length,arrival)+at-trip.length;
    animateMilo(milo,{moving,climbing:false,walkYaw:yaw,walkDistance,facing:Math.sign(lane.dx),time,dt:0,health});
    return;
  }
  poseHumanTrip(milo,trip,at,time,{arrival,moving,
    cabinPose:(walkDistance,walkStride)=>animateMilo(milo,{
      moving,climbing:false,walkYaw:yaw,walkDistance,walkStride,
      facing:Math.sign(lane.dx),time,dt:0,health
    })
  });
}
