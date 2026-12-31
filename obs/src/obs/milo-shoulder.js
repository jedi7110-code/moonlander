// The flesh of the shoulder. The skin of the upper arm used to hang on the arm's own bone from the shoulder down, and that bone
// runs 5.5 cm in front of the middle of the flesh: an arm turned about its own length swung its flesh round the bone, up to
// the very top of the shoulder, which stood up as a lump behind a hollow. On a man the muscle over the joint is held by
// collarbone and shoulder blade. It points where the arm points and does not turn; the turn comes in on the way down, and the
// shoulder itself rises as the arm goes up. (2026-12-30)
// Elbow, forearm and hand stay where the poses put them: only the skin above the elbow is hung anew.
import {BIND_ARM_X,UPPER_ARM,SHOULDER} from './figure-size.js';
import {Bone,MathUtils,Matrix4,Quaternion,Vector3} from 'three';

const {clamp,lerp,smoothstep}=MathUtils,RAD=Math.PI/180;
// The middle of the arm's flesh as it is modelled, and its hinge at the elbow (milo-elbow.js).
const MIDDLE={x:.212,z:-.055},HINGE=-.054;
// The turn of the arm is spread over the skin between these heights (metres over the deck, the arm hanging), in steps of a quarter.
const TOP=1.490,FULL=1.235,STEPS=4;
// Reaching forward, the middle of the shoulder goes along by a part of the way the arm's bone swings it, and sinks by less; at
// his side the head of the arm slides down in its socket. Collarbone and shoulder blade rise meanwhile, over the head once more
// (HIGH), and come forward.
const ALONG=.55,SINK=.40,SLIDE=.010,RISE=.022,HIGH=.012,FORWARD=.012;
// The muscle over the joint swells as it lifts the arm: it fills the hollow between the end of the collarbone and the arm. Of
// what is all arm the top swells with it (CAP), less and less on the way down: else the swelling ends in a step. An arm that
// reaches forward draws the shoulder long; swollen as much as at his side it would come to a point.
const PLUMP=.038,AHEAD=.8,CAP=.6;
const capShare=(x,y)=>CAP*smoothstep(y,1.42,1.52)*smoothstep(Math.abs(x),.195,.235);
// Rounds in which trunk and arm are evened out into each other over the top of the shoulder. Eight centimetres of skin come to lie
// on three there: where the one goes over into the other quickly, they fold. The neck keeps what it has: the head is sewn to it.
const EVEN=30,evenShare=(x,y)=>.5*smoothstep(y,1.45,1.50)*smoothstep(Math.abs(x),.11,.15);
// How much of that rise the skin of the trunk takes at a place: all of it beside the joint, none at the neck and down the chest.
const girdleShare=(x,y)=>smoothstep(Math.abs(x),.085,.180)*smoothstep(y,1.38,1.48);

export const turnShare=y=>smoothstep(TOP+FULL-y,FULL,TOP);
const heightOf=share=>{let a=FULL,b=TOP;for(let i=0;i<24;i++){const y=(a+b)/2;if(turnShare(y)>share)a=y;else b=y;}return(a+b)/2;};

const DOWN=new Vector3(0,-1,0),q=new Quaternion(),lean=new Quaternion(),swing=new Quaternion(),turn=new Quaternion(),still=new Quaternion();
const way=new Vector3(),from=new Vector3(),to=new Vector3(),line=new Vector3(),at=new Vector3();
// The turn of an arm about its own length, his right arm seen in the mirror, in radians: how far beyond the pose in which it
// would have come up from hanging by the shortest way. A lowered arm is turned by 110 degrees either way at most; raised behind
// the head it goes on to 213. Where the two readings of one pose meet (nobody holds an arm there) the turn fades out.
export function armTurn(angle,lift){
  const end=lerp(180,262,smoothstep(lift,88*RAD,108*RAD))*RAD,full=2*Math.PI,a=angle-full*Math.floor((angle+full-end)/full);
  return a*smoothstep(end-a,0,38*RAD)*smoothstep(a+full-end,0,24*RAD);
}
// Where the flesh of the upper arm lies: from the middle of the shoulder to the hinge of the elbow, and how it points there.
// Everything in the frame of the figure's body. The sleeves lie round the same line (milo-clothes.js).
export function shoulderLine({chest},{arm,side},out={from:new Vector3(),to:new Vector3(),rise:new Vector3(),swing:new Quaternion(),turn:0,lift:0,ahead:0}){
  q.copy(chest.quaternion).invert().multiply(arm.quaternion);swing.setFromUnitVectors(DOWN,way.copy(DOWN).applyQuaternion(q));
  turn.copy(swing).invert().multiply(q);out.lift=Math.acos(clamp(-way.y,-1,1));
  out.turn=side*armTurn(side*2*Math.atan2(turn.y,turn.w),out.lift);
  // (in the frame of the chest: hanging, and swung along)
  const up=smoothstep(out.lift,25*RAD,110*RAD);out.rise.set(0,RISE*up+HIGH*smoothstep(out.lift,85*RAD,130*RAD),FORWARD*way.z*up);
  out.ahead=Math.min(1,(Math.max(0,way.z)/Math.max(.2,Math.hypot(way.x,way.z)))**2);
  from.set(side*(MIDDLE.x-BIND_ARM_X),0,MIDDLE.z);at.copy(from).applyQuaternion(swing).sub(from);
  // (over his head the whole shoulder has gone round with the arm)
  const over=.5*smoothstep(out.lift,95*RAD,130*RAD),along=lerp(ALONG,.9,over);
  out.from.set(from.x+at.x*along,at.y*lerp(at.y<0?SINK:0,.9,over)-SLIDE*smoothstep(out.lift,15*RAD,80*RAD),from.z+at.z*along);
  out.from.multiply(arm.scale).applyQuaternion(chest.quaternion).add(arm.position);
  out.to.set(side*(MIDDLE.x-BIND_ARM_X),-UPPER_ARM,HINGE).multiply(arm.scale).applyQuaternion(arm.quaternion).add(arm.position);
  line.subVectors(out.to,out.from).normalize();out.swing.copy(chest.quaternion).multiply(swing);way.copy(DOWN).applyQuaternion(out.swing);
  out.swing.premultiply(lean.setFromUnitVectors(way,line));return out;
}

