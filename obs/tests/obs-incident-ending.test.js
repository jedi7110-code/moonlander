import test from 'node:test';
import assert from 'node:assert/strict';
import {CabinFight,CREATURE} from '../src/obs/curtis-incident.js';
import {transportFrame,disposalFrame,IncidentEnding,resumeCabin,FEED_END,DISPOSAL_END} from '../src/obs/incident-ending.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {CrewMotion} from '../src/obs/state.js';
import {AirlockPassage} from '../src/obs/airlock.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {FLOORS,EVA_PASSAGE} from '../src/obs/layout.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import * as THREE from 'three';
import {feedingFrame,BITES,liftPose} from '../src/obs/incident-feeding.js';
import {incidentAudio} from '../src/obs/incident-audio.js';
import {EVA_BAY} from '../src/obs/eva.js';

test('one continuous push through both doors, then Milo leaves the load in the chamber',()=>{
  let last=5.8,parked=false;
  for(let i=9*120;i<=23*120;i++){
    const t=i/120,{cartX,miloX,grip}=transportFrame(t);
    const {inner,transfer}=disposalFrame(t);
    assert.ok(cartX>=last-1e-8&&cartX-last<.02,'cart reversed or jumped at '+t);
    if(cartX>=15.49-1e-8)parked=true;
    if(!parked)assert.ok(Math.abs(cartX-miloX-1.14)<1e-6);
    if(t>10&&t<15.7)assert.ok(cartX>last,'cart stopped at '+t);
    if(t>=16.55)assert.ok(parked&&Math.abs(cartX-15.49)<1e-8);
    for(const [door,opening] of [[EVA_BAY.innerX,inner],[EVA_BAY.hatchX,transfer]]){
      if(Math.abs(cartX-door)<.88||Math.abs(miloX-door)<.46)assert.equal(opening,1,'door at '+t);
    }
    if(t>=19.04)assert.ok(grip===0&&miloX<EVA_BAY.hatchX-1);
    last=cartX;
  }
});

test('Curtis lifts Milo before the first bite and draws him in head first in four stages',()=>{
  assert.equal(feedingFrame(2.51).lift,0);
  assert.equal(feedingFrame(4.75).lift,1);
  let distance=0;
  for(const t of BITES){
    const pose=feedingFrame(t);
    assert.ok(pose.angle<Math.PI/2&&pose.bite>.99&&pose.open>.99);
    assert.ok(Math.abs(feedingFrame(t-.25).swallowed-distance)<1e-6);
    const next=feedingFrame(t+.7).swallowed;
    assert.ok(next>distance+.4);
    distance=next;
  }
  assert.ok(distance>2);
  assert.equal(feedingFrame(FEED_END).grip,0);
});

test('Curtis always uses the recorded reel, even when playback is unavailable',()=>{
  const calls=[];
  const sound=incidentAudio({audible:true,loadDeferred(){},play:(id,options)=>{calls.push({id,...options});}});
  for(const kind of ['pain','change','snarl','flinch','fall','growl'])sound.play(kind);
  assert.equal(calls.length,6);
  assert.ok(calls.every(c=>c.id==='incidentVoices'));
  assert.equal(calls.at(-1).offset,7.85);
  assert.equal(calls.at(-1).rate,.69);
});

test('feeding bends the knees before foot placement and clears the overhead plate throughout each bite',()=>{
  const head=new THREE.Group(),body=new THREE.Group();
  body.add(head);head.scale.setScalar(.055);head.userData.faceForward=.02;
  for(let i=0;i<=FEED_END*60;i++){
    const pose=feedingFrame(i/60),gait={hip:0,bob:0,lean:0,headYaw:0,headPitch:0,forward:0};
    liftPose(gait,pose);
    body.position.y=-.36+gait.bob;
    head.position.set(0,1.25+.38*pose.high,0);
    head.rotation.set(gait.headPitch+.15*Math.sin(i/10),0,-.05);
    const before=body.position.y;
    gait.constrainPelvis({userData:{body,head}});
    const crown=head.localToWorld(new THREE.Vector3(0,4.69,.02/.055-.12));
    assert.ok(crown.y*CREATURE.height<2.64);
    assert.ok(body.position.y<=before);
    if(!pose.high)assert.equal(body.position.y,before);
  }
});

function battle(win){
  const f=new CabinFight();
  for(let n=0;n<1800&&!f.finished;n++)
    f.update(1/60,{attack:win&&f.gap<2.62,right:!win&&!n});
  assert.ok(f.finished);
  assert.equal(f.result,win?'defeated':'caught');
  return f;
}

