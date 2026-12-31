import {Bone,BufferAttribute,Group,Matrix4,Quaternion,Vector3,Vector4,MathUtils} from 'three';
import {digitLabels} from './repair-hand-fit.js';
import {cloneMiloSkinGeometry} from './milo-elbow.js';
import {relaxMiloHand,layMiloHand} from './milo-hands.js';

// The joints of the hand one sees, where its knuckles really are. The finger controllers (characters.js) were made
// for an older, shorter hand: bent about those, the new fingers fold in the middle of a bone, and the hand had to be
// squeezed to two thirds of its breadth to fit them. What is held in the fingers is held with these instead.
// In the right hand's own frame, not scaled: x toward the thumb, -y along the fingers, z to the back of the hand.
export const HAND_JOINTS=Object.freeze({
  // from the little finger to the index, as rig.fingers of the right hand: knuckle, middle joint, end joint, tip
  fingers:[
    [[-.0400,-.0900,.0070],[-.0468,-.1275,.0000],[-.0503,-.1420,-.0070],[-.0530,-.1560,-.0110]],
    [[-.0230,-.0940,.0090],[-.0257,-.1400,.0090],[-.0279,-.1620,.0015],[-.0287,-.1830,-.0030]],
    [[-.0075,-.0955,.0085],[-.0053,-.1435,.0088],[-.0038,-.1690,.0045],[-.0040,-.1940,-.0003]],
    [[.0105,-.0940,.0070],[.0183,-.1405,-.0015],[.0228,-.1640,-.0085],[.0250,-.1870,-.0115]],
  ],
  // root of the thumb by the wrist, knuckle, end joint, tip
  thumb:[[.0180,-.0420,-.0100],[.0385,-.0800,-.0210],[.0465,-.1090,-.0300],[.0492,-.1340,-.0350]],
});
const WRIST={x:.207,y:.934},THUMB_NAIL=new Vector3(.78,.30,.55).normalize(),BACK=new Vector3(0,0,1);
const mirrored=([x,y,z],side)=>new Vector3(-side*x,y,z);
const chainOf=(k,side)=>(k<4?HAND_JOINTS.fingers[side<0?k:3-k]:HAND_JOINTS.thumb).map(p=>mirrored(p,side));

// Joints under the hand and their bones, to be appended to the skin's skeleton. rig.held: {fingers:[[knuckle,middle,end]×4],thumb:[root,knuckle,end]},
// in the order of rig.fingers.
export function attachHeldHand(rig){
  const {hand,side}=rig,bones=[],inverses=[],prefix=side<0?'L':'R',held={fingers:[],thumb:null};
  for(let k=0;k<5;k++){
    const line=chainOf(k,side),back=k<4?BACK:mirrored(THUMB_NAIL.toArray(),side),joints=[];let parent=hand,at=new Vector3();
    for(let j=0;j<3;j++){
      const joint=new Group(),bone=new Bone(),along=line[j+1].clone().sub(line[j]).normalize();
      joint.name=`${prefix} held ${k<4?'finger'+k:'thumb'} ${j}`;bone.name='Milo skin '+joint.name;
      joint.position.copy(line[j]).sub(at);at=line[j];parent.add(joint);joint.add(bone);parent=joint;
      // bending closes the hand, spreading goes toward the thumb
      joint.userData.bend=along.clone().cross(back).negate().normalize();joint.userData.spread=back.clone().multiplyScalar(-side);joint.userData.along=along;
      joints.push(joint);bones.push(bone);
      inverses.push(new Matrix4().makeTranslation(-(side*WRIST.x+line[j].x),-(WRIST.y+line[j].y),-line[j].z));
    }
    if(k<4)held.fingers.push(joints);else held.thumb=joints;
  }
  rig.held=held;poseHeldHand(rig,RESTING_HAND);return{bones,inverses};
}

