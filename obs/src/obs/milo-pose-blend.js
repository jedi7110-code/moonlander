import {Quaternion} from 'three';
import {updateMiloSpine} from './milo-spine.js';
import {updateMiloNeck} from './milo-neck.js';
import {headingEase} from './heading.js';
import {armExcess,turnHand,markSettled} from './arm-limits.js';
import {ElbowSteady} from './arm-steady.js';

// A safety net for hand-overs between two authored motions. Where one motion
// ends in another pose than the next one starts in, the figure would change
// pose within one frame. Any such jump (a joint turning faster than a person's
// could, or the pelvis moving faster within the figure) is taken up over a
// short moment instead: the figure goes on from the pose it was shown in.
// Motions that hand over properly (the planned walk, the turns, the stair
// trips) never reach these limits and pass through untouched.
export const MILO_POSE_BLEND=Object.freeze({
  // s to take a jump up in: longer for a larger one (sitting down at the console is not done in a quarter second)
  seconds:.28,perMetre:.6,perRadian:.14,longest:.75,
  // rad/s by part (walking and climbing stay below these)
  turn:{trunk:11,arm:27,leg:25},
  // m/s of a joint's own position (the pelvis within the figure)
  shift:1.6,
  // m/s²: a hand's change of speed about its shoulder. A hand that is suddenly some centimetres on has jumped,
  // even where no joint turned faster than it could.
  jolt:45,
  // m/s: up to here the limits above hold as they are. Driven faster (the chase), all his joints go faster by as much.
  walk:1.5,
  // the figure's own frame: moved or turned faster than this (m/s, rad/s), it has been put somewhere else
  frame:{shift:3.5,turn:14},
});

// How much quicker than a walk his joints go at this pace (m/s). Left out of a run, the net takes every step of it
// for a jump: he never gets out of the blend, his strides shrink to half and his feet drag.
export const quickness=speed=>Math.max(1,Math.abs(speed)/MILO_POSE_BLEND.walk);

const within=({side},elbow,hand)=>Object.values(armExcess({side,elbow:{quaternion:elbow},hand:{quaternion:hand}})).every(past=>past<1);

