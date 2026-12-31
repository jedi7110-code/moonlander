import test from 'node:test';
import assert from 'node:assert/strict';
import './support/droid.js';
import {Group,Vector3,Quaternion} from 'three';
import {createDroid,DROID_SPEC} from '../src/obs/droid-model.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import {sampleDroidServicePose} from '../src/obs/droid-service.js';
import {planDroidTurn,sampleDroidTurn} from '../src/obs/droid-turn.js';
import {Supplies} from '../src/obs/state.js';
import {PlantBed} from '../src/obs/plant-state.js';

// how far one foot stands in the other, seen from above (m): each a plate as droid-model.js builds it, .07 m high
const PLATE=[-.0735,.0735,-.105,.181],PLATE_AT=Array.from({length:13*21},(_,i)=>new Vector3(PLATE[0]+(PLATE[1]-PLATE[0])*(i%13)/12,0,PLATE[2]+(PLATE[3]-PLATE[2])*Math.floor(i/13)/20));
function feetOverlap(droid){
  const [a,b]=droid.legs.map(leg=>leg.foot);if(Math.abs(a.getWorldPosition(new Vector3()).y-b.getWorldPosition(new Vector3()).y)>.07)return 0;
  let worst=0;
  for(const [one,other]of [[a,b],[b,a]]){const into=other.matrixWorld.clone().invert().multiply(one.matrixWorld);for(const p of PLATE_AT){const q=p.clone().applyMatrix4(into);worst=Math.max(worst,Math.min(q.x-PLATE[0],PLATE[1]-q.x,q.z-PLATE[2],PLATE[3]-q.z));}}
  return worst;
}

test('pivot steps lift alternating feet while planted soles retain their world position and heading',()=>{
  const droid=createDroid({detail:'obs'}),navigation=new Group();navigation.add(droid.root);navigation.position.set(2,3,-1);
  try{
    for(const delta of [Math.PI/2,-Math.PI/2,Math.PI,-Math.PI,.18]){
      const turn=planDroidTurn(2.9,2.9+delta),previous=[null,null],lifted=[0,0];
      for(let frame=0;frame<=turn.steps*40;frame++){
        const age=turn.duration*frame/(turn.steps*40),pivot=sampleDroidTurn(turn,age);
        const pose=sampleDroidServicePose({turn,age,duration:turn.duration,rest:0});
        droid.update(age,'service',pose);navigation.rotation.y=pivot.yaw;navigation.updateMatrixWorld(true);
        let supports=0;
        for(const [i,leg]of droid.legs.entries()){
          const point=leg.foot.getWorldPosition(new Vector3()),rotation=leg.foot.getWorldQuaternion(new Quaternion());
          const grounded=Math.abs(point.y-3.099)<1e-7;
          if(grounded){
            supports++;
            if(previous[i]?.grounded){
              assert.ok(point.distanceTo(previous[i].point)<1e-7,'planted sole must not skate during body rotation');
              assert.ok(rotation.angleTo(previous[i].rotation)<1e-6,'planted sole must not spin with the body');
            }
          }else if(point.y>3.13)lifted[i]++;
          assert.ok(point.y>=3.099-1e-7,'foot must not penetrate the deck');
          for(const [part,length,next]of [[leg.upper,DROID_SPEC.upperLeg,leg.middle],[leg.middle,DROID_SPEC.middleLeg,leg.lower],[leg.lower,DROID_SPEC.lowerLeg,leg.foot]]){
            assert.ok(part.localToWorld(new Vector3(0,-length,0)).distanceTo(next.getWorldPosition(new Vector3()))<1e-6,'rigid leg links remain attached');
          }
          previous[i]={point,rotation,grounded};
        }
        assert.ok(supports>=1,'at least one foot supports the turning body');
      }
      assert.ok(lifted.every(n=>n>0),'both feet step rather than using a stationary pivot');
      const end=sampleDroidTurn(turn,turn.duration);
      assert.ok(Math.abs(end.yaw-turn.to)<1e-10);
      for(const [i,side]of [-1,1].entries()){
        assert.ok(new Vector3(...end.feet[i]).distanceTo(new Vector3(side*.137,.099,.045))<1e-9);
        assert.ok(Math.abs(end.footYaws[i])<1e-10);
      }
    }
  }finally{droid.dispose();}
});

