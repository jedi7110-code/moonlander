import * as THREE from 'three';
import {getStation} from './layout.js';

// His bed lies in the wall (bunk.js). depth: where his hips lie; edge: the front of the padded sill he sits down on.
export const BUNK_BED={depth:-2.16,top:.59,length:2.22,width:.97,edge:-1.558,transition:2,duration:getStation('bunk').dur/1000};
// From the aisle to where he stands with his back to the sill, and where his hips are once he sits on it.
export const BUNK_WAY={walkDepth:.78,standingDepth:BUNK_BED.edge+.275,seatDepth:BUNK_BED.edge-.155};

export function reclineProgress(time,duration,transition=2){
  const t=THREE.MathUtils.clamp(Math.min(time,duration-time)/transition,0,1);
  return t*t*(3-2*t);
}

export const RECLINE_EXIT_SECONDS=2;
export function reclineExitProgress(exit){return exit.progress*(1-THREE.MathUtils.smoothstep(exit.age,0,RECLINE_EXIT_SECONDS));}

export function applyReclinedPose(root,progress,top,startYaw=Math.PI/2){
  const angle=-Math.PI/2*progress,hip=.988;
  const {body,head,arms,legs}=root.userData;
  root.rotation.y=startYaw+Math.atan2(Math.sin(Math.PI/2-startYaw),Math.cos(Math.PI/2-startYaw))*THREE.MathUtils.smoothstep(progress,0,.3);
  // Pivot at the hips, keeping the back on the support instead of rotating about the feet.
  body.rotation.x=angle;
  const seated=THREE.MathUtils.smoothstep(progress,0,.3);
  body.position.set(0,hip+(top+.12-hip)*seated-Math.cos(angle)*hip,-Math.sin(angle)*hip);
  head.rotation.set(0,0,0);
  for(const {arm,elbow}of arms){arm.rotation.x=-.1;elbow.rotation.x=-.18;}
  const sitting=Math.sin(progress*Math.PI);
  for(const {leg,knee,boot}of legs){leg.rotation.x=-1.25*sitting;knee.rotation.x=1.4*sitting;boot.rotation.x=-.15*sitting;}
}
