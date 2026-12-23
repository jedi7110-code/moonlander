import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshStandardMaterial,Vector3} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {mouthPosition,diningPhase,cupGripPose,createDiningProps,DINING_APPROACH} from '../src/obs/dining.js';
import {MEAL_CONTACTS,MEAL_HAND_CONTACTS} from '../src/obs/meal-pose.js';
import {Group} from 'three';

const character=()=>createMilo(new Proxy({},{get:()=>new MeshStandardMaterial()}));
const pose=(root,action,time,duration=action==='galley'?6:5,extra={})=>{
  animateMilo(root,{action,moving:false,climbing:false,facing:1,time:19,actionTime:time,actionDuration:duration,...extra});root.updateMatrixWorld(true);
};
const point=(prop,xyz)=>prop.localToWorld(new Vector3(...xyz));
const cupGrip=(time,duration)=>cupGripPose(diningPhase(time,duration).progress).position.toArray();
const handAt=(root,index,prop,grip)=>{
  const wrist=root.userData.arms[index].hand.getWorldPosition(new Vector3());
  assert.ok(wrist.distanceTo(point(prop,grip))<1e-8,`wrist misses the ${prop.name} grip by ${wrist.distanceTo(point(prop,grip))} at ${root.userData.auditTime}`);
};
const mealHandAt=(root,index,prop)=>{
  const hand=root.userData.arms[index].hand;
  assert.ok(hand.localToWorld(MEAL_HAND_CONTACTS[index].clone()).distanceTo(prop.localToWorld(MEAL_CONTACTS[index].clone()))<1e-7,`hand misses the ${prop.name} contact`);
};

test('dishes stay on the worktop until grasped, return to the same spot, and remain reachable',()=>{
  const material=new MeshStandardMaterial(),parent=new Group(),docks=createDiningProps(parent,new Proxy({},{get:()=>material}));
  docks.mug.position.set(-.17,1.134,.16);docks.mug.rotation.y=Math.PI;
  docks.bowl.position.set(.095,1.077,.10);docks.bowl.rotation.y=Math.PI;
  docks.spoon.position.set(-.17,1.039,.10);
  for(const action of ['galley','hydro']){
    const root=character();root.rotation.y=Math.PI;
    for(let frame=0;frame<=600;frame++){
      const time=frame/60,phase=diningPhase(time,10);root.position.z=.78-DINING_APPROACH*phase.approach;
      pose(root,action,time,10,{diningDocks:docks});root.userData.auditTime=time;
      for(const name of action==='galley'?['bowl','spoon']:['mug']){
        const prop=root.userData.dining[name];
        if(phase.hold===0)assert.ok(prop.getWorldPosition(new Vector3()).distanceTo(docks[name].getWorldPosition(new Vector3()))<1e-8);
      }
      if(phase.reach===1){
        if(action==='galley'){mealHandAt(root,0,root.userData.dining.bowl);mealHandAt(root,1,root.userData.dining.spoon);}
        else handAt(root,1,root.userData.dining.mug,cupGrip(time,10));
      }
    }
  }
});

test('food uses a bowl and spoon, water uses a hollow cup',()=>{
  const root=character(),{dining}=root.userData;
  pose(root,'galley',1.5);assert.equal(dining.bowl.visible,true);assert.equal(dining.spoon.visible,true);assert.equal(dining.mug.visible,false);
  pose(root,'hydro',2);assert.equal(dining.bowl.visible,false);assert.equal(dining.spoon.visible,false);assert.equal(dining.mug.visible,true);
  assert.ok(dining.mug.getObjectByName('Hollow enamel cup'));
});

test('hands remain on the props between grasp and release',()=>{
  const root=character(),{dining}=root.userData;
  for(const action of ['galley','hydro'])for(let frame=0;frame<=360;frame++){
    pose(root,action,frame/60,6);
    if(diningPhase(frame/60,6).reach<1)continue;
    if(action==='galley'){
      mealHandAt(root,0,dining.bowl);mealHandAt(root,1,dining.spoon);
    }else handAt(root,1,dining.mug,cupGrip(frame/60,6));
    for(const {arm,elbow,hand} of root.userData.arms)for(const q of [arm.quaternion,elbow.quaternion,hand.quaternion])assert.ok(q.toArray().every(Number.isFinite));
  }
});

