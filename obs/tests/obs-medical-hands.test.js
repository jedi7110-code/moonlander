// Milo's hands on the examination couch: on it while he leans on them, not in it, and beside him on it while he is examined.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {MED_BED,medicalDuration,medicalEntryTime,medicalTransferPose} from '../src/obs/medical.js';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {useRoomPlates} from '../src/obs/room-plates.js';
import {furniture} from '../src/obs/furniture.js';

const asset=name=>readFile(new URL('../public/assets/obs/'+name,import.meta.url));
await loadMiloBody('data:application/json;base64,'+(await asset('milo/body.json')).toString('base64'));useRoomPlates(await unpackCraft(await asset('rooms/rooms.bin')));
test('no finger goes into the couch, from sitting down on it to lying there and back',()=>{
  const couch=furniture('medCouch'),plates=[];couch.updateMatrixWorld(true);couch.traverse(o=>{if(o.isMesh)plates.push(o);});
  const ray=new Raycaster(),down=new Vector3(0,-1,0),known=new Map(),top=(x,z)=>{const key=`${Math.round(x*50)},${Math.round(z*50)}`;if(!known.has(key)){ray.set(new Vector3(Math.round(x*50)/50,2,Math.round(z*50)/50),down);known.set(key,ray.intersectObjects(plates,false)[0]?.point.y??null);}return known.get(key);};
  const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),D=medicalDuration(),{arms}=milo.userData;milo.userData.medicalStartYaw=0;let looked=0,last=null;
  for(let f=0;f<=D*30;f++){
    const t=f/30,pose=medicalTransferPose(t,D);if(t>13&&t<D-13)continue;animateMilo(milo,{moving:false,facing:1,action:'medical',time:t,actionTime:t,actionDuration:D,dt:1/30});milo.updateMatrixWorld(true);
    const elbows=arms.map(a=>a.elbow.getWorldPosition(new Vector3()));if(last&&f*1/30-last.t<.05)elbows.forEach((p,i)=>assert.ok(p.distanceTo(last.elbows[i])<.10,`an elbow jumps at ${t.toFixed(2)} s`));last={t,elbows};
    if(pose.seat<1)continue;
    for(const {held,hand}of arms)for(const [k,joints]of [...held.fingers,held.thumb].entries()){
      const end=joints[2].localToWorld(joints[2].userData.along.clone().multiplyScalar(k<4?.015:.020)),h=top(end.x,end.z-MED_BED.depth);if(h===null)continue;looked++;
      assert.ok(end.y-pose.elevation>h-(k<4?.016:.022),`${k<4?'a finger':'a thumb'} ${((h-end.y+pose.elevation)*100).toFixed(1)} cm in the couch at ${t.toFixed(2)} s`);
      assert.ok(hand.getWorldPosition(new Vector3()).y-pose.elevation>h,'the wrist over it');
    }
  }
  assert.ok(looked>2000,`${looked}`);
});

test('his fingers never change shape at once: standing before it, over the whole examination, broken off at any moment, and standing after it',()=>{
  const D=medicalDuration(),dt=1/60,milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),v=new Vector3();let last=null,skin=null,tips=[];
  const see=(label,o)=>{
    animateMilo(milo,{moving:false,facing:1,dt,...o});milo.updateMatrixWorld(true);const s=milo.userData.bodySkin,a=s.geometry.attributes;s.skeleton.update();
    if(skin!==s.geometry){skin=s.geometry;tips=[];const names=s.skeleton.bones.map(b=>b.name);for(let i=0;i<a.position.count;i+=3){if(a.position.getY(i)>.9||a.armRegion.getX(i)<.95)continue;let b=0;for(let k=1;k<4;k++)if(a.skinWeight.getComponent(i,k)>a.skinWeight.getComponent(i,b))b=k;if(/finger|thumb/.test(names[a.skinIndex.getComponent(i,b)]))tips.push(i);}}
    const now=new Map(tips.map(i=>{s.getVertexPosition(i,v);v.applyMatrix4(s.matrixWorld);milo.userData.arms[a.position.getX(i)<0?0:1].hand.worldToLocal(v);return[i,v.clone()];}));
    assert.ok(now.size>100);if(last)for(const [i,p]of now)if(last.has(i)){const d=p.distanceTo(last.get(i));assert.ok(d<.015,`${(d*100).toFixed(1)} cm in one frame, ${label}`);}last=now;
  };
  const stand=time=>{for(let i=0;i<5;i++)see('standing',{action:null,time:time+i*dt});},couch=(t,more={})=>see(`${t.toFixed(2)} s${more.reclineExit?` broken off, ${more.reclineExit.age.toFixed(2)} s`:''}`,{action:'medical',time:t,actionTime:t,actionDuration:D,...more});
  stand(0);for(let t=0;t<=D;t+=dt)if(t<12.5||t>D-12.5)couch(t);stand(D);
  for(const at of [.6,1.5,4,7,20]){
    last=null;const entryTime=medicalEntryTime(at,D);
    for(let age=0;age<=entryTime;age+=dt)couch(at,{reclineExit:{id:'medical',age,actionTime:at,entryTime,actionDuration:D,duration:entryTime}});
    stand(D);
  }
});
