import {Quaternion,Vector3} from 'three';
import {armExcess,swivelArm,markSettled} from './arm-limits.js';

// An arm that holds its hand somewhere can still have its elbow higher or lower, further in or out. Where the
// reckoning that keeps the joints at ease (arm-limits.js) passes from one such elbow to another, or a motion hands
// over to the next with the hand in the same place, the elbow would jump by centimetres within a frame. The jump is
// taken up over a third of a second instead. The hand stays exactly where it is, and turned as it is.
export const ELBOW_STEADY=Object.freeze({
  jolt:12,       // m/s²: a change of the elbow's own speed round the line from shoulder to wrist that no motion asks for
  settle:14,     // 1/s: how fast what was taken up is given back
  most:1.2,      // rad: anything beyond is another pose, not a jump of the elbow
  straight:.012, // m: an arm this straight has no elbow to speak of
});
const axis=new Vector3(),limb=new Vector3(),was=new Vector3(),cross=new Vector3(),carry=new Quaternion();

export class ElbowSteady{
  constructor(root){this.root=root;this.arms=root.userData.arms.map(()=>this.fresh());}
  fresh(){return{axis:new Vector3(),out:new Vector3(),known:false,speed:0,offset:0,drift:0};}
  reset(){this.arms=this.arms.map(()=>this.fresh());}
  // Call once a frame's pose is complete. dt 0: the same moment again. detect: look for jumps. quick: as in milo-pose-blend.js.
  apply(dt,{detect=true,quick=1}={}){
    let moved=false;
    this.root.userData.arms.forEach((rig,i)=>{
      const state=this.arms[i],{arm,elbow,hand}=rig;
      // the line from shoulder to wrist, and which way the elbow stands off from it
      axis.copy(hand.position).applyQuaternion(elbow.quaternion).add(elbow.position).applyQuaternion(arm.quaternion).normalize();
      limb.copy(elbow.position).applyQuaternion(arm.quaternion);limb.addScaledVector(axis,-limb.dot(axis));
      const radius=limb.length();
      if(dt>0){
        if(state.known&&radius>ELBOW_STEADY.straight&&state.out.length()>ELBOW_STEADY.straight){
          was.copy(state.out).applyQuaternion(carry.setFromUnitVectors(state.axis,axis));
          const turned=Math.atan2(cross.crossVectors(was,limb).dot(axis),was.dot(limb)),expected=state.speed*dt;
          if(detect&&Math.abs(turned-expected)*radius>ELBOW_STEADY.jolt*quick*quick*dt*dt&&Math.abs(state.offset-turned+expected)<ELBOW_STEADY.most)
            // (the elbow goes on as it was going)
            state.offset-=turned-expected;
          else state.speed=turned/dt;
        }else state.speed=0;
        const {settle}=ELBOW_STEADY,push=(state.drift+settle*state.offset)*dt,left=Math.exp(-settle*dt);
        state.offset=(state.offset+push)*left;state.drift=(state.drift-settle*push)*left;
        if(Math.abs(state.offset)*radius<1e-4&&Math.abs(state.drift)*radius<1e-3)state.offset=state.drift=0;
        state.axis.copy(axis);state.out.copy(limb);state.known=true;
      }
      if(!state.offset)return;
      moved=true;
      // As far as the wrist allows: where the hand has moved on, the old elbow may be out of its reach.
      const upper=arm.quaternion.clone(),held=hand.quaternion.clone(),strain=()=>Math.max(...Object.values(armExcess(rig))),before=Math.max(strain(),.01);
      const turn=angle=>{arm.quaternion.copy(upper);hand.quaternion.copy(held);swivelArm(rig,angle);return strain()<=before;};
      if(!turn(state.offset)){
        let low=0,high=1;for(let k=0;k<8;k++){const mid=(low+high)/2;if(turn(state.offset*mid))low=mid;else high=mid;}
        turn(state.offset*low);if(dt>0){state.offset*=low;state.drift*=low;}
      }
      markSettled(rig);
    });
    if(moved)this.root.userData.updateWristTwists?.();
    return moved;
  }
}
