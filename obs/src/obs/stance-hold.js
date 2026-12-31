import {MathUtils,Quaternion,Vector3} from 'three';
import {solveHingeLeg} from './leg-ik.js';

// The foot he stands on stays where it came down while the walk of the aisle and the walk of the stairs are mixed
// (human-stair-gait.js: on the floor before the first flight and after the last). Each of the two keeps its own foot still,
// but not in the same place, and the first cannot shorten its steps as much as the stairs ask for: mixed, the foot was
// dragged 6 to 14 cm a step. Here whatever a standing foot is moved by is taken off it again, and let go of while it swings.
export const STANCE_HOLD=Object.freeze({
  still:[.45,.95],  // m/s along the floor: a foot slower than the first stands, one faster than the second swings
  swing:.095,       // s: how fast a swinging foot comes back to where the walk has it
  rest:.25,         // ... and one he stands on, once he is off the stairs and stops
  floor:[.02,.05],  // m its sole is off the floor: down to the first it is on it, from the second on it is not
  most:.16,         // m: never farther apart than this
  reach:.985,       // of the leg's length: it is not stretched farther for it than so, or than the walk itself stretches it
  heel:.39,         // rad: so far his heel comes up instead
  lower:.09,        // s: how fast it is let down again
});
const HEEL=new Vector3(0,-.107,-.09),TOE=new Vector3(0,-.107,.175),ACROSS=new Vector3(1,0,0);

const joints=({leg,knee,boot})=>[leg,knee,boot];

export class StanceHold{
  constructor(root){this.root=root;this.floor=null;this.feet=root.userData.legs.map(rig=>({rig,apart:new Vector3(),was:null,from:null,slow:1,walk:null,down:false,raise:0}));}
  reset(){for(const foot of this.feet){foot.apart.set(0,0,0);foot.was=foot.from=foot.walk=null;foot.slow=1;foot.down=false;foot.raise=0;}}
  // Call before the next pose is made: his legs as the walk had them. (A turn on the spot sets off from the feet it finds, and
  // with the held ones, as he waits at the stairs, it would have them farther off with every picture.)
  release(){for(const foot of this.feet)if(foot.walk){joints(foot.rig).forEach((joint,i)=>joint.quaternion.copy(foot.walk[i]));foot.walk=null;}}
  // Call once the frame's pose is complete. floor: the height of the deck he walks on, where the two walks are mixed, or null;
  // walking: he walks, there or elsewhere. passed: the time the cabin itself has gone on by since the last picture. A quick
  // screen shows some moments twice (0), only his heading easing on in between: how fast a foot goes is told by the others.
  apply(dt,{floor=null,walking=floor!==null,passed=dt}={}){
    const mixed=floor!==null;if(mixed)this.floor=floor;
    for(const foot of this.feet){
      const {rig,apart}=foot;
      // (off the stairs again, or on their first tread: the foot he has on the floor is held until it leaves it. The next one is not:
      // he may stop on it, and it would be drawn back under him)
      const held=mixed||(foot.down&&=walking);
      if(!held&&apart.lengthSq()<1e-10&&foot.raise<1e-3){apart.set(0,0,0);foot.raise=0;if(!walking){foot.was=foot.from=null;foot.slow=1;continue;}}
      rig.boot.updateWorldMatrix(true,false);
      const now=[HEEL,TOE].map(p=>rig.boot.localToWorld(p.clone()));
      if(dt>0){
        if(foot.was){
          // (it rolls from the heel to the toes: the one that moves less is the one on the floor)
          const [a,b]=now.map((p,i)=>p.clone().sub(foot.was[i]).setY(0)),move=a.lengthSq()<b.lengthSq()?a:b;
          if(passed>0)foot.slow=1-MathUtils.smoothstep(Math.min(...now.map((p,i)=>Math.hypot(p.x-foot.from[i].x,p.z-foot.from[i].z)))/passed,...STANCE_HOLD.still);
          const slow=foot.slow;
          const stands=held?slow*(1-MathUtils.smoothstep(Math.min(now[0].y,now[1].y)-this.floor,...STANCE_HOLD.floor)):slow;
          if(held){apart.addScaledVector(move,-stands);foot.down=stands>.5;}
          if(walking)apart.multiplyScalar(Math.exp(-dt/STANCE_HOLD.swing*(1-stands)));
          else apart.multiplyScalar(Math.exp(-dt/STANCE_HOLD.rest));
          apart.clampLength(0,STANCE_HOLD.most);
        }
        foot.was=now;if(passed>0||!foot.from)foot.from=now;
      }
      foot.raise*=Math.exp(-dt/STANCE_HOLD.lower);
      if(apart.lengthSq()>1e-8||foot.raise>1e-3){foot.walk=joints(rig).map(joint=>joint.quaternion.clone());this.move(foot);}
    }
  }
  // The boot moved by `apart`; the knee bends in the plane it is in. Where the leg is too short for it his heel comes up, over the
  // toes, and only what is missing even then is taken off `apart`: stretched straight and let go, the knee would jerk.
  // (and it is let down no quicker than it can be: let go of as the foot swings, it dropped 25 degrees in three pictures)
  move(held){
    const {rig:{leg,knee,boot},apart}=held;
    const pelvis=leg.parent,turned=leg.quaternion.clone().multiply(knee.quaternion).multiply(boot.quaternion),pole=new Vector3(0,0,1).applyQuaternion(leg.quaternion);
    const at=boot.getWorldPosition(new Vector3()),from=pelvis.worldToLocal(at.clone()),by=pelvis.worldToLocal(at.add(apart)).sub(from),hip=leg.position;
    const most=Math.max(from.distanceTo(hip),STANCE_HOLD.reach*(knee.position.length()+boot.position.length()));
    const foot=new Quaternion(),raised=new Vector3(),ankle=new Vector3();
    const lift=angle=>{
      foot.copy(turned).multiply(new Quaternion().setFromAxisAngle(ACROSS,angle));
      raised.copy(TOE).applyQuaternion(turned).sub(ankle.copy(TOE).applyQuaternion(foot));
      return ankle.copy(from).add(by).add(raised).distanceTo(hip)-most;
    };
    let raise=0;
    if(lift(0)>0){
      raise=STANCE_HOLD.heel;
      if(lift(raise)<=0){let low=0,high=raise;for(let i=0;i<14;i++){const mid=(low+high)/2;if(lift(mid)>0)low=mid;else high=mid;}raise=high;}
    }
    raise=held.raise=Math.max(raise,held.raise);
    if(lift(raise)>1e-9){
      // |from + raised + share * by - hip| = most
      const o=from.clone().add(raised).sub(hip),a=by.lengthSq(),b=o.dot(by),c=o.lengthSq()-most*most,share=a>1e-12?MathUtils.clamp((-b+Math.sqrt(Math.max(0,b*b-a*c)))/a,0,1):0;
      apart.multiplyScalar(share);by.multiplyScalar(share);lift(raise);
    }
    solveHingeLeg({leg,knee,boot},ankle,pole);
    boot.quaternion.copy(leg.quaternion).multiply(knee.quaternion).invert().multiply(foot);
    boot.updateWorldMatrix(true,false);
  }
}
