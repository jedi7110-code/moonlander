// The men with an arm raised higher than the shoulder, as their motions raise it, for raised.py:
// of each such moment the bones' matrices, how far each stored shape is taken, and the bare skin.
//   node studies/clothes/export-raised.mjs WORK/raised.json
import fs from 'node:fs';
import {Matrix4,Quaternion,Vector3} from 'three';
import {character,MILO_MOTIONS} from '../../tests/support/arm-motions.js';
import {wearClothes} from '../../tests/support/clothes.js';
import {pullOnBoots} from '../../tests/support/boots.js';
import {raisedArm} from '../../src/obs/milo-clothes.js';
import {animateMilo} from '../../src/obs/characters.js';

const MOMENTS=36; // for each arm
wearClothes();pullOnBoots();
const found=[],q=new Quaternion(),turn=new Quaternion(),way=new Vector3(),down=new Vector3(0,-1,0),one=new Vector3();
for(const [motion,play]of Object.entries(MILO_MOTIONS)){
  const root=character();
  const had=globalThis.document;
  try{for(const t of play(root,1/10)){
    root.updateMatrixWorld(true);const {chest,arms,bodySkin:skin,clothes:{tee}}=root.userData;
    for(const {arm,side}of arms){
      const {ahead,out,back}=raisedArm(chest,arm,side),up=ahead+out+back;if(up<.12)continue;
      q.copy(chest.quaternion).invert().multiply(arm.quaternion);way.copy(down).applyQuaternion(q);
      // direction and the turn about the arm's own length, his right arm seen in the mirror
      turn.setFromUnitVectors(down,way).invert().multiply(q);const roll=2*Math.atan2(turn.y,turn.w)*side;
      const key=[way.x*side,way.y,way.z,Math.sin(roll)*.5,Math.cos(roll)*.5];
      if(found.some(f=>f.side===side&&f.key.every((v,k)=>Math.abs(v-key[k])<.04)))continue;
      skin.skeleton.update();const bones=skin.skeleton.bones,m=skin.skeleton.boneMatrices,to=chest.matrixWorld.clone().invert();
      found.push({motion,t:+t.toFixed(2),side,up,ahead,out,back,key,roll,to:to.toArray(),world:skin.matrixWorld.toArray(),bind:skin.bindMatrix.toArray(),unbind:skin.bindMatrixInverse.toArray(),matrices:bones.map((_,i)=>Array.from(m.slice(i*16,i*16+16),v=>+v.toFixed(6))),
        share:tee.userData.share.map(({kind,side},i)=>({kind,side,by:tee.morphTargetInfluences[i]}))});
    }
  }}finally{if(had!==globalThis.document)globalThis.document=had;}
}
// those that differ most
const chosen=[];
for(const side of [-1,1]){
  const own=found.filter(f=>f.side===side),list=[own.reduce((a,b)=>a.up>b.up?a:b)],apart=(a,b)=>Math.hypot(...a.key.map((v,k)=>v-b.key[k]));
  while(list.length<Math.min(MOMENTS,own.length)){list.push(own.filter(f=>!list.includes(f)).reduce((best,f)=>Math.min(...list.map(g=>apart(f,g)))>Math.min(...list.map(g=>apart(best,g)))?f:best));}
  chosen.push(...list);
}
for(const f of chosen)console.log((f.side>0?'left ':'right'),f.motion.padEnd(28),String(f.t).padStart(5),'ahead',f.ahead.toFixed(2),'out',f.out.toFixed(2),'back',f.back.toFixed(2),'way',f.key.slice(0,3).map(v=>v.toFixed(2)).join(' '),'turned',(f.roll*180/Math.PI).toFixed(0));
// and the man standing, from where the arm is raised, with the place of every joint in the bind pose
const stood=character();animateMilo(stood,{moving:false,climbing:false,facing:1,time:0,dt:0});stood.updateMatrixWorld(true);
const {chest,bodySkin}=stood.userData,{skeleton,geometry}=bodySkin;skeleton.update();
const stand={to:chest.matrixWorld.clone().invert().toArray(),world:bodySkin.matrixWorld.toArray(),bind:bodySkin.bindMatrix.toArray(),unbind:bodySkin.bindMatrixInverse.toArray(),matrices:skeleton.bones.map((_,i)=>Array.from(skeleton.boneMatrices.slice(i*16,i*16+16),v=>+v.toFixed(6)))};
const places=skeleton.boneInverses.map(m=>new Vector3().setFromMatrixPosition(m.clone().invert()).applyMatrix4(bodySkin.bindMatrixInverse).toArray());
fs.writeFileSync(process.argv[2],JSON.stringify({stand,places,bones:skeleton.bones.map(b=>b.name),joints:[...geometry.attributes.skinIndex.array],weights:[...geometry.attributes.skinWeight.array].map(v=>+v.toFixed(4)),moments:chosen}));
console.log('moments',chosen.length,'of',found.length,'skin points',geometry.attributes.position.count);process.exit(0);