// A pose: {fingers:[[knuckle,spread,middle,end]… from the little finger to the index],thumb:[[bend,spread,roll],[bend],[bend]]}
export function mixHand(a,b,t){
  const mix=(p,q)=>p.map((n,i)=>MathUtils.lerp(n,q[i]??0,t));
  return{fingers:a.fingers.map((f,i)=>mix(f,b.fingers[i])),thumb:a.thumb.map((f,i)=>mix(f,b.thumb[i]))};
}
// The hand of a man standing about: nothing in it is straight. The index finger is bent least and each one after it
// more, the little finger most; the thumb hangs before the palm. (After a sample the user chose, 2026-12-27.)
export const RESTING_HAND=Object.freeze({fingers:[[.56,-.04,.80,.38],[.46,-.02,.70,.32],[.36,0,.56,.25],[.24,.02,.42,.18]],thumb:[[.10,.10,.10],[.16],[.24]]});
// The hand of a man who sits with it on his thigh: laid along the cloth, a little open, every finger's end resting on it.
// Worked out against the trousers by studies/lap-hands-fit.mjs, with the lie of the palm that goes with it (THIGH_HAND, seated-pose.js).
export const LAP_HAND=Object.freeze({fingers:[[-.04,-.05,.08,.08],[-.10,-.02,.08,.06],[-.08,0,.08,.10],[.10,.01,.08,.10]],thumb:[[.08,0,0],[.04],[.08]]});
// The same hand as eight thick lines (from, to; the thickness in the fourth number), right hand, in its own frame: what shades the
// cloth under it (hand-shade.js). Filled in once the hand has been laid.
export const LAP_LINES=Array.from({length:16},()=>new Vector4(0,9,0,.01));
// (to the pad of the finger, not to the end of its nail: the line is as thick as the finger there too)
const padOf=k=>chainOf(k,-1)[3].sub(chainOf(k,-1)[2]).multiplyScalar(k===4?.85:.55);
function drawLapLines({hand,held}){
  const at=joint=>hand.worldToLocal(joint.getWorldPosition(new Vector3())),lines=held.fingers.flatMap((joints,k)=>{const tip=padOf(k);return[[at(joints[0]),hand.worldToLocal(joints[2].localToWorld(tip)),.0085]];});
  const end=padOf(4),[root,knuckle,last]=held.thumb;
  lines.push([at(root),at(knuckle),.014],[at(knuckle),hand.worldToLocal(last.localToWorld(end)),.010],[new Vector3(-.022,-.030,-.006),at(held.fingers[0][0]),.017],[new Vector3(.010,-.030,-.008),at(held.fingers[2][0]),.018]);
  lines.forEach(([a,b,r],i)=>{LAP_LINES[i*2].set(a.x,a.y,a.z,r);LAP_LINES[i*2+1].set(b.x,b.y,b.z,r);});
}
const turn=new Quaternion();
function setJoint(joint,bend,spread=0,roll=0){
  const {bend:X,spread:Z,along:Y}=joint.userData;
  joint.quaternion.setFromAxisAngle(Z,spread).multiply(turn.setFromAxisAngle(X,bend)).multiply(turn.setFromAxisAngle(Y,roll));
}
export function poseHeldHand(rig,{fingers,thumb}){
  rig.held.fingers.forEach((joints,k)=>{
    const [knuckle,spread,middle,end]=fingers[rig.side<0?k:3-k];
    setJoint(joints[0],knuckle,spread);setJoint(joints[1],middle);setJoint(joints[2],end);
  });
  rig.held.thumb.forEach((joint,j)=>setJoint(joint,...thumb[j].map((n,i)=>i===2?-rig.side*n:n)));
}

