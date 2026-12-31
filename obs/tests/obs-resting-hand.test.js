import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {HAND_JOINTS,RESTING_HAND} from '../src/obs/held-hand.js';
import {SmokingVisit} from '../src/obs/smoking-visit.js';
import {getStation} from '../src/obs/layout.js';
import {parseClothes} from '../src/obs/milo-clothes.js';

const body=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody(`data:application/json;base64,${body.toString('base64')}`);
const model=()=>{const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));root.position.x=(getStation('smoking').x-700)*.022;return root;};
const stand=(root,over={})=>animateMilo(root,{moving:false,climbing:false,facing:1,action:null,time:1,dt:0,...over});
// The skin round the fingertips of one hand, in that hand's frame: how far each has come round to the palm.
const {position:at0,armRegion}=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})).userData.bodySkin.geometry.attributes;
const ends=[-1,1].map(side=>HAND_JOINTS.fingers.map(line=>{
  const tip=new Vector3(-side*line[3][0]+side*.207,line[3][1]+.934,line[3][2]),p=new Vector3(),near=[];
  for(let i=0;i<at0.count;i++)if(armRegion.getX(i)>.95&&p.fromBufferAttribute(at0,i).distanceTo(tip)<.012)near.push(i);
  assert.ok(near.length>5);return near;
}));
function tips(root,hand){
  root.updateMatrixWorld(true);const skin=root.userData.bodySkin,rig=root.userData.arms[hand];skin.skeleton.update();
  return ends[hand].map(ids=>{const c=new Vector3();for(const i of ids)c.add(rig.hand.worldToLocal(skin.localToWorld(skin.getVertexPosition(i,new Vector3()))));return c.divideScalar(ids.length);});
}

test('hanging, every finger is bent, each more than the one before it and the little finger most',()=>{
  const total=RESTING_HAND.fingers.map(([knuckle,,middle,end])=>knuckle+middle+end);
  for(let k=1;k<4;k++)assert.ok(total[k-1]>total[k]+.15,'from the index to the little finger');
  assert.ok(total[3]>.7&&total[0]<2.2);
  const root=model();
  for(const state of [{},{moving:true,time:.4}])for(const hand of [0,1]){
    stand(root,state);
    tips(root,hand).forEach((p,k)=>{
      const [knuckle,,,tip]=HAND_JOINTS.fingers[k],straight=Math.hypot(tip[1]-knuckle[1],tip[2]-knuckle[2]),angle=Math.atan2(knuckle[2]-p.z,knuckle[1]-p.y);
      assert.ok(Math.hypot(p.y-knuckle[1],p.z-knuckle[2])<straight*.99,'a bent finger reaches less far');
      assert.ok(angle>.35,`finger ${k} hangs straight (${angle})`);
    });
  }
});

test('an action that bends the fingers its own way gets the hand it was made for',()=>{
  const root=model(),{bodySkin:skin,arms}=root.userData;stand(root);assert.deepEqual(skin.morphTargetInfluences.slice(0,2),[1,1]);
  arms[0].fingers[0].rotation.x+=.3;root.userData.updateWristTwists();assert.deepEqual(skin.morphTargetInfluences.slice(0,2),[0,1]);
});

test('the fingers do not jump where a hand changes over to what it holds',()=>{
  const root=model(),visit=new SmokingVisit();visit.startYaw=-Math.PI/2;visit.update(5.8);
  stand(root);const before=[0,1].map(h=>tips(root,h));
  animateMilo(root,{moving:false,climbing:false,facing:-1,action:'smoking',time:1,dt:0,smokingVisit:visit});
  [0,1].forEach(h=>tips(root,h).forEach((p,k)=>assert.ok(p.distanceTo(before[h][k])<.0015,`hand ${h} finger ${k}: ${p.distanceTo(before[h][k])}`)));
  stand(root);[0,1].forEach(h=>tips(root,h).forEach((p,k)=>assert.ok(p.distanceTo(before[h][k])<1e-6)));
});

test('the back of the shirt goes in to the small of the back and stands little over the belt',async()=>{
  const file=await readFile(new URL('../public/assets/obs/milo/clothes.bin',import.meta.url)),{tee}=parseClothes(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
  const {position,region}=tee.geometry.attributes,back=y=>{let far=0;for(let i=0;i<position.count;i++)if(region.getX(i)<.1&&Math.abs(position.getY(i)-y)<.01)far=Math.max(far,-position.getZ(i));return far;};
  const blades=back(1.40);
  assert.ok(blades>.17,'full over the shoulder blades');
  assert.ok(blades-back(1.18)>.028,'taken in at the waist');
  assert.ok(back(1.11)<.150,'no shelf above the belt');
  for(let y=1.38;y>1.12;y-=.02)assert.ok(back(y)<=back(y+.02)+.002,`it bulges at ${y.toFixed(2)}`);
});