test('the live routine carries walking footprints into a turn and finishes before the next walk',()=>{
  const care=new Supplies(),brain={plants:new PlantBed(),actStation:null};
  const routine=new DroidRoutine({care,brain,actor:{x:1040,climbing:false},cat:{mode:'sleep'}});
  assert.ok(routine.request('feed'));
  for(let i=0;i<1000&&routine.step.kind!=='turn';i++)routine.update(.01);
  assert.equal(routine.step.kind,'turn');
  const turn=routine.step.turn,entry=turn.entryWalk;
  assert.ok(entry,'arrival footprints must be captured');
  const walk=sampleDroidServicePose({walking:true,walkDistance:entry.distance,age:entry.age,duration:entry.age,rest:0});
  const start=sampleDroidServicePose(routine.pose);
  assert.ok(Math.abs(routine.position.yaw-turn.from)<1e-10);
  start.feet.forEach((point,i)=>assert.ok(new Vector3(...point).distanceTo(new Vector3(...walk.feet[i]))<1e-9,'no foot jump on arrival'));
  const before=routine.pose;routine.update(0);assert.deepEqual(routine.pose,before);
  let last=null;const placed=()=>{const pose=sampleDroidServicePose(routine.pose);return pose.feet.map(point=>new Vector3(...point).applyAxisAngle(new Vector3(0,1,0),routine.position.yaw).add(new Vector3(routine.position.x,0,routine.position.z)));};
  while(routine.step.kind==='turn'){
    last=placed();
    assert.ok(Math.abs(routine.position.yaw-sampleDroidTurn(turn,routine.age).yaw)<1e-10);
    routine.update(.01);
  }
  assert.equal(routine.step.kind,'walk');
  placed().forEach((point,i)=>assert.ok(point.distanceTo(last[i])<.012,'the next walk goes on from where its feet stand'));
});

test('on its way it steps out with one foot, comes round over it and walks on with the other: no stamping, no sliding, held up or not',()=>{
  // (studies/milo/turn-research.md; before, twelve little steps on the spot for a half turn)
  const droid=createDroid({detail:'obs'}),navigation=new Group();navigation.add(droid.root);
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  try{
    for(const delta of [Math.PI/2,-Math.PI/2,Math.PI,-2.3,.4])for(const wait of [0,.3,.6,2]){
      const routine=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null}}),to=Math.PI/2;
      routine.job='feed';routine.steps=[];routine.position={x:-6,y:0,z:1.48,floor:2,yaw:to-delta};routine.plan={...routine.position};
      routine.walk(-2,1.48,2,0);routine.add('release',1);
      assert.deepEqual(routine.steps.map(s=>s.kind),['turn','walk','release']);assert.equal(routine.steps[0].turn.steps,1,'one step, then it walks');
      let left=wait;routine.crewHasPassage=()=>routine.step?.kind==='walk'&&(left-=1/60)>0;
      const lead=delta>0?1:0,began=[null,null];let previous=null,half=null,time=0;
      while(routine.step&&routine.step.kind!=='release'&&time<4+wait){
        routine.update(1/60);time+=1/60;if(!routine.step||routine.step.kind==='release')break;
        const p=routine.pose;droid.update(time,'service',sampleDroidServicePose(p));navigation.position.set(p.x,p.y,p.z);navigation.rotation.y=p.yaw;navigation.updateMatrixWorld(true);
        const feet=droid.legs.map(leg=>{const way=new Vector3(0,0,1).applyQuaternion(leg.foot.getWorldQuaternion(new Quaternion()));return {at:leg.foot.getWorldPosition(new Vector3()),yaw:Math.atan2(way.x,way.z)};});
        if(Math.abs(wrap(p.yaw-(to-delta)))>Math.abs(delta)/2)half??=time;
        assert.ok(feetOverlap(droid)<.002,`${(delta*57.3).toFixed(0)} degrees, held up ${wait} s, at ${time.toFixed(2)} s: one foot stands ${(feetOverlap(droid)*1000).toFixed(0)} mm in the other`);
        feet.forEach((foot,i)=>{
          if(foot.at.y>.12)began[i]??=time;
          const was=previous?.[i],name=`${(delta*57.3).toFixed(0)} degrees, held up ${wait} s, foot ${i} at ${time.toFixed(2)} s`;
          assert.ok(foot.at.y>=.099-1e-7,`${name}: through the deck`);
          if(!was)return;
          assert.ok(foot.at.distanceTo(was.at)<.13,`${name}: it jumps ${(foot.at.distanceTo(was.at)*1000).toFixed(0)} mm`);
          if(foot.at.y<.0995&&was.at.y<.0995){assert.ok(foot.at.distanceTo(was.at)<1e-3||routine.age>3,`${name}: it slides`);assert.ok(Math.abs(wrap(foot.yaw-was.yaw))<.02,`${name}: it turns on the deck`);}
        });
        previous=feet;
      }
      assert.ok(began[lead]<half&&half<began[1-lead]+.35&&began[lead]+.25<began[1-lead],`the inside foot, the body, the other foot: ${began} and ${half}`);
      assert.ok(Math.abs(wrap(routine.position.yaw-to))<1e-6);
    }
  }finally{droid.dispose();}
});