const NONE=new Quaternion();
export class MiloPoseBlend{
  constructor(root){
    const {body,chest,head,arms,legs}=root.userData,T=MILO_POSE_BLEND.turn;
    this.root=root;
    this.joints=[[body,T.trunk],[chest,T.trunk],[head,T.trunk],...arms.flatMap(a=>[[a.arm,T.arm],[a.elbow,T.arm],[a.hand,T.arm]]),...legs.flatMap(l=>[[l.leg,T.leg],[l.knee,T.leg],[l.boot,T.leg]])];
    this.hands=arms.map(a=>this.joints.findIndex(([joint])=>joint===a.hand));
    this.earlier=null;this.raw=null;this.shown=null;this.from=null;this.age=0;this.elbows=new ElbowSteady(root);
  }
  snapshot(){return this.joints.map(([joint])=>({q:joint.quaternion.clone(),p:joint.position.clone()}));}
  reset(){this.earlier=this.raw=this.shown=this.from=this.pace=this.reach=this.place=this.before=this.facing=null;this.span=0;this.elbows.reset();}
  // Take up whatever the next frame's pose differs by from the one shown now (for a hand-over
  // known not to be exact: a short walk running on into a stair trip).
  // walking: he walks on through it, in the same step. Only what the two poses differ by is then let go of, and the pose goes
  // on moving underneath: taken along as it was, the pose shown before dragged the foot he stands on 0.2 m over the floor.
  // (the next motion may also stand the figure itself a little beside where it was going: taken up with the rest)
  begin({walking=false}={}){this.pending=true;this.walking=walking;}
  // Call once the frame's pose is complete. Returns true while a jump is being taken up.
  // detect: look for jumps (false where the motion itself is quick and exact: the ladder, the
  // stair flights; a blend asked for with begin() is still carried out)
  // quick: how much quicker than in a walk the joints go by themselves (quickness)
  // (last of all the elbows: one that jumps while its hand stays is steadied, arm-steady.js)
  apply(dt,options){const active=this.blend(dt,options);this.elbows.apply(dt,options);return active;}
  blend(dt,{detect=true,quick=1}={}){
    // (the same moment again, paused or drawn twice: the pose it was shown in)
    if(!(dt>0)){if(this.from)this.show(this.snapshot());return Boolean(this.from);}
    const raw=this.snapshot(),step=Math.min(dt,.05),place=this.root.position.clone(),facing=this.root.quaternion.clone();
    // Where the figure's frame itself is put somewhere else (onto the exercise bike and off it:
    // the frame changes and the pelvis' offset with it, the body staying where it is), the
    // poses kept from before are carried over into the new frame. A frame that also turns
    // at once is a new start: there is nothing to take up.
    const before=this.before,old=this.before=this.place,turned=this.facing&&facing.angleTo(this.facing)>MILO_POSE_BLEND.frame.turn*step;
    this.place=place;this.facing=facing;
    // (how much of the movement of the picture before belongs in this one: that one may have been slow to come)
    const on=this.span>0?dt/this.span:1;this.span=dt;
    if(turned){this.earlier=null;this.raw=raw;this.shown=raw;this.pace=null;this.reach=null;this.from=null;this.pending=false;this.elbows.reset();return false;}
    const carried=this.pending&&this.walking&&before;
    if(old&&(carried||place.distanceTo(old)>MILO_POSE_BLEND.frame.shift*step)){
      const shift=(carried?old.clone().addScaledVector(old.clone().sub(before),on):old.clone()).sub(place).applyQuaternion(facing.clone().invert());
      // (joint 0 is the pelvis; the kept poses may be one and the same)
      for(const pose of new Set([this.earlier,this.raw,this.shown,this.from]))if(pose)pose[0].p.add(shift);
    }
    // where the hands are from their shoulders, and how they move
    const reach=this.root.userData.arms.map(({arm,elbow,hand})=>hand.position.clone().applyQuaternion(elbow.quaternion).add(elbow.position).applyQuaternion(arm.quaternion));
    const pace=this.raw&&this.reach?reach.map((at,i)=>at.clone().sub(this.reach[i]).divideScalar(step)):null;
    let started=false;
    if(this.raw){
      const jolted=Boolean(this.pace&&pace)&&pace.some((v,i)=>v.distanceTo(this.pace[i])>MILO_POSE_BLEND.jolt*quick*quick*step);
      const jumped=this.joints.some(([,limit],i)=>raw[i].q.angleTo(this.raw[i].q)>limit*quick*step||raw[i].p.distanceTo(this.raw[i].p)>MILO_POSE_BLEND.shift*quick*step);
      if((detect&&(jumped||jolted))||this.pending){
        this.from=this.shown;this.age=0;started=true;
        const B=MILO_POSE_BLEND,shift=Math.max(...raw.map((joint,i)=>joint.p.distanceTo(this.shown[i].p))),turn=Math.max(...raw.map((joint,i)=>joint.q.angleTo(this.shown[i].q)));
        this.seconds=Math.min(B.longest,B.seconds+B.perMetre*shift+B.perRadian*turn);
        // (not the arms: they touch nothing, and keep to what an arm can do on the way)
        // (from where the joint would be by now, going on as it was: not a moment behind)
        this.apart=this.pending&&this.walking&&this.earlier?raw.map((joint,i)=>{
          if(this.joints[i][1]===B.turn.arm)return null;
          const last=this.raw[i],was=this.earlier[i],shown=this.shown[i];
          return {q:NONE.clone().slerp(last.q.clone().multiply(was.q.clone().invert()),on).multiply(shown.q).multiply(joint.q.clone().invert()),
            p:shown.p.clone().addScaledVector(last.p.clone().sub(was.p),on).sub(joint.p)};
        }):null;
      }
    }
    this.pending=false;
    // (the way it jumped is not how it was going, nor is a quick, exact motion the measure of what follows)
    // (a jump just taken up is not how he was going)
    this.earlier=started?raw:this.raw;this.raw=raw;this.reach=reach;this.pace=started||!detect?null:pace;
    if(this.from){
      this.age+=dt;
      if(this.age>=this.seconds)this.from=null;
      else this.show(raw);
    }
    this.shown=this.from?this.snapshot():raw;
    return Boolean(this.from);
  }
  // The pose on the way from the one he was shown in to raw.
  show(raw){
    const w=headingEase(this.age/this.seconds);
    this.joints.forEach(([joint],i)=>{
      const apart=this.apart?.[i];
      if(apart){joint.quaternion.copy(NONE).slerp(apart.q,1-w).multiply(raw[i].q);joint.position.copy(raw[i].p).addScaledVector(apart.p,1-w);}
      else{joint.quaternion.copy(this.from[i].q.clone().slerp(raw[i].q,w));joint.position.lerpVectors(this.from[i].p,raw[i].p,w);}
    });
    // Both ends are poses an arm can hold, and so are the ones between if forearm and wrist
    // go each by its own angle; settling them would add a second movement.
    this.root.userData.arms.forEach((rig,k)=>{
      const at=this.hands[k],from=this.from[at].q,to=raw[at].q;
      if(within(rig,this.from[at-1].q,from)&&within(rig,raw[at-1].q,to))turnHand(rig.hand.quaternion,rig.side,from,to,w);
      markSettled(rig);
    });
    this.root.userData.updateWristTwists?.();updateMiloSpine(this.root);updateMiloNeck(this.root);
  }
}