test('two spoonfuls meet the lips, with food disappearing on consumption',()=>{
  const root=character(),{body,head,dining}=root.userData;
  for(const cycle of [0,1]){
    pose(root,'galley',(.27+(.13+(cycle+.46)/2*.74)*.46)*6);
    const mouth=body.localToWorld(mouthPosition(head));
    assert.ok(dining.spoon.getWorldPosition(new Vector3()).distanceTo(mouth)<.016);
    assert.equal(dining.bite.visible,true);
    pose(root,'galley',(.27+(.13+(cycle+.52)/2*.74)*.46)*6);assert.equal(dining.bite.visible,false);
  }
});

test('the cup tilts around its lip contact and lowers again',()=>{
  const root=character(),{body,head,dining}=root.userData;
  for(const fraction of [.33,.40,.5,.62,.70,.73]){
    pose(root,'hydro',(.27+fraction*.46)*5);
    const mouth=body.localToWorld(mouthPosition(head));
    assert.ok(point(dining.mug,[0,.067,-.043]).distanceTo(mouth)<.007);
  }
  pose(root,'hydro',2.5);assert.ok(dining.mug.rotation.x<-.9);
  pose(root,'hydro',5);assert.ok(Math.abs(dining.mug.rotation.x)<1e-10);assert.equal(dining.mug.position.y,1.134);
});

test('water remains visible, level and inside the cup when raised, tilted, lowered and reused',()=>{
  const root=character(),{water}=root.userData.dining,position=water.geometry.attributes.position;
  let highest=-Infinity,lowest=Infinity;
  for(let repeat=0;repeat<2;repeat++){
    for(let frame=0;frame<=180;frame++){
      pose(root,'hydro',frame/180*5);
      assert.equal(water.visible,true,'water does not disappear while drinking');
      assert.equal(water.material.metalness,0);assert.ok(water.material.transparent);
      let low=Infinity,high=-Infinity;
      for(let i=0;i<position.count;i++){
        const p=new Vector3().fromBufferAttribute(position,i).applyMatrix4(water.matrix);
        assert.ok(p.y>-.052&&p.y<.057,'the liquid stays between the inner bottom and rim');
        const innerRadius=.033+(p.y+.052)/.109*.006;
        assert.ok(Math.hypot(p.x,p.z)<innerRadius,'the liquid stays inside the cup wall');
        const world=water.localToWorld(new Vector3().fromBufferAttribute(position,i));
        low=Math.min(low,world.y);high=Math.max(high,world.y);
      }
      assert.ok(high-low<1e-7,'the surface stays horizontal as the cup tilts');
      highest=Math.max(highest,water.position.y);lowest=Math.min(lowest,water.position.y);
    }
    pose(root,null,0,5,{moving:true});
  }
  assert.ok(highest>.03,'the resting cup is visibly filled');assert.ok(highest-lowest>.014);
});

test('prop paths are continuous, pause with action time, and reset after interruption',()=>{
  const root=character(),{dining}=root.userData;
  for(const action of ['galley','hydro']){
    let previous=null;
    const prop=action==='galley'?dining.spoon:dining.mug;
    for(let frame=0;frame<=360;frame++){
      pose(root,action,frame/60,6);
      if(previous)assert.ok(prop.position.distanceTo(previous)<.045);
      previous=prop.position.clone();
    }
    pose(root,action,2);const position=prop.position.toArray(),rotation=prop.quaternion.toArray();
    pose(root,action,2);assert.deepEqual(prop.position.toArray(),position);assert.deepEqual(prop.quaternion.toArray(),rotation);
    pose(root,action,2,6,{health:{needsCare:true,condition:{kind:'injury'}}});
    if(action==='galley')mealHandAt(root,1,prop);else handAt(root,1,prop,cupGrip(2,6));
    pose(root,null,0,6,{moving:true});
    const fresh=character();pose(fresh,null,0,6,{moving:true});
    for(const prop of [dining.mug,dining.spoon,dining.bowl])assert.equal(prop.visible,false);
    for(const {arm,elbow,hand,fingers,side}of root.userData.arms){
      const expected=fresh.userData.arms.find(a=>a.side===side);
      assert.deepEqual(arm.quaternion.toArray(),expected.arm.quaternion.toArray());
      assert.deepEqual(elbow.quaternion.toArray(),expected.elbow.quaternion.toArray());
      assert.deepEqual(hand.quaternion.toArray(),expected.hand.quaternion.toArray());
      fingers.forEach((finger,i)=>{
        const rank=side<0?3-i:i;
        assert.equal(finger.rotation.x,[-.08,-.07,-.06,-.05][rank]);
        assert.equal(finger.userData.links[0].rotation.x,[.24,.28,.32,.36][rank]);
        assert.equal(finger.userData.links[1].rotation.x,[.02,.025,.03,.035][rank]);
      });
    }
  }
});
