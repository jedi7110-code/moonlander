import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Object3D,Vector3,Quaternion} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {incidentFrame,ease,DECK_Y} from '../src/obs/curtis-incident.js';
import {holdExtinguisher,pickupGait} from '../src/obs/incident-extinguisher.js';
import {applyLoungeSpine,updateMiloSpine} from '../src/obs/milo-spine.js';

test('Milo keeps both hands on the extinguisher across steps, turns, recoil and recovery',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),bottle=new Object3D();
  const {bodySkin:skin,arms:[right,left]}=milo.userData;
  const v=(...p)=>new Vector3(...p);
  for(const [distance,facing,lean,swing] of [[0,1,0,Infinity],[.34,1,0,Infinity],[.66,-1,0,Infinity],[-.75,1,0,Infinity],[-.86,1,-.2,Infinity],[1,1,0,.59]]){
    milo.rotation.y=facing*Math.PI/2;milo.position.set(distance,3.39,1.52);
    animateMilo(milo,{moving:distance!==0,walkDistance:distance,time:18,walkYaw:milo.rotation.y,dt:0});
    applyLoungeSpine(milo,lean,.04);
    holdExtinguisher(milo,bottle,{t:18,grab:1,held:true,cock:0,hit:0,swing});
    milo.userData.updateWristTwists();milo.updateMatrixWorld(true);bottle.updateMatrixWorld(true);
    const local=(limb,p)=>bottle.worldToLocal(limb.hand.localToWorld(p));
    assert.ok(local(right,v(0,-.071,-.021)).distanceTo(v(.055,.634,0))<.001);
    assert.ok(local(left,v(0,-.056,-.013)).distanceTo(v(-.154,.235,-.016))<.001);
    // Check the actual skinned hand against the 116 mm cylinder.
    skin.skeleton.update();
    let nearest=Infinity;
    const point=v();
    for(let i=0;i<skin.geometry.attributes.position.count;i++){
      skin.getVertexPosition(i,point);skin.localToWorld(point);bottle.worldToLocal(point);
      if(point.y>.16&&point.y<.32&&point.x<0)nearest=Math.min(nearest,Math.hypot(point.x,point.z));
    }
    assert.ok(Math.abs(nearest-.116)<.005,'palm radius '+nearest);
  }
});

test('the pickup reaches the mounted handle and carries through without an elbow or bottle flip',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  const bottle=new Object3D(),home=new Vector3(.99,DECK_Y+1.02,-1.405);
  bottle.position.copy(home);
  const {arms}=milo.userData;
  const tracked=[...arms.flatMap(a=>[a.arm,a.elbow,a.hand]),bottle];
  let previous;
  for(let i=14*60;i<=18*60;i++){
    const t=i/60,frame=incidentFrame(t),gait=pickupGait(t);
    milo.rotation.set(0,frame.yaw,0);milo.position.set(frame.miloX,DECK_Y,frame.miloZ);
    animateMilo(milo,{moving:!!gait,gait,walkDistance:frame.walk,walkYaw:frame.yaw,time:t,dt:0,facing:1});
    const alarm=1-ease(12.5,14.6,t),brace=ease(15.2,16.54,t);
    applyLoungeSpine(milo,.1*alarm,.04*brace,.16*alarm);updateMiloSpine(milo);
    arms[1].arm.rotation.x-=.65*alarm+.38*brace;
    arms[1].elbow.rotation.x-=.56*alarm+.65*brace;
    if(frame.grab>0)holdExtinguisher(milo,bottle,{t,home,grab:frame.grab,held:frame.held,cock:0,hit:0,swing:Infinity});
    if(frame.grab===1){
      const grip=arms[0].hand.localToWorld(new Vector3(0,-.071,-.021));
      assert.ok(grip.distanceTo(bottle.localToWorld(new Vector3(.055,.634,0)))<.001);
    }
    if(t===15.25)assert.ok(bottle.position.distanceTo(home)<.001);
    const now=tracked.map(o=>[o.getWorldPosition(new Vector3()),o.getWorldQuaternion(new Quaternion())]);
    if(t>=14.54)now.forEach(([point,rotation],j)=>{
      assert.ok(point.distanceTo(previous[j][0])<.06,'jump at '+t);
      assert.ok(rotation.angleTo(previous[j][1])<.18,'flip at '+t);
    });
    previous=now;
  }
});
