import {ease,MEET_X} from './curtis-incident.js';
import {planMiloWalk,miloWalkState} from './milo-gait.js';

// Milo, when Curtis cries out: he frowns at him, comes to his side and gently brings a hand up to his back, without ever
// touching him. The second scream makes him hesitate; the hand waits in the air where it is, whatever Curtis does under
// it, until the arm bursts open and he backs off to where he stood. By what has run on the screen (screenTime in curtis-incident.js), so that he keeps moving while the
// film itself stands still.
const SIDE={x:3.47,z:.93},FROM={x:MEET_X,z:.78},WAY=Math.hypot(SIDE.x-FROM.x,SIDE.z-FROM.z);
const plan=planMiloWalk(WAY,.62);
const HURRY=1.25; // (he is worried: quicker than he would stroll)
export const CONCERN=Object.freeze({sets:4.35,flinch:6.50,back:14.15,arrives:4.35+plan.duration/HURRY,gone:14.15+plan.duration/HURRY});
const HAND={far:[-.40,1.20,-.44],near:[-.240,1.450,-.232],drift:[.005,.006,.005]};
export function concernAt(clock){
  if(clock<1||clock>CONCERN.gone+8)return null;
  const coming=clock<CONCERN.arrives,leaving=clock>=CONCERN.back;
  const walked=coming?(clock-CONCERN.sets)*HURRY:leaving?plan.duration-(clock-CONCERN.back)*HURRY:plan.duration;
  const state=miloWalkState(plan,Math.max(0,Math.min(plan.duration,walked))),share=Math.max(0,Math.min(1,state.x/WAY));
  const start=ease(CONCERN.flinch,CONCERN.flinch+.75,clock),again=ease(7.4,10.2,clock),off=ease(13.85,14.30,clock);
  // How near the hand has come: slowly out, a little back as he hesitates, slowly out again. 1 is as near as it gets.
  const close=ease(4.9,6.9,clock)*(1-.26*start*(1-again))*(1-.35*ease(11.4,12.4,clock)); // (Curtis straightens up at the end)
  return {
    x:FROM.x+(SIDE.x-FROM.x)*share-FROM.x,z:(SIDE.z-FROM.z)*share,gait:coming&&clock>CONCERN.sets?state:null, // (away from him he goes on his own feet: incident-cast.js)
    turn:.16*ease(4.3,4.8,clock)*(1-ease(5.2,6.1,clock))-.17*ease(5.2,6.1,clock)*(1-ease(14.25,15.35,clock)),
    reach:ease(4.7,6.2,clock)*(1-off),close,
    // his wrist, from the place where Curtis stands (m): a place in the air, clear of his back even as he rears up
    hand:HAND.far.map((v,k)=>v+(HAND.near[k]-v)*close+HAND.drift[k]*Math.sin(clock*(1.1+.37*k)+k)),
    lean:ease(4.7,6.2,clock)*(1-.30*start*(1-.7*again))*(1-ease(13.9,14.4,clock)),
    start:.40*start*(1-ease(CONCERN.flinch+.75,CONCERN.flinch+1.6,clock)),
    look:ease(3.95,4.4,clock)*(1-ease(19.6,20.8,clock)),
    // (what he stares at while it swells and blisters: the arm, not the face)
    arm:ease(13.95,14.7,clock)*(1-ease(18.0,18.9,clock)),
    worry:ease(3.95,4.5,clock)*(1-ease(CONCERN.gone+5.6,CONCERN.gone+7.4,clock))
  };
}
