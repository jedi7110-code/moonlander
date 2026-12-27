import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {MILO_MOTIONS,character} from './support/arm-motions.js';
import {animateMilo} from '../src/obs/characters.js';
import {applyBedTransferPose} from '../src/obs/bed-pose.js';
import {ElbowSteady} from '../src/obs/arm-steady.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {swivelArm} from '../src/obs/arm-limits.js';

const dt=1/60,stand={moving:false,climbing:false,facing:1};
const points=root=>{
  root.updateMatrixWorld(true);const back=root.userData.body.matrixWorld.clone().invert();
  return root.userData.arms.map(({elbow,hand})=>[elbow,hand].map(o=>new Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(back)));
};
// how far a point strays within a frame from the way it was going (mm)
const strays=(a,b,c)=>c.clone().sub(b).sub(b.clone().sub(a)).length()*1000;

test('an elbow that jumps while the hand stays is led over, and ends where it belongs',()=>{
  const root=character(),steady=new ElbowSteady(root),rig=root.userData.arms[0],seen=[];
  let hand=null;
  for(let k=0;k<120;k++){
    animateMilo(root,{...stand,time:1,dt});rig.elbow.rotation.x=-1.2;
    if(k>=20)swivelArm(rig,.35);
    const raw=points(root)[0];steady.apply(dt);const [elbow,wrist]=points(root)[0];
    assert.ok(wrist.distanceTo(raw[1])<1e-6,'the hand is left alone');
    hand??=wrist;seen.push({elbow,raw:raw[0]});
  }
  const jump=seen[20].raw.distanceTo(seen[19].raw)*1000;assert.ok(jump>20,`a jump of ${jump.toFixed()} mm`);
  for(let k=2;k<120;k++)assert.ok(strays(seen[k-2].elbow,seen[k-1].elbow,seen[k].elbow)<6,`frame ${k}`);
  assert.ok(seen[119].elbow.distanceTo(seen[119].raw)<1e-4);
});

// (the blow with the extinguisher and the rungs of the ladder are quick on purpose)
const quick=/ladder|climb|extinguisher|pickup/i;
for(const part of [0,1,2,3])test(`no elbow jumps on its own in any of Milo's motions (${part+1} of 4)`,()=>{
  const names=Object.keys(MILO_MOTIONS).filter(name=>!quick.test(name)).filter((_,i)=>i%4===part);assert.ok(names.length);
  for(const name of names){
    const root=character(),steady=new ElbowSteady(root),last=[];
    for(const t of MILO_MOTIONS[name](root,dt)){
      steady.apply(dt);last.push(points(root));if(last.length>3)last.shift();if(last.length<3)continue;
      last[2].forEach((_,i)=>{
        const of=k=>strays(last[0][i][k],last[1][i][k],last[2][i][k]);
        assert.ok(of(0)-of(1)<10,`${name}, arm ${i}, ${t.toFixed(2)} s: elbow ${of(0).toFixed(1)} mm, hand ${of(1).toFixed(1)} mm`);
      });
    }
  }
});

test('beside his bunk his arms hang as they do anywhere else',()=>{
  const a=character(),b=character();
  animateMilo(a,{...stand,time:0,dt:0});
  const joints=root=>root.userData.arms.flatMap(({arm,elbow})=>[arm.rotation.x,arm.rotation.z,elbow.rotation.x]);
  const idle=joints(a);
  applyBedTransferPose(b,{seat:0,recline:0,turn:0,depth:0,phase:'approaching',approach:0,entry:0},{top:.5,walkDepth:0,standingDepth:0,seatDepth:0});
  joints(b).forEach((v,i)=>assert.ok(Math.abs(v-idle[i])<.03,`joint ${i}: ${v} for ${idle[i]}`));
});

test('drawn twice at the same moment, a pose being led over is the same',()=>{
  const root=character(),blend=new MiloPoseBlend(root);
  const pose=(bent,step)=>{animateMilo(root,{...stand,time:1,dt:0});if(bent)root.userData.arms[0].arm.rotation.x-=1;blend.apply(step);return points(root)[0][1];};
  for(let k=0;k<5;k++)pose(false,dt);
  pose(true,dt);const shown=pose(true,dt),again=pose(true,0),on=pose(true,dt);
  assert.ok(again.distanceTo(shown)<1e-4,`${again.distanceTo(shown)}`);assert.ok(on.distanceTo(shown)>1e-3);
});

test('the skin of the forearm turns with the hand little by little, not in one step',()=>{
  const root=character(),skin=root.userData.bodySkin,g=skin.geometry.attributes,names=skin.skeleton.bones.map(b=>b.name);
  // the share of the hand's turn each of these bones takes
  const share={fore1:.25,fore2:.5,wrist1:.78,wrist2:.93,hand:1},bands=new Map();
  for(let i=0;i<g.position.count;i++){
    const y=g.position.getY(i);if(g.armRegion.getX(i)<.95||y<.94||y>1.15)continue;
    let turn=0;for(let k=0;k<4;k++)turn+=g.skinWeight.array[i*4+k]*(share[names[g.skinIndex.array[i*4+k]].match(/[LR]_(.*)/)?.[1]]??0);
    const band=Math.floor(y*100);(bands.get(band)??bands.set(band,[]).get(band)).push(turn);
  }
  const mean=[...bands].sort((a,b)=>b[0]-a[0]).map(([,v])=>v.reduce((a,b)=>a+b)/v.length);
  assert.ok(mean[0]<.01&&mean.at(-1)>.85);
  for(let i=1;i<mean.length;i++)assert.ok(mean[i]-mean[i-1]<.12,`a step at ${i} cm: ${mean.map(v=>v.toFixed(2))}`);
});
