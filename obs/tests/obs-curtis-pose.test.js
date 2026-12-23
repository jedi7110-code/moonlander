import {HEIGHT} from '../src/obs/figure-size.js';
import {setFigureHeight} from '../src/obs/figure-scale.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene,MeshStandardMaterial,Object3D,Vector3,Line3} from 'three';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {CurtisView} from '../src/obs/curtis-view.js';
import {CurtisRoutine,CURTIS} from '../src/obs/curtis-routine.js';
import {CURTIS_COFFEE} from '../src/obs/curtis-coffee.js';
import {mouthPosition} from '../src/obs/dining.js';

const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody(`data:application/json;base64,${bytes.toString('base64')}`);

test('the visitor prepares ladder geometry and contact caches before appearing without advancing his live visit',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  const scene=new Scene(),view={scene,ship:{coffeeMug:new Object3D()},width:1200,height:800};scene.add(root);
  const visitor=new CurtisView(setFigureHeight(root,HEIGHT.curtis),view);visitor.toon={update(){},dispose(){}};
  const live=new CurtisRoutine({random:()=>0}),due=live.due;
  try{
    visitor.prepareLadderPose();
    assert.equal(root.visible,false);assert.equal(visitor.stream.visible,false);
    const fit=root.userData.ladderHandFit;assert.ok(fit.geometry);assert.equal(fit.worn.length,2);
    assert.equal(fit.corrections.size,2);assert.equal(typeof fit.updateContactNormals,'function');
    assert.equal(live.active,false);assert.equal(live.time,0);assert.equal(live.due,due);
    live.active=true;live.position={x:0,y:13.4,z:.23};live.climbTo(1,{enter:true});
    visitor.render(live,1/60);assert.equal(root.visible,true);assert.equal(root.userData.ladderHandFit,fit);
    root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name));
  }finally{visitor.dispose();}
});

test('visit poses use the real body rig, remain finite, and restore the parked mug',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  const scene=new Scene();scene.add(root);
  const view={scene,ship:{coffeeMug:new Object3D()},width:1200,height:800};
  const visitor=new CurtisView(setFigureHeight(root,HEIGHT.curtis),view);visitor.toon={update(){},dispose(){}};
  const routine=new CurtisRoutine({random:()=>0});routine.ready=true;routine.beginVisit();
  // (the poses are visited out of order: the safety net for hand-overs would blend between them)
  visitor.poseBlend={apply(){return false;},begin(){},reset(){}};
  const visited=new Set();
  for(const step of [...routine.steps]){
    if(step.kind==='walk'&&visited.has('walk'))continue;
    routine.steps=[step];
    for(const fraction of [.01,.5,.99]){
      routine.age=step.duration*fraction;
      routine.position=Object.fromEntries(['x','y','z'].map(key=>[key,step.from[key]+(step.to[key]-step.from[key])*fraction]));
      visitor.render(routine,1/60);
      if(step.kind==='coffee'&&fraction===.01){
        routine.age=CURTIS_COFFEE.button;visitor.render(routine,1/60);
        const rig=root.userData.arms[0];
        const fingers=new Vector3(0,-1,0).applyQuaternion(rig.hand.quaternion);
        assert.ok(fingers.dot(rig.hand.position.clone().normalize())>.9999,'pressing wrist stays aligned with forearm');
      }
      if(['sit','stand','relax'].includes(step.kind)){
        assert.equal(root.position.x,6.05,'seating never shuffles sideways');
        for(const {hand}of root.userData.arms){
          const wrist=root.userData.body.worldToLocal(hand.getWorldPosition(new Vector3()));
          assert.ok(wrist.y<1.15,'hands stay below the chest while resting on the thighs');
        }
      }
      assert.equal(root.userData.bandage.visible,true,`${step.kind}: the lunar injury stays dressed`);
      root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),`${step.kind}: ${node.name}`));
      if(step.kind==='coffee'){
        assert.equal(view.ship.coffeeMug.visible,false);assert.equal(root.userData.dining.mug.visible,true);
      }
      if(step.kind==='work')assert.equal(root.userData.leisure.tablet.visible,true);
    }
    visited.add(step.kind);
  }
  routine.active=false;visitor.render(routine,0);
  assert.equal(root.visible,false);assert.equal(view.ship.coffeeMug.visible,true);
  visitor.dispose();
});

test('coffee keeps the same cup and grip through extraction, drinking and returning it',()=>{
  const root=createMilo(new Proxy({},{get:(object,key)=>object[key]??=new MeshStandardMaterial()}));
  const scene=new Scene();scene.add(root);root.rotation.y=Math.PI;
  const view={scene,ship:{coffeeMug:new Object3D()},width:1200,height:800};
  const visitor=new CurtisView(setFigureHeight(root,HEIGHT.curtis),view);visitor.toon={update(){},dispose(){}};
  const routine=new CurtisRoutine();routine.active=true;routine.position={x:10.085,y:3.392,z:CURTIS.coffeeZ};routine.hold('coffee',CURTIS_COFFEE.duration);
  const sample=time=>{
    routine.age=routine.time=time;visitor.render(routine,0);
    return{cup:root.userData.dining.mug.getWorldPosition(new Vector3()),hand:root.userData.arms[1].hand.getWorldPosition(new Vector3()),rotation:root.userData.arms[1].hand.getWorldQuaternion(root.quaternion.clone())};
  };
  try{
    sample(0);assert.ok(root.userData.dining.mug.getWorldPosition(new Vector3()).distanceTo(visitor.cupHome)<1e-8);
    const before=sample(CURTIS_COFFEE.drinkStart-.0001),after=sample(CURTIS_COFFEE.drinkStart+.0001);
    assert.ok(before.cup.distanceTo(after.cup)<1e-5,'no cup teleport between brewing and drinking');
    assert.ok(before.hand.distanceTo(after.hand)<1e-5,'no release and second reach');
    assert.ok(before.rotation.angleTo(after.rotation)<1e-4,'the wrist never resets at the old section boundary');
    for(let frame=0;frame<=CURTIS_COFFEE.duration*30;frame++){
      const age=frame/30;sample(age);
      assert.equal(root.userData.dining.mug.visible,true);assert.equal(view.ship.coffeeMug.visible,false);
      assert.equal(visitor.stream.visible,age>=CURTIS_COFFEE.pourStart&&age<CURTIS_COFFEE.pourEnd);
    }
    sample(CURTIS_COFFEE.drinkStart+(CURTIS_COFFEE.duration-CURTIS_COFFEE.drinkStart)*(.5-.15)/.85);
    const lip=root.userData.body.localToWorld(mouthPosition(root.userData.head));
    const rim=root.userData.dining.mug.localToWorld(new Vector3(0,.067,-.043));assert.ok(rim.distanceTo(lip)<.007);
    sample(CURTIS_COFFEE.duration);assert.ok(root.userData.dining.mug.getWorldPosition(new Vector3()).distanceTo(visitor.cupHome)<1e-8);
  }finally{visitor.dispose();}
});


