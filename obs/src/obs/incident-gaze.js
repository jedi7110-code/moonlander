import {MathUtils,Vector3} from 'three';
import {ease} from './curtis-incident.js';
import {gazeAt} from './crew-face.js';

// Where Milo's eyes are while Curtis changes in front of him: on his face, on the arm as it swells and blisters, and on
// his face again. The eyes get there first and in a jump, the head comes after them (`look` and `arm` in
// incident-concern.js); as it turns, they come back to the middle by themselves. By what has run on the screen.
export const WATCH=Object.freeze({from:3.78,arm:13.78,face:17.84,jump:.07,left:.42,up:.25,down:.34});
export const onTheArm=clock=>ease(WATCH.arm,WATCH.arm+WATCH.jump,clock)*(1-ease(WATCH.face,WATCH.face+WATCH.jump,clock));
// How far the eyes have to turn in this head to look at a place in the world: radians to his left, and up.
const middle=new Vector3(),way=new Vector3();
export function turnTo(head,place){
  const [a,b]=head.userData.eyes;middle.addVectors(a.position,b.position).multiplyScalar(.5);
  head.worldToLocal(way.copy(place)).sub(middle);
  return [Math.atan2(way.x,way.z),Math.atan2(way.y,Math.hypot(way.x,way.z))];
}
// Call it last, when the head is where it will be shown. `since`: seconds since the last picture, Infinity after a cut;
// `place`: what he looks at, or null for nothing in particular.
export function createWatch(head){
  const at=[0,0];let held=0;
  return (clock,since,place)=>{
    const face=head.userData;if(!face?.setGaze)return null;
    const quick=tau=>tau?1-Math.exp(-since/tau):1;let hold=0;
    if(place){
      const aim=turnTo(head,place);
      // What lies behind him he does not see: there his eyes go where he goes.
      hold=ease(WATCH.from,WATCH.from+WATCH.jump,clock)*(1-MathUtils.smoothstep(Math.hypot(...aim),.80,1.20));
      // They follow within a few hundredths of a second.
      if(hold)for(const [k,low,high]of [[0,-WATCH.left,WATCH.left],[1,-WATCH.down,WATCH.up]])at[k]+=(MathUtils.clamp(aim[k],low,high)-at[k])*quick(held?.035:0);
    }
    held+=(hold-held)*quick(hold>held?.035:.14);if(held<1e-4)held=0; // (and let go of it without a jerk)
    // They rest now on one point of it, now on another: his eyes, his mouth.
    const idle=gazeAt(clock),[left,up]=at.map((v,k)=>v*held+idle[k]*(1-.72*held));
    face.setGaze(left,up);
    // The upper lid goes with the eye, down and up: or, looking up at a taller man, he would seem half asleep.
    // (a blink is a blink wherever he looks)
    const lid=face.growth.blink,moved=(up<0?.42*Math.max(0,-up-.05):-1.1*up)*held;
    face.setBlink(Math.max(0,lid+(1-lid)*moved));
    return [left,up];
  };
}