test('round a corner on its way too, wherever its feet are as it gets there: they stay clear of each other, off the deck and on their legs',()=>{
  // (found in a review: a foot still in the air was set down across the other, 7 cm into it, at one turn in seven)
  const droid=createDroid({detail:'obs'}),navigation=new Group();navigation.add(droid.root);
  try{
    for(const corner of [45,75,90,-90,140,150,180,-180])for(const next of [.35,.6,1.5])for(let phase=0;phase<12;phase++){
      const routine=new DroidRoutine({care:new Supplies(),brain:{plants:new PlantBed(),actStation:null}}),first=1.2+phase*.07,way=Math.PI/2+corner*Math.PI/180;
      routine.job='feed';routine.steps=[];routine.position={x:-6,y:0,z:1.48,floor:2,yaw:Math.PI/2};routine.plan={...routine.position};
      routine.walk(-6+first,1.48,2,0);routine.walk(-6+first+Math.sin(way)*next,1.48+Math.cos(way)*next,2,0);routine.add('release',1);routine.crewHasPassage=()=>false;
      let previous=null;
      for(let time=0;time<9&&routine.step&&routine.step.kind!=='release';time+=1/60){
        routine.update(1/60);if(!routine.step||routine.step.kind==='release')break;
        // (the straight stretch before the corner is any walk)
        const p=routine.pose;if(routine.steps.length>3){previous=null;continue;}
        droid.update(time,'service',sampleDroidServicePose(p));navigation.position.set(p.x,p.y,p.z);navigation.rotation.y=p.yaw;navigation.updateMatrixWorld(true);
        const name=`${corner} degrees after ${first.toFixed(2)} m, then ${next} m, at ${time.toFixed(2)} s`,feet=droid.legs.map(leg=>leg.foot.getWorldPosition(new Vector3()));
        const depth=feetOverlap(droid);assert.ok(depth<.004,`${name}: one foot stands ${(depth*1000).toFixed(0)} mm in the other`);
        feet.forEach((at,i)=>{
          assert.ok(at.y>=.099-1e-7,`${name}: through the deck`);
          assert.ok(droid.legs[i].lower.localToWorld(new Vector3(0,-DROID_SPEC.lowerLeg,0)).distanceTo(at)<1e-6,`${name}: the foot has come off its leg`);
          if(previous)assert.ok(at.distanceTo(previous[i])<.15,`${name}: a foot jumps ${(at.distanceTo(previous[i])*1000).toFixed(0)} mm`);
        });
        previous=feet;
      }
    }
  }finally{droid.dispose();}
});
