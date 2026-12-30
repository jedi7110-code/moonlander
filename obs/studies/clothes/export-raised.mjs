// The men with an arm raised higher than the shoulder, as their motions raise it, for raised.py:
// of each such moment the bones' matrices, how far each stored shape is taken, and the bare skin.
//   node studies/clothes/export-raised.mjs WORK/raised.json
//   node studies/clothes/export-raised.mjs --watch WORK/watch.json
// The second writes many more moments, and of each the skin of the raised arm that is drawn then, where it lies and which
// way it faces: raised.py keeps the sleeve outside that skin. It leaves raised.json alone, whose moments the draped cloth
// of drape_raised.py is numbered by.
// Both say by which rule the sleeve's bones were posed (`sleeves`, see SLEEVES in milo-clothes.js): raised.py will not take
// watch.json of an older rule, and of an older raised.json it leaves out the moments that the rule has changed.
import fs from 'node:fs';
import {Matrix4,Quaternion,Vector3} from 'three';
import {character,MILO_MOTIONS} from '../../tests/support/arm-motions.js';
import {wearClothes} from '../../tests/support/clothes.js';
import {pullOnBoots} from '../../tests/support/boots.js';
import {raisedArm,SLEEVES} from '../../src/obs/milo-clothes.js';
import {animateMilo} from '../../src/obs/characters.js';
import {posedPoints} from '../../tests/support/clothes.js';

const MOMENTS=36; // for each arm
const WATCH=process.argv[2]==='--watch'?process.argv[3]:null,LEAST=WATCH?.28:.12,APART=WATCH?.02:.04; // (from .28 on the arm is drawn inside its sleeve: openSleeves)
wearClothes();pullOnBoots();
const found=[],q=new Quaternion(),turn=new Quaternion(),way=new Vector3(),down=new Vector3(0,-1,0),one=new Vector3();
// The skin of the raised arm that is drawn at this moment (openSleeves), in the frame of his chest: where and facing which way.
function shown(skin,side,to){
  const {armRegion,position}=skin.geometry.attributes,whole=skin.userData.wholeBody.array,at=posedPoints(skin),face=at.map(()=>new Vector3()),a=new Vector3(),b=new Vector3();
  for(let i=0;i<whole.length;i+=3){a.subVectors(at[whole[i+1]],at[whole[i]]).cross(b.subVectors(at[whole[i+2]],at[whole[i]]));for(let k=0;k<3;k++)face[whole[i+k]].add(a);}
  const drawn=[...new Set(skin.geometry.index.array)].filter(i=>armRegion.getX(i)>.3&&position.getY(i)>1.27&&position.getX(i)*side>0).sort((x,y)=>x-y),turn=new Quaternion().setFromRotationMatrix(to),round=v=>v.toArray().map(x=>+x.toFixed(5));
  return {drawn,at:drawn.flatMap(i=>round(at[i].applyMatrix4(to))),facing:drawn.flatMap(i=>round(face[i].normalize().applyQuaternion(turn)))};
}
for(const [motion,play]of Object.entries(MILO_MOTIONS)){
  const root=character();
  const had=globalThis.document;
  try{for(const t of play(root,1/10)){
    root.updateMatrixWorld(true);const {chest,arms,bodySkin:skin,clothes:{tee}}=root.userData;
    for(const {arm,side}of arms){
      const {ahead,out,back,low,lowOut}=raisedArm(chest,arm,side),up=ahead+out+back;if(up<LEAST)continue;
      q.copy(chest.quaternion).invert().multiply(arm.quaternion);way.copy(down).applyQuaternion(q);
      // direction and the turn about the arm's own length, his right arm seen in the mirror
      turn.setFromUnitVectors(down,way).invert().multiply(q);const roll=2*Math.atan2(turn.y,turn.w)*side;
      const key=[way.x*side,way.y,way.z,Math.sin(roll)*.5,Math.cos(roll)*.5];
      if(found.some(f=>f.side===side&&f.key.every((v,k)=>Math.abs(v-key[k])<APART)))continue;
      skin.skeleton.update();const bones=skin.skeleton.bones,m=skin.skeleton.boneMatrices,to=chest.matrixWorld.clone().invert();
      found.push({motion,t:+t.toFixed(2),side,up,ahead,out,back,low,lowOut,key,roll,to:to.toArray(),world:skin.matrixWorld.toArray(),bind:skin.bindMatrix.toArray(),unbind:skin.bindMatrixInverse.toArray(),matrices:bones.map((_,i)=>Array.from(m.slice(i*16,i*16+16),v=>+v.toFixed(6))),
        share:tee.userData.share.map(({kind,side},i)=>({kind,side,by:tee.morphTargetInfluences[i]}))});
      if(WATCH)Object.assign(found.at(-1),shown(skin,side,to));
    }
  }}finally{if(had!==globalThis.document)globalThis.document=had;}
}
if(WATCH){
  fs.writeFileSync(WATCH,JSON.stringify({sleeves:SLEEVES,bones:character().userData.bodySkin.skeleton.bones.map(b=>b.name),moments:found}));
  console.log('watched',found.length,'moments, of the skin that is drawn',Math.min(...found.map(f=>f.drawn.length)),'to',Math.max(...found.map(f=>f.drawn.length)),'points');process.exit(0);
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
fs.writeFileSync(process.argv[2],JSON.stringify({sleeves:SLEEVES,stand,places,bones:skeleton.bones.map(b=>b.name),joints:[...geometry.attributes.skinIndex.array],weights:[...geometry.attributes.skinWeight.array].map(v=>+v.toFixed(4)),moments:chosen}));
console.log('moments',chosen.length,'of',found.length,'skin points',geometry.attributes.position.count);process.exit(0);