// The same skin, hung on those joints: no point of it is moved, so at rest it is the hand he always has.
export function createHeldHandGeometry(skin,side=0){
  const geometry=cloneMiloSkinGeometry(skin),{position,armRegion,skinIndex,skinWeight}=geometry.attributes,smooth=MathUtils.smoothstep;
  const names=skin.skeleton.bones.map(b=>b.name),p=new Vector3();
  for(const hand of side?[side]:[-1,1]){
    const prefix=hand<0?'L':'R',{labels,groups,neighbors}=digitLabels(geometry,hand),lines=Array.from({length:5},(_,k)=>chainOf(k,hand));
    // Points that lie on one another (seams of the texture) move as one.
    const nodes=groups.map(ids=>({ids,p:new Vector3().fromBufferAttribute(position,ids[0]).sub(new Vector3(hand*WRIST.x,WRIST.y,0)),label:labels.get(ids[0]),near:new Set()}));
    const nodeOf=new Map();nodes.forEach((n,i)=>n.ids.forEach(id=>nodeOf.set(id,i)));
    nodes.forEach((n,i)=>{for(const id of n.ids)for(const m of neighbors.get(id)){const o=nodeOf.get(m);if(o!==undefined&&o!==i)n.near.add(o);}});
    // How far a point has passed a joint, along the bone after it.
    const past=(line,j,at,room)=>{const way=line[j+1].clone().sub(line[j]).normalize();if(j){way.add(line[j].clone().sub(line[j-1]).normalize()).normalize();}return smooth(p.copy(at).sub(line[j]).dot(way),-room,room);};
    for(const n of nodes){
      const w=n.w=new Float32Array(16),label=n.label,y=n.p.y;                       // the hand, then five times three bones
      if(label===4){
        const line=lines[4],a=past(line,0,n.p,.016),b=past(line,1,n.p,.009),c=past(line,2,n.p,.006);
        // The ball of the thumb goes with it, less and less toward the middle of the palm.
        const span=line[1].clone().sub(line[0]),t=MathUtils.clamp(p.copy(n.p).sub(line[0]).dot(span)/span.lengthSq(),0,1);
        const own=Math.max(b,a*(1-smooth(p.copy(n.p).sub(line[0]).addScaledVector(span,-t).length(),.014,.034)));
        w[0]=1-own;w[13]=own*(1-b);w[14]=own*b*(1-c);w[15]=own*b*c;continue;
      }
      // Between the knuckles and the webs the skin belongs to two neighbouring fingers.
      const share=new Float32Array(4);
      if(y<-.121)share[label]=1;else{
        const xs=lines.slice(0,4).map(l=>MathUtils.lerp(l[0].x,l[1].x,MathUtils.clamp((y-l[0].y)/(l[1].y-l[0].y),0,1)));
        let sum=0;for(let k=0;k<4;k++)sum+=share[k]=Math.exp(-(((n.p.x-xs[k])/.0085)**2));
        const sure=smooth(-y,.108,.121);for(let k=0;k<4;k++)share[k]=MathUtils.lerp(sum>1e-9?share[k]/sum:+(k===label),+(k===label),sure);
      }
      for(let k=0;k<4;k++){
        const line=lines[k],a=past(line,0,n.p,.013),b=past(line,1,n.p,.0055),c=past(line,2,n.p,.0045);
        w[0]+=share[k]*(1-a);w[1+k*3]=share[k]*a*(1-b);w[2+k*3]=share[k]*a*b*(1-c);w[3+k*3]=share[k]*a*b*c;
      }
    }
    // Even out what is left of the borders, in the palm only.
    const soft=nodes.map((n,i)=>i).filter(i=>nodes[i].p.y>-.119&&nodes[i].p.y<-.012&&!(nodes[i].label===4&&nodes[i].p.y<-.088));
    for(let round=0;round<8;round++){
      const next=soft.map(i=>{const n=nodes[i],w=n.w.map(v=>v*.5),s=.5/Math.max(1,n.near.size);for(const o of n.near)for(let k=0;k<16;k++)w[k]+=nodes[o].w[k]*s;if(!n.near.size)w.set(n.w);return w;});
      soft.forEach((i,k)=>nodes[i].w=next[k]);
    }
    const bones=['hand',...[0,1,2,3,'thumb'].flatMap(k=>[0,1,2].map(j=>`held ${typeof k==='number'?'finger'+k:k} ${j}`))].map((name,i)=>names.indexOf(i?`Milo skin ${prefix} ${name}`:`Milo skin ${prefix}_hand`));
    for(const n of nodes){
      // Toward the wrist the skin keeps the weights it had: round its joint (WRIST_DROP, milo-forearm.js) it folds as ever.
      const own=1-smooth(n.p.y,-.050,-.032);if(own<=0)continue;
      for(const id of n.ids){
        const all=new Map(),add=(bone,w)=>w>1e-4&&all.set(bone,(all.get(bone)??0)+w);
        for(let k=0;k<4;k++)add(skinIndex.array[id*4+k],skinWeight.array[id*4+k]*(1-own));
        n.w.forEach((w,k)=>add(bones[k],w*own));
        const top=[...all].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((s,t)=>s+t[1],0);
        for(let k=0;k<4;k++){skinIndex.array[id*4+k]=top[k]?.[0]??0;skinWeight.array[id*4+k]=(top[k]?.[1]??0)/sum;}
      }
    }
  }
  return geometry;
}