test('victory cuts, seals, transfers and ejects three packages without connecting two compartments',()=>{
  for(const fps of [30,60,120]){
    const e=new IncidentEnding(battle(true)),cues=[],shots=new Set();
    const sound={play:id=>cues.push(id)};
    for(let i=0;i<31*fps&&!e.done;i++){
      e.step(1/fps,sound);
      const {shot,inner,transfer,plug,launch}=disposalFrame(e.age);
      shots.add(shot);
      assert.ok([inner,transfer,plug].filter(v=>v>0).length<=1);
      if(launch>0)assert.equal(plug,1);
    }
    assert.equal(e.patrol,null);
    assert.ok(e.done&&Math.abs(e.age-DISPOSAL_END)<.04);
    assert.deepEqual([...shots],['farewell','divide','seal','carry','release','space']);
    assert.deepEqual(cues,['cutter','cutter','pickup','pickup','pickup','hatch','hatch','hatch','hatch','vent','hatch','impact']);
  }
});

test('after consumption the same creature roams all three decks indefinitely and never targets Milo again',()=>{
  for(const floor of [0,1,2])for(const side of [-1,1]){
    const f=battle(false);
    Object.assign(f,{floor,side,curtisX:side*2.41,miloX:0});
    const e=new IncidentEnding(f),p=e.patrol,visited=new Set(),events=[];
    const sound={play:id=>events.push(id),syncPursuit(){}};
    assert.equal(p.curtisX,f.curtisX);
    for(let n=0;n<60*460;n++){
      const x=p.curtisX;
      e.step(1/60,sound);
      if(n===180)assert.ok(p.feeding.grip>.99&&Math.abs(p.curtisX-f.miloX)<.6);
      if(p.age>FEED_END+.02)assert.equal(p.feeding,null);
      if(!p.curtisStairs)visited.add(p.floor);
      assert.ok(Math.abs(p.curtisX-x)<.09);
      assert.equal(p.pounce,0);
    }
    assert.equal(events.filter(c=>c==='bite').length,4);
    assert.ok(events.filter(c=>c==='smash').length<=1);
    assert.ok(events.filter(c=>c==='table').length<=1);
    assert.equal(visited.size,3);
    assert.ok(p.stride>240&&!e.done);
    assert.equal(f.life,0);
  }
});

test('resuming the cabin retires Curtis, releases Lucy and preserves damage to the droid',()=>{
  for(const broken of [false,true]){
    const fight=battle(true),actor=new CrewMotion({floor:1,planned:true}),droid=new DroidRoutine();
    const brain={actStation:'bunk',_toIdle(){this.state='idle';}};
    const view={milo:new THREE.Group(),center:new THREE.Vector3(),targetCenter:new THREE.Vector3(),
      setMode(mode){this.mode=mode;this.targetHeight=4.08;}};
    const {milo}=view;
    Object.assign(milo.userData,{body:new THREE.Group(),head:new THREE.Group(),chest:new THREE.Group(),arms:[],legs:[]});
    milo.position.set(2.83,3.392,1.35);milo.rotation.y=Math.PI/2;
    view.miloPoseBlend=new MiloPoseBlend(milo);
    view.miloPoseBlend.apply(1/60);
    if(broken)fight.brokenAt=1;
    const curtis={active:true,dispose(){this.active=false;}};
    const cat={curtisEncounter:{active:true,finish(){this.active=false;}}};
    const event={fight,actor,brain,droid,curtis,cat,active:true};
    resumeCabin(event,view);
    assert.equal(event.active,false);
    assert.equal(event.fight,null);
    assert.equal(brain.state,'goingTo');assert.equal(brain.actStation,null);
    assert.equal(actor.floor,0);
    assert.equal(actor.y,FLOORS[0].y);
    const last=transportFrame(24.9),start=worldActor(actor);
    assert.ok(Math.abs(start.x-last.miloX)<1e-8&&Math.abs(start.z-last.miloZ)<1e-8);
    assert.equal(actor.viewYaw,Math.PI/2);
    assert.equal(view.milo.rotation.y,actor.viewYaw);
    assert.equal(view.miloPoseBlend.apply(1/60),false);
    assert.equal(milo.userData.body.position.length(),0);
    assert.equal(view.mode,'milo');
    assert.equal(view.center.x,last.miloX);assert.equal(view.center.y,start.y+.9);
    assert.ok(view.center.equals(view.targetCenter)&&view.viewHeight===view.targetHeight);
    const lock=new AirlockPassage();
    let crossed=false;
    for(let i=0;i<1200&&actor.busy;i++){
      const before=worldActor(actor).x;
      lock.update(1/60,actor);actor.update(1/60,actor.waitingForHatch);
      const after=worldActor(actor).x;
      if(!i)assert.ok(actor.turn&&before===after);
      assert.ok(Math.abs(before-after)<.04,'discontinuous return from airlock');
      if(before>=EVA_BAY.innerX&&after<EVA_BAY.innerX){
        assert.equal(lock.opening,1);crossed=true;
      }
    }
    assert.ok(crossed&&!actor.busy);
    assert.equal(brain.state,'idle');
    assert.ok(actor.x<EVA_PASSAGE.x-EVA_PASSAGE.clearance);
    assert.ok(!curtis.active&&curtis.due===Infinity);
    assert.ok(!cat.curtisEncounter.active);
    assert.equal(Boolean(droid.disabled),broken);
    if(broken){droid.update(60);assert.equal(droid.battery,0);assert.equal(droid.time,0);}
  }
});
