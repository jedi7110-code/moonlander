// Property-based regression test for the rendered cabin Lucy during a sofa jump (see
// docs/motion-invariants/cat-mouse.md). Replay a failure with PBT_SEED=<seed> PBT_RUNS=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {forAll,gen} from './support/property.js';
import {createCabinLucy,animateCabinLucy,decodeGroomCache,disposeCabinLucy} from '../src/obs/lucy-cabin.js';

const directory=new URL('../public/assets/obs/lucy/',import.meta.url);
async function create(){
  const read=name=>fs.readFileSync(new URL(name,directory)),bytes=read('lucy-cabin.glb'),binary=read('lucy-groom.bin');
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const poses=JSON.parse(read('lucy-approved.json'));
  return createCabinLucy({gltf,poses,cache:decodeGroomCache(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength),poses.groom)},{random:()=>.5});
}

// bug: MB-39 (the old tucked-jump clip's forward and height travel was added on top of CatMotion's jump)
test('bug: MB-39 — during any jump frame the ship alone places Lucy: the pose adds no forward travel and no extra lift',async()=>{
  const cat=await create(),local=name=>{cat.updateMatrixWorld(true);return cat.worldToLocal(cat.getObjectByName(name).getWorldPosition(new Vector3()));};
  animateCabinLucy(cat,{dt:1/60,time:0,mode:'walk',moving:false,yaw:0});const idle=local('pelvis');
  const durations={prepare:.14,flight:.56,land:.18};
  forAll(gen.record({up:gen.bool(),phase:gen.pick(['prepare','flight','land']),u:gen.float(0,1),x:gen.float(-15,15),y:gen.float(0,12),z:gen.float(-2,2.5),yaw:gen.float(-Math.PI,Math.PI)}),
    ({up,phase,u,x,y,z,yaw})=>{
      cat.position.set(x,y,z);
      animateCabinLucy(cat,{dt:1/60,time:u,mode:'walk',moving:true,hop:{up,phase,age:durations[phase]*u,duration:durations[phase],yaw}});
      assert.deepEqual(cat.position.toArray(),[x,y,z],'the pose never moves the root');
      const p=local('pelvis');
      assert.ok(Math.hypot(p.x-idle.x,p.z-idle.z)<.02,`pelvis travels ${Math.hypot(p.x-idle.x,p.z-idle.z)} m in the pose`);
      assert.ok(p.y-idle.y>-.1&&p.y-idle.y<.12,`pelvis lifted ${p.y-idle.y} m by the pose`);
    },{runs:120});
  disposeCabinLucy(cat);
});
