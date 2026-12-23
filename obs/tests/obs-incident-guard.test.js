import test from 'node:test';
import assert from 'node:assert/strict';
import {droidData} from './support/droid.js';
import {Box3,Group,Matrix4,Scene,Vector3} from 'three';
import {CabinFight,DECK_Y,GUARD,MAX_HP} from '../src/obs/curtis-incident.js';
import {CABIN_FLOOR_Y} from '../src/obs/layout.js';
import {createDroidGuard} from '../src/obs/incident-droid.js';
import {createDroid} from '../src/obs/droid-model.js';
import {createPowder} from '../src/obs/incident-powder.js';

test('Milo veers around the droid, Curtis must stop, hit it once, and resume pursuit',()=>{
  for(const retreat of [false,true]){
    const f=new CabinFight(),sounds=[];
    let passed=false,raised=false;
    for(let i=0;i<1260&&f.floor===1;i++){
      f.update(1/60,{left:true,shift:retreat},s=>sounds.push(s));
      if(f.brokenAt===Infinity){
        assert.ok(f.curtisX>=GUARD.x+GUARD.reach-.001);
        if(Math.abs(f.miloX-GUARD.x)<.48){
          assert.ok(f.miloZ-GUARD.z>.93);
          assert.equal(f.facing,retreat?1:-1);
          passed=true;
        }
        if(f.smash>0){
          assert.ok(passed);
          const age=f.smash;
          f.update(0);assert.equal(f.smash,age);
          raised=true;
        }
      }
    }
    assert.ok(raised);assert.equal(f.floor,2);
    assert.equal(f.miloZ,1.52);assert.ok(f.wreckAge>1);
    assert.equal(sounds.filter(s=>s==='smash').length,1);
    assert.equal(f.life,MAX_HP.milo);assert.equal(f.curtisLife,MAX_HP.curtis);
  }
});

test('a burst can interrupt the windup without breaking the droid early',()=>{
  const f=new CabinFight();
  // Backpedal to stay in hose range. Running now opens a much larger gap.
  for(let i=0;i<260&&!f.smash;i++)f.update(1/60,{left:true,shift:true});
  assert.ok(f.smash>0);for(let i=0;i<45;i++)f.update(1/60,{spray:true});
  assert.equal(f.smash,0);assert.equal(f.brokenAt,Infinity);
  for(let i=0;i<280&&f.brokenAt===Infinity;i++)f.update(1/60);
  assert.ok(Number.isFinite(f.brokenAt));
});

const headPoints=Array.from({length:droidData.parts.head.vertices},(_,i)=>new Vector3().fromArray(droidData.parts.head.position,i*3).multiplyScalar(1/32000));
test('the actual service rig breaks, clears the bunk, settles on the deck and resets for retry',()=>{
  const droid=createDroid({detail:'obs',balanceRotor:true}),actorRoot=new Group(),scene=new Scene();
  actorRoot.add(droid.root);scene.add(actorRoot);
  const guard=createDroidGuard({droidBay:{droid},droidService:{actorRoot,props:{},cargo:[]},scene,droidRoutine:{battery:1}});
  const f=new CabinFight();
  function bounds(fight){
    guard(17.8+fight.time,fight);
    scene.updateMatrixWorld(true);
    return new Box3().setFromObject(droid.skin.mesh,true);
  }
  try{
    const start=bounds(f);assert.ok(start.max.z<1.7&&start.max.y>DECK_Y+1.60);
    for(let i=0;i<360&&f.wreckAge<1.2;i++){
      f.update(1/60,{left:true});
      if(f.wreckAge>=0&&f.wreckAge<=1.2){
        const box=bounds(f);
        assert.ok(box.min.y>DECK_Y-.01&&box.min.z>.42);
      }
    }
    const point=new Vector3(),lowest=Math.min(...headPoints.map(p=>point.copy(p).applyMatrix4(droid.head.matrixWorld).y));
    assert.ok(Math.abs(lowest-DECK_Y)<.006,`the severed head rests ${((lowest-DECK_Y)*1000).toFixed(0)} mm off the deck`);
    const rest=bounds(f);
    assert.ok(rest.max.y<DECK_Y+.55&&Math.abs(rest.min.y-DECK_Y)<.02);
    assert.ok(rest.max.x-rest.min.x>2&&droid.battery.charge===0);
    f.time+=3;assert.deepEqual(bounds(f),rest);
    assert.deepEqual(bounds(new CabinFight()),start);
  }finally{droid.dispose();}
});

