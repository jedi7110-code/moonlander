import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {Mesh,MeshStandardMaterial,SphereGeometry,Vector3,Box3} from 'three';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {pursuitGait,fallCurtis} from '../src/obs/incident-gait.js';
import {incidentFrame,CONTROL_AT,FALL_SECONDS} from '../src/obs/curtis-incident.js';

test('the swollen knees and shins clear the floor throughout the collapse from different strides',async()=>{
  // Use the same Three installation as Vite for the shared study outside obs.
  const hook=registerHooks({resolve(id,context,next){
    return next(id,id==='three'||id.startsWith('three/')?{...context,parentURL:import.meta.url}:context);
  }});
  const {createMutationRig}=await import('../../3D/studies/curtis-infection/mutation-rig.js').finally(()=>hook.deregister());
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  // Only the head scan is a placeholder. Use the real morphed hide, bones and feet.
  const face=new Mesh(new SphereGeometry(),new MeshStandardMaterial());
  face.name='Milo scanned head';face.geometry.morphAttributes={position:[],normal:[]};
  root.userData.head.userData.faceForward=0;root.userData.head.add(face);
  const rig=createMutationRig(root),shell=root.getObjectByName('Curtis spreading organic hide');
  const {position,armRegion}=shell.geometry.attributes,legs=[[],[]],point=new Vector3();
  for(let i=0;i<position.count;i++){
    if(position.getY(i)>.17&&position.getY(i)<.91&&armRegion.getX(i)<.1)
      legs[position.getX(i)<0?0:1].push(i);
  }
  const frame=incidentFrame(CONTROL_AT);
  for(const stride of [0,.32,.65,.95,1.23])for(let i=0;i<=30;i++){
    const age=FALL_SECONDS*i/30,t=CONTROL_AT+stride+age;
    const gait=pursuitGait(frame,t,{stride,stepWeight:Math.max(0,1-6*age)});
    gait.headYaw=.08*Math.sin(t*2.3);
    gait.bob+=.013*Math.sin(4*t);
    fallCurtis(gait,age);rig.pose(2,{gait});shell.skeleton.update();
    for(const indices of legs){
      let lowest=Infinity;
      for(const index of indices){
        shell.getVertexPosition(index,point).applyMatrix4(shell.matrixWorld);
        lowest=Math.min(lowest,point.y);
      }
      assert.ok(lowest>=0,'leg below deck at '+age+' s, stride '+stride);
      if(i===30)assert.ok(lowest<.012,'leg hovering above deck');
    }
    if(i===30)for(const {boot} of root.userData.legs){
      assert.ok(Math.abs(new Box3().setFromObject(boot.userData.creatureFoot,true).min.y)<.001);
    }
  }
});
