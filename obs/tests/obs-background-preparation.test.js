import test from 'node:test';
import assert from 'node:assert/strict';
import './support/droid.js';
import {runPreparationSteps} from '../src/obs/background-preparation.js';
import {createDroid,createDroidSteps} from '../src/obs/droid-model.js';

function snapshot(droid){
  droid.update(0,'charging');droid.root.updateMatrixWorld(true);
  const meshes=[];
  droid.root.traverse(object=>{if(object.isMesh)meshes.push({name:object.name,
    position:[...object.geometry.attributes.position.array],index:object.geometry.index?[...object.geometry.index.array]:null,
    transform:object.matrixWorld.toArray()});});
  return {meshes,texture:[...droid.root.getObjectByName('OBS droid / nixie expression image').material.map.image.data]};
}
test('paced OBS droid preparation gives film frames time while preserving the powered-down geometry and atlas pixels',async()=>{
  const immediate=createDroid({detail:'obs',balanceRotor:true});let paced,frames=0;
  try{
    paced=await runPreparationSteps(createDroidSteps({detail:'obs',balanceRotor:true}),{nextFrame:()=>new Promise(resolve=>setImmediate(()=>{frames++;resolve();}))});
    assert.ok(frames>=12,'face tiles, limbs and rigid merging leave multiple event-loop turns');
    assert.deepEqual(snapshot(paced),snapshot(immediate));
  }finally{immediate.dispose();paced?.dispose();}
});
