import {viewingWallFaceZ} from './viewing-wall-profile.js';
import {CABIN_FLOOR_Y} from './layout.js';

// Whether a camera stands within the ship, by so much (m): then the wall toward space is there too. From outside it would
// hide everything.
export function inside({y,z},room=.12){
  const floor=CABIN_FLOOR_Y.filter(level=>level<=y+.01).reduce((a,b)=>Math.max(a,b),-Infinity);
  return z<viewingWallFaceZ(Math.min(3.02,Math.max(.146,y-floor)))-room;
}
// That is settled when a shot begins, and holds until the next, or until the camera backs out through the wall: it never
// comes or goes in the middle of one.
export function enclosing(){
  let last=null,on=false;
  return at=>{on=!last||last.distanceTo(at)>.25?inside(at):on&&inside(at,0);last=at.clone();return on;};
}
