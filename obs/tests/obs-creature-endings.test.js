import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group,MeshStandardMaterial,Vector3} from 'three';
import {loadActor,surface} from './creature-rig.js';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {separateCurtis,CUTS} from '../src/obs/incident-cut.js';
import {feedingFrame,feedingRig,BITES} from '../src/obs/incident-feeding.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {CabinFight,incidentFrame,CONTROL_AT,DECK_Y,FALL_SECONDS} from '../src/obs/curtis-incident.js';
import {fallShift} from '../src/obs/incident-path.js';
import {CABIN_AISLE} from '../src/obs/layout.js';

const frame=incidentFrame(CONTROL_AT),gait=()=>pursuitGait(frame,CONTROL_AT);

test('two cuts divide the fallen body into three solid parts that move clear of each other',async()=>{
  for(const side of [-1,1]){
    const actor=await loadActor(),carrier=new Group(),scene=new Group();
    carrier.add(actor.group);scene.add(carrier);
    carrier.position.set(4*side,DECK_Y,1.4);carrier.rotation.y=-side*Math.PI/2;
    actor.pose(0,{gait:gait(),acts:{fall:FALL_SECONDS,toward:side}});
    const cut=separateCurtis(scene,carrier,side,actor.creature.body),parts=scene.children.filter(o=>o!==carrier);
    assert.equal(parts.length,3);
    const points=surface(actor,{step:23}).map(p=>p.applyMatrix4(carrier.matrixWorld)),count=[0,0,0];
    const planes=parts.map(part=>part.children.find(o=>o.isSkinnedMesh).material.clippingPlanes);
    for(const p of points){
      const inside=planes.map(list=>list.every(plane=>plane.distanceToPoint(p)>=0));
      assert.equal(inside.filter(Boolean).length,1);count[inside.indexOf(true)]++;
    }
    // Head and hands, chest, hips and legs: none is a sliver.
    assert.ok(count.every(n=>n>points.length*.08),count.join(' '));
    // Each part shows flesh inside its hide.
    for(const part of parts)assert.ok(part.children.some(o=>o.isSkinnedMesh&&o.material.side===1));
    cut.update(9);
    const [head,trunk,legs]=parts.map(part=>part.position.x*-side);
    assert.ok(head>.15&&Math.abs(trunk)<1e-6&&legs<-.15);
    cut.dispose();
    assert.equal(CUTS.length,2);
  }
});

test('only the swallowed part of Milo is hidden, and he gets his own materials back',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  for(const side of [-1,1]){
    const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),skin=milo.userData.bodySkin,own=skin.material;
    const actor=await loadActor(),carrier=new Group(),feed=feedingRig(milo);
    carrier.add(actor.group);carrier.position.set(1.96*side,DECK_Y,1.4);carrier.rotation.y=-side*Math.PI/2;carrier.updateMatrixWorld(true);
    const pose=age=>{
      milo.position.set(0,DECK_Y+.2,1.4);milo.rotation.set(-Math.PI/2,0,side*Math.PI/2);milo.updateMatrixWorld(true);
      const fight={age,side,y:DECK_Y,feeding:feedingFrame(age)};
      actor.pose(age,{gait:gait(),acts:{feed:fight.feeding},adjust:(who,p)=>feed(who,p,fight,1.4)});carrier.updateMatrixWorld(true);
    };
    pose(3);assert.equal(skin.material,own);
    for(const age of BITES){
      pose(age);assert.notEqual(skin.material,own);
      const lips=actor.creature.group.localToWorld(actor.mouth().at),plane=skin.material.clippingPlanes[0];
      assert.ok(Math.abs(plane.distanceToPoint(new Vector3(lips.x,lips.y,1.4)))<.12,'he vanishes away from the lips');
      const hands=['R_wrist','L_wrist'].map(n=>actor.creature.group.localToWorld(actor.creature.P[n].clone()));
      assert.ok(hands.every(h=>h.y>DECK_Y+.5)&&Math.abs(hands[0].z-hands[1].z)>.2,'the hands do not hold him');
    }
    pose(10.2);assert.equal(skin.material,own);assert.equal(milo.visible,false);
  }
});

test('wherever he is beaten, he ends up on the deck with his left arm out ahead, clear of the open edge',async()=>{
  const actor=await loadActor();
  let narrowest=9;
  for(const floor of [0,1,2])for(const side of [-1,1])for(let x=-11.5;x<=11.5;x+=1.15){
    const f=new CabinFight();Object.assign(f,{floor,side,curtisX:x,miloX:x-side*2.4});
    const lane=Math.min(2,f.curtisZ),room=CABIN_AISLE.deckFront-lane;
    if(room>narrowest-.01&&x>-11.5)continue;
    narrowest=Math.min(room,narrowest);actor.last=1e9;
    actor.pose(CONTROL_AT+1,{gait:pursuitGait(frame,CONTROL_AT+1,f),acts:{fall:FALL_SECONDS,toward:side,aside:-side*fallShift(lane)}});
    const points=surface(actor,{step:2}),front=points.reduce((z,p)=>Math.max(z,side*p.x),-9);
    assert.ok(front<room,'he hangs '+(100*(front-room)).toFixed(0)+' cm over the edge on deck '+floor+' at '+x.toFixed(1));
    const {R_wrist,L_wrist,head}=actor.creature.P;
    assert.ok(L_wrist.z>head.z+.6&&L_wrist.y<.15,'the left arm is not out ahead');
    assert.ok(R_wrist.z<head.z&&R_wrist.y<.2);
  }
  assert.ok(narrowest<.6,'the narrow passages were not tried');
});