// The resting hand for the skin on its usual joints (milo-hands.js): what is missing from it when those hang relaxed is
// kept as a shape for each hand and added while they do. As soon as an action bends the old joints its own way the
// shape goes, within the first few degrees. The hand on the thigh is kept the same way, for when they lie as layMiloHand has them.
const STILL=.02,GONE=.13,shapes=new Map(); // (one set for each body: Milo's and Curtis')
const oldJoints=({fingers,thumb})=>[...fingers.flatMap(finger=>[finger,...finger.userData.links]),thumb,thumb.userData.ip];
function restingShapes(root){
  const skin=root.userData.bodySkin,{arms}=root.userData,held=createHeldHandGeometry(skin),was=skin.geometry,now=held.attributes,old=was.attributes,count=old.position.count;
  const place=new Vector3(),normal=new Vector3(),out=[],kept=arms.map(rig=>oldJoints(rig).map(j=>j.quaternion.clone()));
  for(const [lay,hand]of [[relaxMiloHand,RESTING_HAND],[layMiloHand,LAP_HAND]]){
    for(const rig of arms){lay(rig);poseHeldHand(rig,hand);}
    root.updateMatrixWorld(true);skin.skeleton.update();if(hand===LAP_HAND)drawLapLines(arms.find(rig=>rig.side<0));
    const bones=skin.skeleton.bones.map((bone,i)=>new Matrix4().multiplyMatrices(bone.matrixWorld,skin.skeleton.boneInverses[i]).elements),blend=(index,weight,i,m)=>{
      const e=m.elements.fill(0);for(let k=0;k<4;k++){const w=weight.array[i*4+k],b=bones[index.array[i*4+k]];if(w)for(let n=0;n<16;n++)e[n]+=w*b[n];}return m;};
    const from=new Matrix4(),to=new Matrix4();
    for(const {side}of arms){
      const position=new Float32Array(count*3),normals=new Float32Array(count*3);
      for(let i=0;i<count;i++){
        if(old.armRegion.getX(i)<.95||old.position.getX(i)*side<0||old.position.getY(i)>WRIST.y-.008)continue;
        blend(old.skinIndex,old.skinWeight,i,from).invert();from.multiply(blend(now.skinIndex,now.skinWeight,i,to));
        place.fromBufferAttribute(old.position,i).applyMatrix4(from);normal.fromBufferAttribute(old.normal,i).transformDirection(from);
        for(let k=0;k<3;k++){position[i*3+k]=place.getComponent(k)-old.position.array[i*3+k];normals[i*3+k]=normal.getComponent(k)-old.normal.array[i*3+k];}
      }
      out.push({position:new BufferAttribute(position,3),normal:new BufferAttribute(normals,3)});
    }
  }
  arms.forEach((rig,i)=>{oldJoints(rig).forEach((j,k)=>j.quaternion.copy(kept[i][k]));poseHeldHand(rig,RESTING_HAND);});held.dispose();
  return out;
}
export function attachRestingHands(root){
  const skin=root.userData.bodySkin;if(!skin)return;
  const {arms}=root.userData,key=skin.geometry.attributes.position.array.reduce((sum,n)=>sum+n,0);let made=shapes.get(key);if(!made)shapes.set(key,made=restingShapes(root));
  skin.geometry.morphAttributes={position:made.map(s=>s.position),normal:made.map(s=>s.normal)};skin.geometry.morphTargetsRelative=true;skin.updateMorphTargets();
  const laid=lay=>arms.map(rig=>{const kept=oldJoints(rig).map(j=>j.quaternion.clone());lay(rig);const all=oldJoints(rig).map((j,k)=>{const q=j.quaternion.clone();j.quaternion.copy(kept[k]);return q;});return all;});
  const ways=[laid(relaxMiloHand),laid(layMiloHand)]; // (the shapes: at rest, right and left; on the thighs, right and left)
  const before=root.userData.updateWristTwists;
  root.userData.updateWristTwists=()=>{
    before?.();
    arms.forEach((rig,i)=>{
      const held=root.userData.heldHands;                      // (a hand already hung on the joints above has the bend in them)
      ways.forEach((way,n)=>{
        let off=0;oldJoints(rig).forEach((j,k)=>off=Math.max(off,j.quaternion.angleTo(way[i][k])));
        skin.morphTargetInfluences[n*arms.length+i]=held!==undefined&&(held===0||held===rig.side)?0:1-MathUtils.smoothstep(off,STILL,GONE);
      });
    });
  };
}