test('the powder expands from the tip and lingers in world space on both sides',()=>{
  for(const side of [1,-1]){
    const scene=new Scene(),powder=createPowder(scene),cloud=scene.children[0];
    const f=new CabinFight(),tip=new Vector3(.67*side,1.21,1.52),axis=new Vector3(side,.05,0);
    f.side=side;f.curtisX=f.miloX+side*2.55;
    const sample=()=>powder(f,tip,axis);
    const matrix=i=>{const m=new Matrix4();cloud.getMatrixAt(i,m);return m.elements;};
    for(let i=0;i<38;i++){f.update(1/60,{spray:true});sample();}
    assert.ok(cloud.visible);
    assert.ok(Math.abs(matrix(0)[12]-tip.x)<.05);
    assert.ok((matrix(40)[12]-tip.x)*side>1);
    assert.ok(matrix(40)[5]>matrix(0)[5]*4);
    for(let i=0;i<41;i++){f.update(1/60);sample();}
    assert.equal(f.aim,0);assert.ok(cloud.visible);
    const x=matrix(0)[12];tip.x+=2;sample();assert.equal(matrix(0)[12],x);
    for(let i=0;i<60;i++){f.update(1/60);sample();}
    assert.equal(cloud.visible,false);
  }
});

test('Curtis only smashes the nearby robot, on any deck and from either direction',()=>{
  for(const [floor,y] of CABIN_FLOOR_Y.entries())for(const side of [-1,1])for(const x of [-6,-2,2,6]){
    const f=new CabinFight({x,y,z:1.48}),sounds=[];
    Object.assign(f,{floor,side,curtisX:x+side*4,miloX:x+side});
    let dodged=false;
    for(let i=0;i<190;i++){
      f.update(1/60,{left:side===1,right:side===-1},id=>sounds.push(id));
      if(Math.abs(f.miloX-x)<.38&&f.wreckAge<0){
        assert.ok(Math.abs(f.miloZ-1.48)>.9);dodged=true;
      }
    }
    assert.ok(dodged);assert.equal(f.wreckSide,side);
    assert.equal(sounds.filter(id=>id==='smash').length,1);
  }
  for(const robot of [{x:-3.5,y:0,z:1.48},{x:-3.5,y:DECK_Y,z:-1.5}]){
    const f=new CabinFight(robot);
    for(let i=0;i<220;i++)f.update(1/60,{left:true});
    assert.equal(f.brokenAt,Infinity);assert.equal(f.dodge,0);
  }
});
test('the chase can stop on a flight for a smash and resume all the way to the next deck',()=>{
  const trip=new CabinFight().stairRoute;
  const f=new CabinFight(trip.frame(trip.length*.48)),sounds=[];
  for(let i=0;i<1200&&f.floor===1;i++){
    f.update(1/60,{left:true},id=>sounds.push(id));
    if(f.smash)assert.ok(f.stairs);
  }
  assert.equal(f.floor,2);assert.deepEqual(sounds,['smash']);
});

test('a robot behind Curtis stops knockback and gets smashed after release',()=>{
  for(const side of [-1,1]){
    const f=new CabinFight({x:4.6*side,y:DECK_Y,z:1.48});
    f.side=side;f.curtisX=2.8*side;f.miloX=.3*side;
    for(let i=0;i<55;i++)f.update(1/60,{spray:true});
    assert.ok((f.guard.x-f.curtisX)*side>=1.44);
    assert.equal(f.brokenAt,Infinity);
    for(let i=0;i<60;i++)f.update(1/60);
    assert.ok(Number.isFinite(f.brokenAt));assert.equal(f.wreckSide,-side);
  }
});
