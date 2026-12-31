import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshStandardMaterial,Object3D,Vector3,Quaternion} from 'three';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {incidentFrame,ease,DECK_Y,SWING} from '../src/obs/curtis-incident.js';
import {holdExtinguisher,blowAt} from '../src/obs/incident-extinguisher.js';
import {mournAt,SET_DOWN} from '../src/obs/incident-mourning.js';
import {MOURNING} from '../src/obs/incident-lines.js';
import {standingPoint} from '../src/obs/leg-ik.js';
import {Footwork,Heading,twistChest,CARRYING} from '../src/obs/incident-footwork.js';
import {applyLoungeSpine,updateMiloSpine} from '../src/obs/milo-spine.js';

test('Milo keeps both hands on the extinguisher across steps, turns, recoil and recovery',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),bottle=new Object3D();
  const {bodySkin:skin,arms:[right,left]}=milo.userData;
  const v=(...p)=>new Vector3(...p);
  for(const [distance,facing,lean,swing] of [[0,1,0,Infinity],[.34,1,0,Infinity],[.66,-1,0,Infinity],[-.75,1,0,Infinity],[-.86,1,-.2,Infinity]]){
    milo.rotation.y=facing*Math.PI/2;milo.position.set(distance,3.39,1.52);
    animateMilo(milo,{moving:distance!==0,walkDistance:distance,time:18,walkYaw:milo.rotation.y,dt:0});
    applyLoungeSpine(milo,lean,.04);
    holdExtinguisher(milo,bottle,{t:18,grab:1,held:true,swing});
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
  const {arms}=milo.userData,feet=new Footwork(milo);
  const tracked=[...arms.flatMap(a=>[a.arm,a.elbow,a.hand]),bottle];
  let previous;
  for(let i=14*60;i<=18*60;i++){
    const t=i/60,frame=incidentFrame(t);
    milo.rotation.set(0,frame.yaw,0);milo.position.set(frame.miloX,DECK_Y,frame.miloZ);
    animateMilo(milo,{time:t,dt:0,facing:1});const steps=feet.body(1/60,{ready:0});
    const alarm=1-ease(12.5,14.6,t),brace=ease(15.2,16.54,t);
    applyLoungeSpine(milo,.1*alarm+CARRYING.lean*brace+steps.lean-CARRYING.lean,CARRYING.curl*brace,.16*alarm);twistChest(milo,steps.twist);updateMiloSpine(milo);feet.legs();
    arms[1].arm.rotation.x-=.65*alarm+.38*brace;
    arms[1].elbow.rotation.x-=.56*alarm+.65*brace;
    if(frame.grab>0)holdExtinguisher(milo,bottle,{t,home,grab:frame.grab,held:frame.held,swing:Infinity,drift:steps.drift});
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

test('when it is over he sets it on the deck without a jump: his feet stay, his hand is on it until it stands, and it stays where it is',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  for(const facing of [1,-1]){
    const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),bottle=new Object3D(),{arms:[right],legs}=milo.userData;
    const steps=new Footwork(milo);let last=null,stands=null,feet=null;
    for(let i=0;i<=8*60;i++){
      const s=i/60,mourn=mournAt(s-MOURNING);
      milo.rotation.set(0,facing*Math.PI/2,0);milo.position.set(1,DECK_Y,1.52);
      animateMilo(milo,{time:18,dt:0});steps.body(1/60,{ready:0,bend:mourn.bend});applyLoungeSpine(milo,mourn.lean,.04*(1-mourn.low));updateMiloSpine(milo);steps.legs();
      holdExtinguisher(milo,bottle,{t:20,grab:1,held:true,swing:Infinity,low:mourn.low,down:mourn.down,loose:mourn.loose});
      milo.userData.updateWristTwists();milo.updateMatrixWorld(true);bottle.updateMatrixWorld(true);
      const grip=right.hand.localToWorld(new Vector3(0,-.071,-.021)),lever=bottle.localToWorld(new Vector3(.055,.634,0));
      const now=[bottle.position.clone(),right.hand.getWorldPosition(new Vector3()),right.elbow.getWorldPosition(new Vector3())],soles=legs.map(rig=>rig.boot.localToWorld(new Vector3(0,-.107,standingPoint(0)))); // (what stays on the deck as a heel comes up)
      if(mourn.loose===0)assert.ok(grip.distanceTo(lever)<.012,`his hand is ${(1000*grip.distanceTo(lever)).toFixed(0)} mm from the lever at ${s.toFixed(2)}`);
      assert.ok(bottle.position.y>DECK_Y-.004,`through the deck at ${s.toFixed(2)}`);
      if(last)now.forEach((p,k)=>assert.ok(p.distanceTo(last[k])<.045,`jump ${k} at ${s.toFixed(2)}`));
      feet??=soles;soles.forEach((p,k)=>assert.ok(p.distanceTo(feet[k])<.004,`foot ${k} slides at ${s.toFixed(2)}`));
      if(s>=SET_DOWN){stands??=bottle.position.clone();assert.ok(bottle.position.distanceTo(stands)<1e-6&&Math.abs(bottle.position.y-DECK_Y)<1e-6);}
      last=now;
    }
    assert.ok(right.hand.getWorldPosition(new Vector3()).distanceTo(bottle.localToWorld(new Vector3(.055,.634,0)))>.15,'and his hand is his own again');
  }
});

