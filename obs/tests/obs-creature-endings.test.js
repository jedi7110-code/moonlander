import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group,MeshStandardMaterial,Vector3} from 'three';
import {loadActor,surface} from './creature-rig.js';
import {depths} from './support/creature-depths.js';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {separateCurtis,CUTS} from '../src/obs/incident-cut.js';
import {feedingFrame,feedingRig,BITES} from '../src/obs/incident-feeding.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {CabinFight,incidentFrame,CONTROL_AT,DECK_Y,FALL_SECONDS,MAX_HP} from '../src/obs/curtis-incident.js';
import {FALLEN,WRECK,fallPlace,shoved} from '../src/obs/incident-path.js';
import {LOUNGE_TABLE,GYM} from '../src/obs/layout.js';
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

test('beaten, he falls together where he stands: elbows by his ribs, hands beside his face, no part of him in another or in the deck',async()=>{
  const actor=await loadActor();
  for(const narrow of [0,.5,1])for(const toward of [-1,1]){
    actor.last=1e9;for(let t=0;t<=FALL_SECONDS+.05;t+=1/30){
      actor.pose(CONTROL_AT+t,{gait:pursuitGait(frame,CONTROL_AT+t),acts:{fall:Math.min(FALL_SECONDS,t),toward,narrow}});
      // on the way down as well
      if(narrow!==.5&&Math.round(t*30)%4===0){const low=Math.min(...surface(actor,{step:3}).map(p=>p.y));assert.ok(low>-.035,`${(low*100).toFixed(1)} cm in the deck at ${t.toFixed(2)} s`);}
    }
    const {deep,points}=depths(actor),{R_wrist,L_wrist,L_elbow,head}=actor.creature.P,xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    for(const [where,d]of Object.entries(deep))assert.ok(d<.012,`${where} by ${(d*1000).toFixed()} mm (narrow ${narrow}, toward ${toward})`);
    assert.ok(Math.min(...points.map(p=>p.y))>-.025);
    for(const wrist of [R_wrist,L_wrist])assert.ok(wrist.z<head.z+.32&&wrist.y<.2,'a hand is flung out ahead');
    assert.ok(L_elbow.y<.60,'an elbow props him up');
    // as far as incident-path.js takes him to reach
    const k=Math.round(narrow*10);assert.ok(Math.max(...xs)<=FALLEN.left[k]+.005&&-Math.min(...xs)<=FALLEN.right[k]+.005,`${Math.max(...xs).toFixed(2)} ${Math.min(...xs).toFixed(2)}`);
    assert.ok(Math.max(...zs)<=FALLEN.ahead&&-Math.min(...zs)<=FALLEN.behind,`${Math.max(...zs).toFixed(2)} ${Math.min(...zs).toFixed(2)}`);
  }
});
test('wherever he is beaten he lies clear of the open edge and of all that stands at the back; the lounge table goes down under him',()=>{
  const world=x=>(x-700)*.022,stands=[[],[[-5.54,-2.83,.49],[5.24,9.57,.30]],[[world(GYM.x)-.66,world(GYM.x)+1.22,.78],[7.885,10.155,.74]]];let tables=0;
  for(const floor of [1,2])for(const side of [-1,1])for(let x=-11.5;x<=11.5;x+=.115){
    const f=new CabinFight();Object.assign(f,{floor,side,curtisX:x,miloX:x-side*2.4});
    const lane=Math.min(2,f.curtisZ),place=fallPlace(floor,x,side,lane),z=lane-place.shift;
    assert.ok(place.front<=CABIN_AISLE.deckFront&&Math.abs(place.front-place.back-FALLEN.right[Math.round(place.narrow*10)]-FALLEN.left[Math.round(place.narrow*10)])<1e-9);
    assert.ok(place.back<z&&z<place.front&&Math.abs(place.shift)<.65,`moved by ${place.shift.toFixed(2)} m`);
    for(const [l,r,front]of stands[floor])if(place.from<r&&place.to>l)assert.ok(place.back>=front,`in what stands on deck ${floor} at ${x.toFixed(1)}`);
    if(place.onTable){tables++;assert.equal(floor,1);}
  }
  assert.ok(tables>10);
  // Never into Milo: struck from close by he is thrown back.
  for(const gap of [1.96,2.2,2.46,2.66,4]){const {recoil}=fallPlace(1,0,1,1.52,gap);assert.ok(gap+recoil>=FALLEN.ahead+.28&&recoil<=.75);assert.ok(gap<2.5||recoil<1e-9);}
  // he falls: the table breaks, once, with its sound
  const f=new CabinFight(),heard=[];Object.assign(f,{floor:1,side:1,curtisX:LOUNGE_TABLE.x+.3,miloX:LOUNGE_TABLE.x-2.1,hits:MAX_HP.curtis,result:'defeated'});assert.ok(f.down);
  for(let i=0;i<120;i++)f.update(1/60,{},id=>heard.push(id));assert.deepEqual(heard.filter(id=>id==='table'),['table']);assert.ok(f.tableAge>.5&&f.finished);
  const free=new CabinFight();Object.assign(free,{floor:1,side:1,curtisX:1,miloX:-1.4,hits:MAX_HP.curtis,result:'defeated'});for(let i=0;i<120;i++)free.update(1/60,{},()=>{});assert.equal(free.tableBrokenAt,Infinity);
  assert.ok(WRECK.front<LOUNGE_TABLE.z+LOUNGE_TABLE.depth/2);
});
test('the wrecked robot goes skidding out from under him, and not into Milo',()=>{
  const place=fallPlace(1,0,1,1.52);
  for(let x=-2.6;x<=2.6;x+=.1){const way=shoved(place,x,1.13,.62,-2.4),at=x+way;assert.ok(at+.62<=place.from+1e-9||at-.62>=place.to-1e-9,`still under him from ${x.toFixed(1)}`);assert.ok(!way||Math.abs(at+2.4)>.9);}
  assert.equal(shoved(place,9,1.13,.62,-2.4),0);assert.equal(shoved(place,0,-1.5,.62,-2.4),0);
});