// How much of each point over the shoulder is arm, of all it has of trunk and arm (-1: not looked at).
function armShares({geometry,userData},uppers,trunk){
  const {position,skinIndex,skinWeight}=geometry.attributes,index=(userData.wholeBody??geometry.index).array,ids=new Map(),near=new Map(),same=new Int32Array(position.count).fill(-1),share=new Float32Array(position.count).fill(-1);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i);if(y<1.40||y>1.60||Math.abs(x)<.08)continue;
    const key=[x,y,position.getZ(i)].map(v=>Math.round(v*2e4)).join();same[i]=ids.get(key)??i;if(same[i]!==i)continue;ids.set(key,i);near.set(i,new Set());
    let arm=0,held=0;for(let k=0;k<4;k++){const id=skinIndex.array[i*4+k],w=skinWeight.array[i*4+k];if(uppers.has(id))arm+=w;else if(trunk.has(id))held+=w;}share[i]=arm?arm/(arm+held):0;
  }
  for(let t=0;t<index.length;t+=3)for(let k=0;k<3;k++){const a=same[index[t+k]],b=same[index[t+(k+1)%3]];if(a>=0&&b>=0&&a!==b){near.get(a).add(b);near.get(b).add(a);}}
  for(let round=0;round<EVEN;round++){const was=share.slice();for(const [i,others]of near){if(!others.size)continue;let sum=0;for(const j of others)sum+=was[j];share[i]+=evenShare(position.getX(i),position.getY(i))*(sum/others.size-was[i]);}}
  for(let i=0;i<position.count;i++)if(same[i]>=0)share[i]=share[same[i]];return share;
}
export function attachMiloShoulder(root){
  const {bodySkin:skin,arms,chest}=root.userData;if(!skin||root.userData.shoulders)return root.userData.shoulders??null;
  const {bones,boneInverses}=skin.skeleton,{position,armRegion,skinIndex,skinWeight}=skin.geometry.attributes,own=name=>bones.findIndex(b=>b.name===name),trunk=new Set(bones.flatMap((b,i)=>b.name==='Milo skin chest'||b.name.startsWith('Milo spine')?[i]:[]));
  const rigs=arms.map(rig=>{
    const name=`Milo skin ${rig.side<0?'L':'R'}_arm`,upper=own(name),make=(part,y)=>{
      const bone=new Bone();bone.name=name+part;rig.arm.parent.add(bone);boneInverses.push(new Matrix4().makeTranslation(-rig.side*MIDDLE.x,-y,-MIDDLE.z));return{bone,y,id:bones.push(bone)-1};};
    return{rig,upper,half:make('_shoulder',SHOULDER.y),girdle:make('_girdle',SHOULDER.y),steps:Array.from({length:STEPS+1},(_,k)=>({...make('_flesh'+k,k===STEPS?SHOULDER.y-UPPER_ARM:heightOf(k/STEPS)),share:k/STEPS})),line:shoulderLine({chest},rig),support:bones[own(name.replace('_arm','_elbow support'))]};
  });
  // what each point of the skin hangs on, for the clothes that lie on it: [girdle, half of the way, arm] of all it has of trunk and arm
  const shares=new Float32Array(position.count*3),evened=armShares(skin,new Set(rigs.map(r=>r.upper)),trunk),top=own('Milo spine 1.56');
  for(let i=0;i<position.count;i++){
    const rig=rigs[position.getX(i)<0?0:1],weights=new Map(),y=position.getY(i);
    for(let k=0;k<4;k++){const w=skinWeight.array[i*4+k];if(w)weights.set(skinIndex.array[i*4+k],(weights.get(skinIndex.array[i*4+k])??0)+w);}
    let arm=weights.get(rig.upper)??0;const lifted=girdleShare(position.getX(i),y);if(!arm&&!lifted)continue;weights.delete(rig.upper);
    const add=(id,w)=>{if(w>0)weights.set(id,(weights.get(id)??0)+w);};let held=0;for(const [id,w]of weights)if(trunk.has(id))held+=w;
    if(evened[i]>=0&&held+arm){const all=held+arm,rest=all*(1-evened[i]);if(held){for(const [id,w]of weights)if(trunk.has(id))weights.set(id,w*rest/held);}else add(top,rest);held=rest;arm=all-rest;}
    // (what is all arm, just below the armpit, has nothing of the trunk: it bent the arm where it has no joint)
    const own=arm&&smoothstep(armRegion.getX(i),.88,.96)*(1-smoothstep(y,1.310,1.350));if(own&&held){for(const [id,w]of weights)if(trunk.has(id))weights.set(id,w*(1-own));arm+=held*own;held*=1-own;}
    // Between trunk and arm the skin goes half of the way: laid straight from the one to the other it falls in. (Not in the armpit,
    // which is a hollow: filled like that it hangs down as a bag when the arm is up.)
    const both=held+arm,half=arm&&Math.max(smoothstep(y,1.43,1.49)*(1-Math.abs(2*arm/both-1)),2*arm>both?capShare(position.getX(i),y):0)*both;
    if(half>0){const less=Math.min(held,half/2);if(held)for(const [id,w]of weights)if(trunk.has(id))weights.set(id,w*(1-less/held));arm-=half-less;add(rig.half.id,half);}
    if(lifted){let moved=0;for(const [id,w]of weights)if(trunk.has(id)){weights.set(id,w*(1-lifted));moved+=w*lifted;}add(rig.girdle.id,moved);}
    if(arm>0){const along=turnShare(y)*STEPS,k=Math.min(STEPS-1,Math.floor(along));add(rig.steps[k].id,arm*(1-(along-k)));add(rig.steps[k+1].id,arm*(along-k));}
    {let all=0,limb=0;for(const [id,w]of weights){if(trunk.has(id)||id===rig.girdle.id||id===rig.half.id)all+=w;else if(rig.steps.some(s=>s.id===id))limb+=w;}all+=limb;if(all)shares.set([(weights.get(rig.girdle.id)??0)/all,(weights.get(rig.half.id)??0)/all,limb/all],i*3);}
    const sorted=[...weights].filter(([,w])=>w>1e-5).sort((a,b)=>b[1]-a[1]).slice(0,4),sum=sorted.reduce((s,p)=>s+p[1],0);
    for(let k=0;k<4;k++){skinIndex.array[i*4+k]=sorted[k]?.[0]??0;skinWeight.array[i*4+k]=(sorted[k]?.[1]??0)/sum;}
  }
  skinIndex.needsUpdate=skinWeight.needsUpdate=true;skin.skeleton.init();
  function pose(){
    for(const {rig,half,girdle,steps,line,support}of rigs){
      shoulderLine({chest},rig,line);
      for(const {bone,y,share}of steps){
        const angle=line.turn*share/2;bone.quaternion.copy(line.swing).multiply(turn.set(0,Math.sin(angle),0,Math.cos(angle)));
        bone.position.lerpVectors(line.from,line.to,(SHOULDER.y-y)/UPPER_ARM);bone.scale.copy(rig.arm.scale);bone.updateMatrixWorld(true);
      }
      // (the skin over the elbow lies half way between forearm and upper arm: between that and the arm as it lies, that is)
      if(support){support.quaternion.copy(rig.arm.quaternion).invert().multiply(steps[STEPS].bone.quaternion).slerp(rig.skinElbow?q.copy(rig.elbow.quaternion).multiply(rig.skinElbow.quaternion):rig.elbow.quaternion,.5);support.updateMatrixWorld(true);}
      // (the trunk's own skin beside the joint, and half of the way from there to the arm, in place as in direction)
      const {bone}=half;at.set(rig.side*MIDDLE.x,SHOULDER.y,MIDDLE.z).multiply(chest.scale).add(line.rise).applyQuaternion(chest.quaternion).add(chest.position);
      girdle.bone.position.copy(at);girdle.bone.quaternion.copy(chest.quaternion);girdle.bone.scale.copy(chest.scale);girdle.bone.updateMatrixWorld(true);
      q.copy(chest.quaternion).invert().multiply(line.swing);if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
      bone.quaternion.copy(chest.quaternion).multiply(turn.slerpQuaternions(still,q,.5));bone.position.lerpVectors(at,line.from,.5).addScaledVector(way.set(0,1,0).applyQuaternion(chest.quaternion),PLUMP*(1-AHEAD*line.ahead)*smoothstep(line.lift,12*RAD,90*RAD));bone.scale.copy(rig.arm.scale);bone.updateMatrixWorld(true);
    }
  }
  const plain=skin.updateMatrixWorld;skin.updateMatrixWorld=function(force){pose();plain.call(this,force);};
  return root.userData.shoulders={rigs,pose,shares};
}