test('the blow is struck with both hands and the whole body: up over the shoulder, down before him, and nothing jumps',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),bottle=new Object3D(),{arms:[right,left],legs}=milo.userData,feet=new Footwork(milo),v=(...p)=>new Vector3(...p);
  milo.rotation.set(0,Math.PI/2,0);milo.position.set(0,DECK_Y,1.52);
  let last=null,top=-9,away=0;const at={};
  for(let i=-60;i<=70;i++){
    const age=i<0?Infinity:i/60,blow=blowAt(age);
    animateMilo(milo,{time:18,dt:0});feet.body(1/60,{ready:1,step:blow?.step??0,lunge:blow?.lunge??0});applyLoungeSpine(milo,.1+(blow?.lean??0),.04);twistChest(milo,blow?.twist??0);updateMiloSpine(milo);feet.legs();
    holdExtinguisher(milo,bottle,{t:20,grab:1,held:true,swing:age});milo.userData.updateWristTwists();milo.updateMatrixWorld(true);bottle.updateMatrixWorld(true);
    const foot=bottle.localToWorld(v()),lever=bottle.localToWorld(v(.055,.634,0)),now=[lever,foot,...[right,left].map(a=>a.hand.getWorldPosition(v()))];
    assert.ok(right.hand.localToWorld(v(0,-.071,-.021)).distanceTo(lever)<.004,`the right hand at ${age}`);
    if(blow?.both>.98)away=Math.max(away,left.hand.localToWorld(v(0,-.075,-.016)).distanceTo(bottle.localToWorld(v(.145,.42,.05))));
    if(last)now.forEach((p,k)=>assert.ok(p.distanceTo(last[k])<[.13,.30,.13,.17][k],`${k} jumps ${p.distanceTo(last[k]).toFixed(3)} at ${age}`));
    top=Math.max(top,foot.y-DECK_Y);if(age===Infinity)at.rest=[foot.clone(),legs.map(l=>l.boot.getWorldPosition(v()))];if(Math.abs(age-SWING.hit)<.009)at.hit=[foot.clone(),legs.map(l=>l.boot.getWorldPosition(v()))];
    last=now;
  }
  assert.ok(away<.075,`the left hand is ${(1000*away).toFixed(0)} mm off the tank`);
  assert.ok(top>2.05,`its foot goes up to ${top.toFixed(2)} m`);
  assert.ok(at.hit[0].x>1.05&&at.hit[0].y-DECK_Y>.8&&at.hit[0].y-DECK_Y<1.5,`it lands ${at.hit[0].x.toFixed(2)} m before him, ${(at.hit[0].y-DECK_Y).toFixed(2)} m up`);
  const step=Math.max(...at.hit[1].map((p,k)=>p.x-at.rest[1][k].x));assert.ok(step>.18,`he steps in by ${step.toFixed(2)} m`);
});
