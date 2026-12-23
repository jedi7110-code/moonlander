import test from 'node:test';
import assert from 'node:assert/strict';
import {droidData} from './support/droid.js';
import * as THREE from 'three';
import {createDroid} from '../src/obs/droid-model.js';

test('balance rotor remains optional for comparison and shares the original rigid skin',()=>{
  const original=createDroid({detail:'obs'}),droid=createDroid({detail:'obs',balanceRotor:true});
  try{
    assert.equal(original.balance,null,'the pre-rotor model remains available for comparison');
    assert.ok(droid.balance);assert.equal(droid.balance.root.parent,droid.chassis);
    const meshes=[];droid.root.traverseVisible(o=>{if(o.isMesh)meshes.push(o);});
    assert.equal(meshes.length,3,'no extra body draw, material, texture or light');
    const geometry=droid.skin.mesh.geometry;
    assert.equal(droid.skin.skeleton.bones.length,original.skin.skeleton.bones.length+3);
    for(const key of ['position','normal','uv'])assert.ok([...geometry.attributes[key].array].every(Number.isFinite));
  }finally{original.dispose();droid.dispose();}
});

test('drums counter-rotate, stop when charging, and seek deterministically without reallocations',()=>{
  const droid=createDroid({detail:'obs',balanceRotor:true}),b=droid.balance;
  const mesh=droid.skin.mesh,geometry=mesh.geometry,material=mesh.material;
  const sample=()=>[b.cradle,...b.rotors].flatMap(o=>o.quaternion.toArray());
  try{
    droid.update(.2,'idle');const first=b.rotors.map(o=>o.rotation.y);
    droid.update(.4,'idle');const second=b.rotors.map(o=>o.rotation.y);
    assert.ok(second[0]>first[0]&&second[1]<first[1]);
    assert.ok(Math.abs((second[0]-first[0])+(second[1]-first[1]))<1e-9);
    const idleRoll=b.cradle.rotation.z;droid.update(.4,'walk');assert.notEqual(b.cradle.rotation.z,idleRoll);
    const walked=sample();droid.update(7,'carry');droid.update(.4,'walk');assert.deepEqual(sample(),walked);
    droid.update(.4,'walk');assert.deepEqual(sample(),walked,'pause cannot advance rotation');
    droid.update(0,'charging');const parked=sample();droid.update(30,'charging');assert.deepEqual(sample(),parked);
    droid.update(0,'wake');assert.deepEqual(sample(),parked);
    droid.update(1,'wake');assert.notDeepEqual(sample(),parked);
    // Rigid rotor vertices must follow their own bones inside the existing skin.
    const positions=geometry.attributes.position,indices=geometry.attributes.skinIndex;
    for(const rotor of b.rotors){
      const boneIndex=mesh.skeleton.bones.findIndex(bone=>bone.parent===rotor);assert.ok(boneIndex>=0);
      const vertex=Array.from({length:positions.count},(_,i)=>i).find(i=>indices.getX(i)===boneIndex);
      const local=new THREE.Vector3().fromBufferAttribute(positions,vertex).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[boneIndex]);
      for(const time of [0,.1,.35,1,3]){
        droid.update(time,'walk');droid.root.updateMatrixWorld(true);
        const visible=mesh.getVertexPosition(vertex,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
        assert.ok(visible.distanceTo(local.clone().applyMatrix4(mesh.skeleton.bones[boneIndex].matrixWorld))<1e-6);
      }
    }
    assert.equal(mesh.geometry,geometry);assert.equal(mesh.material,material);
  }finally{droid.dispose();}
});

test('the wheels turn inside their bay: clear of its shelves, posts and the bar in front',()=>{
  const droid=createDroid({detail:'obs',balanceRotor:true}),{chassis,balance}=droid;
  const points=name=>{const {position,vertices}=droidData.parts[name];return Array.from({length:vertices},(_,i)=>new THREE.Vector3().fromArray(position,i*3).multiplyScalar(1/32000));};
  // The bay as the droid carries it: everything fixed near the wheels.
  const bay=points('chassis').filter(p=>p.y>.09&&p.y<.22&&p.z>.02),wheel=points('rotor');
  try{
    for(let i=0;i<=40;i++){
      droid.update(i/10,'walk');droid.root.updateMatrixWorld(true);
      const inverse=chassis.matrixWorld.clone().invert();
      for(const rotor of balance.rotors){
        const m=inverse.clone().multiply(rotor.matrixWorld),centre=new THREE.Vector3().setFromMatrixPosition(m),box=new THREE.Box3().setFromPoints(wheel.map(p=>p.clone().applyMatrix4(m)));
        assert.ok(box.min.y>.103&&box.max.y<.207,'between the two shelves');
        assert.ok(box.min.z>.030&&box.max.z<.180,'in front of the spine, behind the bar');
        const radius=Math.max(...wheel.map(p=>Math.hypot(p.x,p.z)));
        for(const p of bay)if(p.y>box.min.y&&p.y<box.max.y)assert.ok(Math.hypot(p.x-centre.x,p.z-centre.z)>radius+.002,`fixed metal at ${p.toArray().map(v=>v.toFixed(3))} is in the wheel's way`);
      }
    }
  }finally{droid.dispose();}
});