test('Curtis faces the approaching cat and lowers his reaching hand toward her',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  const scene=new Scene();scene.add(root);
  const visitor=new CurtisView(setFigureHeight(root,HEIGHT.curtis),{scene,ship:{coffeeMug:new Object3D()},width:1200,height:800});visitor.toon={update(){},dispose(){}};
  visitor.poseBlend={apply(){return false;},begin(){},reset(){}};
  const routine=new CurtisRoutine();routine.active=true;routine.visits=2;routine.position={x:4.1,y:3.392,z:1.52};routine.hold('catEncounter',240);
  root.rotation.y=Math.PI;
  routine.catEncounter={phase:'notice',reach:0,fear:0,age:0};
  for(let i=0;i<120;i++)visitor.render(routine,1/60);
  const arm=root.userData.arms.find(a=>a.side===-1),rest=arm.hand.getWorldPosition(new Vector3());
  routine.catEncounter.reach=1;visitor.render(routine,1/60);
  const reaching=arm.hand.getWorldPosition(new Vector3());
  assert.ok(Math.cos(root.rotation.y)>.999,'face toward the front lane, not the back wall');
  assert.ok(reaching.z>rest.z+.15,'hand reaches toward the cat');
  assert.ok(reaching.y<routine.position.y+1.3,'hand remains low');
  const {bodySkin:skin,bandage}=root.userData;
  assert.equal(bandage.visible,true,'the bandage stays on while reaching for Lucy');
  root.updateMatrixWorld(true);skin.skeleton.update();
  for(let i=0;i<bandage.geometry.attributes.position.count;i++){
    const j=bandage.userData.skinVertices[i];
    assert.ok(skin.geometry.attributes.position.getX(j)<0,'the dressing is on his right arm');
    const surface=skin.getVertexPosition(j,new Vector3()).applyMatrix4(skin.matrixWorld);
    const cloth=bandage.getVertexPosition(i,new Vector3()).applyMatrix4(bandage.matrixWorld);
    const gap=cloth.distanceTo(surface);
    assert.ok(gap>.001&&gap<.003,`gauze follows the arm within 1–3 mm: ${gap}`);
  }
  root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name));
  visitor.dispose();
});

test('occasional pain brings the free palm to the bandaged right forearm and releases it smoothly',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  const scene=new Scene();scene.add(root);
  const view=new CurtisView(root,{scene,ship:{coffeeMug:new Object3D()},width:1200,height:800});
  view.toon={update(){},dispose(){}};
  view.poseBlend={apply(){},begin(){},reset(){}};
  const c=new CurtisRoutine({random:()=>0});c.beginVisit({incident:false});
  const quiet=new CurtisRoutine({random:()=>.99});quiet.beginVisit();
  assert.ok(!quiet.steps.some(s=>s.painAt!=null));
  const shots=c.steps.filter(s=>s.painAt!=null);
  assert.deepEqual(shots.map(s=>s.kind).sort(),['relax','window']);
  const [r,l]=root.userData.arms;
  try{
    for(const s of shots){
      c.steps=[s];c.position=s.from;root.rotation.y=s.kind==='relax'?0:Math.PI;
      const joints=[r.arm,r.elbow,r.hand,l.arm,l.elbow,l.hand];
      let previous;
      for(let i=0;i<=216;i++){
        c.age=s.painAt+i/60;view.render(c,1/60);
        const rotations=joints.map(o=>o.quaternion.clone());
        if(previous)rotations.forEach((q,j)=>assert.ok(q.angleTo(previous[j])<.21));
        previous=rotations;
        const band=r.elbow.getWorldPosition(new Vector3()).lerp(r.hand.getWorldPosition(new Vector3()),.54);
        const distance=l.hand.localToWorld(new Vector3(0,-.07,0)).distanceTo(band);
        const forearm=new Line3(l.elbow.getWorldPosition(new Vector3()),l.hand.getWorldPosition(new Vector3()));
        const fist=r.hand.localToWorld(new Vector3(0,-.078,0));
        assert.ok(forearm.closestPointToPoint(fist,true,new Vector3()).distanceTo(fist)>.09);
        if(i===0||i===216)assert.ok(distance>.18);
        if(i>=60&&i<=120)assert.ok(distance>.05&&distance<.082);
        assert.ok(root.userData.bandage.visible);
      }
    }
  }finally{view.dispose();}
});
