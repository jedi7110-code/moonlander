import test from 'node:test';
import assert from 'node:assert/strict';
import {knuckleWalk,knuckleRun,WALK_CYCLE_SECONDS,RUN_CYCLE_SECONDS,RUN_SPEED} from './gait.js';
import {sampleChase,CHASE_DURATION,CHASE_BEATS,acceleratedTravel} from './chase-motion.js';

test('walk and run repeat without negative clearance or an unsupported body',()=>{
  for(const [sample,duration] of [[knuckleWalk,WALK_CYCLE_SECONDS],[knuckleRun,RUN_CYCLE_SECONDS]]){
    for(let i=0;i<240;i++){
      const a=sample(i/240*duration),b=sample(i/240*duration+duration);
      const limbs=[...a.hands,...a.feet],next=[...b.hands,...b.feet];
      assert.ok(limbs.filter(l=>l.planted).length>=1);
      limbs.forEach((limb,j)=>{
        assert.ok(limb.lift>=0&&Number.isFinite(limb.z));
        assert.ok(Math.abs(limb.lift-next[j].lift)<1e-10);
        assert.ok(Math.abs(limb.z-next[j].z)<1e-10);
      });
    }
  }
  assert.ok(RUN_CYCLE_SECONDS<WALK_CYCLE_SECONDS/2);
});

test('Curtis notices Milo before turning, crouching and accelerating toward him',()=>{
  const notice=sampleChase(2.3),turned=sampleChase(3.1),brace=sampleChase(3.4);
  assert.ok(notice.gait.headYaw>.5);assert.equal(notice.curtisYaw,0);
  assert.ok(turned.curtisYaw>.5);assert.equal(turned.gait.headYaw,0);
  assert.ok(brace.gait.bob<-.04);assert.equal(brace.runSpeed,0);
  for(let t=4.5;t<=CHASE_DURATION;t+=.05){
    const a=sampleChase(t),b=sampleChase(t+.001);
    assert.ok(a.gap>1.5,'preview must not run Curtis through Milo');
    if(t<CHASE_DURATION){
      const velocity=a.curtisPosition.map((v,i)=>(b.curtisPosition[i]-v)/.001);
      const target=a.miloPosition.map((v,i)=>v-a.curtisPosition[i]);
      assert.ok(velocity.reduce((sum,v,i)=>sum+v*target[i],0)>0);
      assert.ok(Math.abs(Math.hypot(...velocity)-RUN_SPEED)<.001);
    }
  }
});

test('scrubbing is deterministic and travel is continuous at every transition',()=>{
  const expected=sampleChase(2.2);sampleChase(9);assert.deepEqual(sampleChase(2.2),expected);
  assert.deepEqual(sampleChase(-1),sampleChase(0));assert.deepEqual(sampleChase(99),sampleChase(CHASE_DURATION));
  for(const t of Object.values(CHASE_BEATS)){
    const a=sampleChase(t-1e-5),b=sampleChase(t+1e-5);
    for(const key of ['curtisPosition','miloPosition'])assert.ok(Math.hypot(...a[key].map((x,i)=>x-b[key][i]))<.0001);
    assert.ok(Math.abs(a.curtisYaw-b.curtisYaw)<.0001);
  }
  for(let t=3.65;t<5;t+=.01){
    const a=acceleratedTravel(t,3.65,RUN_SPEED),b=acceleratedTravel(t+.00001,3.65,RUN_SPEED);
    assert.ok(Math.abs((b.distance-a.distance)/.00001-a.speed)<.0001);
  }
  assert.equal(sampleChase(CHASE_DURATION).done,true);
});
