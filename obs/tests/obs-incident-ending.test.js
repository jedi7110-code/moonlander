import test from 'node:test';
import assert from 'node:assert/strict';
import {CabinFight} from '../src/obs/curtis-incident.js';
import {transportFrame,disposalFrame,IncidentEnding,resumeCabin,FEED_END,DISPOSAL_END,SHOTS,LOADED,LOCKED} from '../src/obs/incident-ending.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {CrewMotion} from '../src/obs/state.js';
import {AirlockPassage} from '../src/obs/airlock.js';
import {worldActor} from '../src/obs/curtis-traffic.js';
import {FLOORS,EVA_PASSAGE} from '../src/obs/layout.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import * as THREE from 'three';
import {feedingFrame,BITES} from '../src/obs/incident-feeding.js';
import {incidentAudio} from '../src/obs/incident-audio.js';
import {EVA_BAY} from '../src/obs/eva.js';
import {MOURNING,OVER_HIM,subtitles} from '../src/obs/incident-lines.js';
import {MILO_VOICE} from '../src/obs/milo-voice.js';
import {mournAt,SET_DOWN} from '../src/obs/incident-mourning.js';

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
  for(const kind of ['lunge','change','snarl','flinch','fall','growl'])sound.play(kind);
  assert.equal(calls.length,6);
  assert.ok(calls.every(c=>c.id==='incidentVoices'));
  assert.equal(calls.at(-1).offset,7.85);
  assert.equal(calls.at(-1).rate,.69);
});

function battle(win){
  const f=new CabinFight();
  for(let n=0;n<1800&&!f.finished;n++)
    f.update(1/60,{attack:win&&f.gap<2.62,right:!win&&!n});
  assert.ok(f.finished);
  assert.equal(f.result,win?'defeated':'caught');
  return f;
}

test('victory loads, transfers and ejects three capsules without connecting two compartments',()=>{
  for(const fps of [30,60,120]){
    const e=new IncidentEnding(battle(true)),cues=[],shots=new Set();
    const sound={play:id=>cues.push(id)};
    assert.equal(e.age,-MOURNING,'first he speaks to him');
    for(let i=0;i<(DISPOSAL_END+2+MOURNING)*fps&&!e.done;i++){
      e.step(1/fps,sound);
      const {shot,inner,transfer,plug,launch,above}=disposalFrame(e.age);
      shots.add(shot);
      if(e.age>LOADED[2][1])assert.ok(above.every(h=>h===0),'all three stand on the trolley before it moves');
      assert.ok([inner,transfer,plug].filter(v=>v>0).length<=1);
      if(launch>0)assert.equal(plug,1);
    }
    assert.equal(e.patrol,null);
    assert.ok(e.done&&Math.abs(e.age-DISPOSAL_END)<.04);
    assert.deepEqual([...shots],SHOTS.map(([,shot])=>shot));
    assert.deepEqual(cues,['pickup','load','lock','load','lock','hatch','hatch','hatch','hatch','vent'],'and nothing is heard once the air is out');
  }
});

test('over Curtis he speaks with silences between, he looks at him as he says what he must do, and nothing in it jumps',()=>{
  const his=Object.keys(OVER_HIM).map(id=>subtitles.find(line=>line[5]===id));
  his.forEach((line,i)=>{assert.ok(Math.abs(line[0]+MOURNING-OVER_HIM[line[5]])<1e-9);
    if(!his[i+1])return;const quiet=his[i+1][0]-line[0]-MILO_VOICE[line[5]].seconds;assert.ok(quiet>1.5&&quiet<3,`${line[4]}: ${quiet.toFixed(2)} s of silence after it`);});
  // (the last of it is said, and can be read, before the picture goes dark for what follows from it)
  const done=his.at(-1)[0]+MILO_VOICE.fit.seconds,dark=t=>disposalFrame(t).black;
  assert.ok(dark(done+.4)===0&&dark(his.at(-1)[1])===0&&dark(done+1)===1,`he has done at ${done.toFixed(2)}`);
  const at=s=>mournAt(s-MOURNING);
  // he bends down with his name on his lips, sets the extinguisher on the deck, lets go of it, and straightens up as he asks him why
  assert.ok(at(OVER_HIM.name+MILO_VOICE.name.seconds).bend>.1&&at(SET_DOWN-.01).loose===0&&at(SET_DOWN).down===1&&at(SET_DOWN).bend===1);
  assert.ok(at(OVER_HIM.why).loose===1&&at(OVER_HIM.why).bend>.1&&at(OVER_HIM.why+MILO_VOICE.why.seconds).bend===0&&at(MOURNING).down===1);
  assert.equal(at(OVER_HIM.infected).up,1);
  assert.ok(at(OVER_HIM.infected+MILO_VOICE.infected.seconds).shut<.1,'he shuts his eyes only after the last word');
  assert.ok(at(OVER_HIM.leave).shut===0&&at(OVER_HIM.leave).look>.95,'he looks at him again when he says he cannot leave him');
  for(const id of ['out','fit'])assert.ok(at(OVER_HIM[id]).look===1&&at(OVER_HIM[id]+2.8).look===1,'and goes on looking at him');
  // the picture changes between his words, never in the middle of one
  const shot=t=>disposalFrame(t).shot,during=(id,t=0)=>shot(OVER_HIM[id]-MOURNING+t);
  assert.deepEqual(['name','why','infected','leave','out','fit'].map(id=>during(id)),['over','over','face','face','below','above']);
  for(const id of ['name','why','infected','leave','out','fit'])assert.equal(during(id,MILO_VOICE[id].seconds),during(id),id);
  assert.equal(during('moon',1.9),'over','"that thing on the Moon"');assert.equal(during('moon',2.5),'claw','"the wound it gave him"');
  let last=at(0);assert.ok(['low','down','loose','bend','near','worry','look','shut','up'].every(key=>last[key]===0),'it takes up the fight where that ended');
  for(let s=1/60;s<MOURNING+3;s+=1/60){const now=at(s);for(const key in now)assert.ok(Number.isFinite(now[key])&&Math.abs(now[key]-last[key])<.075,`${key} at ${s.toFixed(2)}`);last=now;}
});

test('each capsule is let down slowly, drops the last two centimetres and is locked after that; he begs his pardon when they are gone',()=>{
  for(const i of [1,2]){
    const [from,to]=LOADED[i],height=t=>disposalFrame(t).above[i];
    assert.ok(height(from)>.4&&height(to)===0&&LOCKED[i]>to+.3);assert.ok(Math.abs(height(to-.1)-.020)<1e-9);
    let last=height(from);for(let t=from;t<=to+.1;t+=1/120){const now=height(t);assert.ok(now<=last+1e-9&&last-now<.012,`${i} at ${t.toFixed(2)}`);last=now;}
  }
  assert.ok(LOCKED[2]<SHOTS.find(([,shot])=>shot==='reveal')[0],'the last lamp is on before he sets off');
  const sorry=subtitles.find(line=>line[5]==='sorry'),first=sorry[0]+sorry[6];
  assert.equal(disposalFrame(first).shot,'window');assert.equal(disposalFrame(first+MILO_VOICE.sorry.seconds).shot,'window');assert.ok(disposalFrame(first).launch>2);
  assert.ok(SHOTS.every(([from],i)=>!i||from>SHOTS[i-1][0]));assert.equal(disposalFrame(DISPOSAL_END).black,1);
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
      // (he faces away from the way in and comes round with his first steps)
      if(!i)assert.ok(actor.gait&&Math.abs(Math.abs(actor.walkPose.turned.body)-Math.PI)<.01&&Math.abs(before-after)<1e-3);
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
