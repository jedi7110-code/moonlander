// Her ordinary walk on level floor, after photographs and films of walking cats (studies/lucy-ginger/README.md).
//
// The first cat takes short steps, crouched. Lucy takes longer ones, STRIDE.long times as long: the leader's clip is played
// that much slower, and every paw swings that much farther, so that a planted paw still goes back just as fast as the floor.
// She stands taller over them, her shoulders glide after the paws, and hips and breast sway against each other.
import {Quaternion,Vector3} from 'three';

// Metres of the model. long: times the leader's step. rise: how much taller she goes than the leader's crouch, hips and shoulders.
// fore, hind: how far the middle of the step is moved forward. glide: by what share of a fore paw's reach its shoulder follows;
// vault: how far the shoulder comes down at either end of the step; bob: how far it sinks on the side whose paw is in the air.
// cannon: how far the hind cannon leans (degrees, toes ahead of the hock) under the hip, and per metre the paw is ahead of it.
// yaw, twist: hips and breast, radians per metre that one paw is ahead of the other; roll: radians and sway: metres, towards the standing side.
export const STRIDE={long:1.28,rise:[.0075,.0095],fore:.0115,hind:.0015,glide:.27,vault:.0085,bob:.0035,cannon:{under:18,ahead:470,most:[-32,52]},yaw:.65,twist:.40,roll:.05,sway:.0028,
  ease:.30};                                                 // metres of way in which she falls into this walk, and out of it

// Keeps count of the leader's clip. lead(options): the same options with the way the leader is to have gone; on: 0..1, how far she is in this walk.
export function createStride(){
  let real=null,led=0,on=0,still=9;
  const long=()=>1+(STRIDE.long-1)*on;
  return {
    lead(o){
      if(o.passage||o.hop||o.walkDistance===undefined){real=null;on=0;return o;}
      const d=real===null?0:o.walkDistance-real,want=o.moving&&!o.turn&&!o.run?1:0;if(real===null)led=o.walkDistance;
      real=o.walkDistance;
      if(Math.abs(d)>.25)led+=d;                              // set down somewhere else
      else{
        // From a stand she begins with a long step at once: her paws are not on their way yet.
        const by=o.run?(o.dt??1/60)/.12:Math.abs(d)/STRIDE.ease;
        if(!o.moving&&!o.run)still+=o.dt??1/60;else{if(still>.5&&want)on=1;still=0;}
        on+=Math.max(-by,Math.min(by,want-on));led+=d/long();
      }
      return {...o,walkDistance:led};
    },
    // On the stairs the leader's own gait counts; until she is up on them she goes over into it.
    stairs(way){on=Math.max(0,on-Math.abs(way)/STRIDE.ease);real=null;},
    // How long her steps still are, so many metres on to the stairs.
    fading(){const from=on;return way=>1+(STRIDE.long-1)*Math.max(0,from-way/STRIDE.ease);},
    ledTo:d=>real===null?d:led+(d-real)/long(),
    get on(){return on;},get long(){return long();},
  };
}

const UP=new Vector3(0,1,0),AHEAD=new Vector3(0,0,1),A=new Quaternion();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// How hips and breast turn and shift with the paws. ahead, lift: how far each paw is forward of where it stands at rest, and how high.
export function swayOf({ahead,lift}){
  const up=n=>clamp(lift[n]/.022,0,1),hips=clamp((ahead.feet_L-ahead.feet_R)*-STRIDE.yaw,-.10,.10),breast=clamp((ahead.paw3_L-ahead.paw3_R)*-STRIDE.twist,-.07,.07),side=up('feet_R')-up('feet_L');
  return {hips,breast,roll:-side*STRIDE.roll,x:side*STRIDE.sway};
}
export const turnBy=(q,yaw,roll)=>q.premultiply(A.setFromAxisAngle(AHEAD,roll)).premultiply(A.setFromAxisAngle(UP,yaw));
