import {lines} from '../src/obs/incident-lines.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CabinSoundEvents} from '../src/obs/sound-events.js';
import {CURTIS_CAT,LUCY_REFUGE} from '../src/obs/curtis-cat-encounter.js';
import {createCabin} from '../scripts/motion-soak.mjs';
import {CurtisIncident,miloNearCurtis,CabinFight,WATCH_X,MEET_X,CONTROL_AT,incidentFrame,filmTime,screenTime,ANSWER,MAX_HP,FALL_SECONDS,SWING} from '../src/obs/curtis-incident.js';

test('while Curtis screams the film all but stands still, never goes back, and loses nothing',()=>{
  let last=-1/120,shots=[];
  for(let s=0;s<screenTime(CONTROL_AT)+2;s+=1/120){
    const t=filmTime(s),frame=incidentFrame(t);assert.ok(t>last&&t-last<1/60,`at ${s.toFixed(2)} s`);last=t;
    assert.ok(Math.abs(frame.clock-s)<1e-4,'the screen\'s time is found again');
    assert.ok(frame.agony>=0&&frame.agony<=1&&frame.swell>=0&&frame.swell<=1);
    if(shots.at(-1)?.[0]!==frame.shot)shots.push([frame.shot,s]);
  }
  assert.deepEqual(shots.map(([shot])=>shot),['gather','pain','concern','answer','cat','arm','spread','face','lunge','pickup','ready']);
  assert.ok(ANSWER.to-ANSWER.from>4.9);assert.equal(incidentFrame(filmTime(9)).agony,1);
  assert.ok(Math.abs(filmTime(1)-1)<1e-9);assert.equal(incidentFrame(filmTime(5)).agony,0);assert.equal(incidentFrame(8).agony,1);assert.equal(incidentFrame(8).swell,0);
  // Time to see what becomes of his arm, of the rest of him, and of his face; from the leap on everything has its old pace.
  const lasts=shot=>shots[shots.findIndex(([s])=>s===shot)+1][1]-shots.find(([s])=>s===shot)[1];
  assert.ok(lasts('arm')>4&&lasts('arm')<5,`his arm ${lasts('arm').toFixed(1)} s`);assert.ok(lasts('spread')>3.6&&lasts('face')>1.6);
  assert.ok(Math.abs(screenTime(17)-screenTime(13)-4)<1e-3);
});

test('on first and later visits Milo and Lucy come to seated Curtis before he rises in pain',async()=>{
  // Cover both sides of the first-visit threshold without forcing a preview.
  // (seeds with which Milo is free at that very visit; with one in four he is not, and it comes at the next)
  for(const [seed,visit] of [[4,2],[2,1],[3,2]]){
    const c=createCabin({seed});
    c.curtis.random=()=>{c.curtis.random=c.random;return visit===1?CURTIS_CAT.firstChance-.01:CURTIS_CAT.firstChance;};
    try{
      let loads=0,invited=false,stood=false,retreated=false;
      const event=c.incident=new CurtisIncident({...c,prepare:async()=>{loads++;}});
      while(!event.active&&c.elapsed<1200){
        c.step();
        const e=c.cat.curtisEncounter;
        if(c.curtis.visits<visit)assert.ok(!event.gathering&&!event.loading&&!e.active);
        if(event.gathering&&!invited){
          invited=true;
          assert.equal(c.curtis.step.kind,'relax');
          assert.ok(!event.inviteLucy&&!e.active);
        }
        if(event.gathering&&!event.inviteLucy)assert.ok(!e.active);
        if(c.curtis.step?.kind==='stand'&&event.gathering&&!stood){
          stood=true;
          assert.ok(event.riseAt-event.togetherAt>=1.5);
          assert.equal(e.phase,'notice');assert.equal(e.age,0);
          assert.ok(!c.actor.busy&&c.actor.floor===1&&c.cat.motion.floor===1);
          assert.ok(Math.abs((c.actor.x-700)*.022-WATCH_X)<.01);
          assert.ok(c.curtis.step.painAt<c.curtis.step.duration);
        }
        if(event.retreatGait){
          assert.equal(c.actor.facing,1);
          assert.equal(c.actor.floor,1);
          retreated=true;
        }
        if(event.loading&&!event.ready)await Promise.resolve();
      }
      assert.ok(invited&&stood&&retreated);
      assert.equal(loads,1);
      assert.equal(incidentFrame(0).grip,1);
      assert.ok(event.active,'meet on seed '+seed+' at '+c.elapsed+' '+c.cat.curtisEncounter.phase+' '+c.brain.state+' '+c.actor.x);
      assert.equal(c.curtis.visits,visit);assert.equal(c.actor.floor,c.cat.motion.floor);
      assert.ok(Math.abs((c.actor.x-700)*.022-MEET_X)<.01);
      assert.equal(c.cat.curtisEncounter.phase,'notice');
      const sounds=[],cries=[],shots=[];
      const audio=new CabinSoundEvents({play(id,options){cries.push({id,options,shot:incidentFrame(event.time).shot,phase:c.cat.curtisEncounter.phase});}});
      for(let i=0;i<screenTime(CONTROL_AT)*60+2;i++){
        event.tick(1/60,{},id=>{sounds.push(id);if(/^cat/.test(id))shots.push([incidentFrame(event.time).shot,incidentFrame(event.time).clock]);});
        audio.startledCat(c.cat);
        if(i===Math.round(screenTime(380/60)*60))assert.equal(c.cat.curtisEncounter.phase,'flee');
      }
      assert.ok(event.fight);assert.ok(c.cat.motion.x<500);
      const {x,y,z}=c.droid.position;
      assert.deepEqual(event.fight.guard,{x,y,z});
      assert.notEqual(event.guard,c.droid.position);
      // Lucy cries out twice in her own shot, frightened and then off; nobody calls her, and the cabin adds no third
      assert.equal(cries.length,0);
      assert.ok(!lines.some(([from,to])=>from<shots[1][1]+.8&&to>shots[0][1]),'nobody speaks meanwhile');
      assert.deepEqual(shots.map(([shot])=>shot),['cat','cat']);assert.ok(shots[1][1]-shots[0][1]>.8);
      assert.deepEqual(sounds,['catStartled','catFleeing','change','growl','lunge','pickup']);
      assert.equal(incidentFrame(event.time).phase,2);
      assert.equal(incidentFrame(event.time).miloX,event.fight.miloX);
      const motion=c.cat.motion,escape=c.cat.curtisEncounter;
      assert.equal(motion.onStairs.trip.side,-1);
      assert.equal(motion.onStairs.trip.toFloor,2);
      const stairPosition=motion.onStairs.t;
      event.tick(0,{},()=>{});assert.equal(motion.onStairs.t,stairPosition);
      for(let i=0;i<16*60;i++){
        event.tick(1/60,{left:true},()=>{});
        audio.startledCat(c.cat);
        if(event.fight.floor===2)assert.equal(motion.floor,2);
      }
      assert.equal(escape.phase,'hide');assert.equal(c.cat.mode,'prone');assert.equal(c.cat.modeTime,4);
      assert.equal(motion.floor,LUCY_REFUGE.floor);
      assert.ok(Math.abs((motion.x-700)*.022-LUCY_REFUGE.x)<1e-6);
      assert.equal(motion.z,LUCY_REFUGE.z);
      assert.ok(!motion.busy&&!motion.hidden);
      assert.equal(motion.stairs,c.actor.stairs);
      assert.equal(cries.length,0);
      event.fight=new CabinFight();
      for(let i=0;i<12*60;i++)event.tick(1/60,{},()=>{});
      assert.equal(escape.phase,'hide');assert.equal(motion.z,LUCY_REFUGE.z);
    }finally{c.dispose();}
  }
});
test('Milo can open a gap on either side, then Curtis catches up if he stops',()=>{
  for(const side of [-1,1])for(const fps of [30,60,120]){
    const f=new CabinFight({x:0,y:-10,z:0});
    Object.assign(f,{side,miloX:0,curtisX:side*2.46});
    for(let i=0;i<3*fps;i++){
      const before=f.gap;
      f.update(1/fps,{left:side===1,right:side===-1});
      // (Curtis is on him until he has got up speed)
      assert.ok(f.gap>before||i<fps/4&&f.gap>=before-1e-9,'no catch-up boost');
    }
    assert.ok(f.gap>4.5);
    for(let i=0;i<4*fps;i++)f.update(1/fps);
    assert.ok(f.life<MAX_HP.milo);
    const retreat=new CabinFight({x:0,y:-10,z:0});
    Object.assign(retreat,{side,miloX:0,curtisX:side*2.46});
    for(let i=0;i<2*fps;i++)retreat.update(1/fps,{left:side===1,right:side===-1,shift:true});
    assert.equal(retreat.facing,side);
    assert.ok(retreat.gap>2.8&&retreat.gap<3.5);
  }
});

test('backpedal preserves facing, a forward hit interrupts a pounce once, a miss does not',()=>{
  const f=new CabinFight(),advance=(n,input)=>{for(let i=0;i<n;i++)f.update(1/60,input);};
  advance(10,{left:true,shift:true});assert.equal(f.facing,1);assert.ok(f.miloX<.3);
  advance(10,{left:true});assert.equal(f.facing,-1);
  f.curtisX=f.miloX+2.36;f.update(1/60,{attack:true});advance(Math.ceil(60*SWING.done),{});assert.equal(f.hits,0);
  f.update(1/60,{shift:true,attack:true});advance(Math.floor(60*SWING.hit)-1,{});assert.equal(f.hits,0,'not before it lands');advance(2,{});assert.equal(f.hits,1);assert.ok(f.stun>0);
  const before=f.miloX;f.update(0,{left:true});assert.equal(f.miloX,before);
  advance(310,{left:true});assert.ok(f.stairs);assert.equal(f.result,null);
  const idle=new CabinFight();for(let i=0;i<600;i++)idle.update(1/60);
  assert.equal(idle.life,3);idle.update(1/60,{right:true});
  for(let i=0;i<600;i++)idle.update(1/60);
  assert.equal(idle.result,'caught');
});

test('both health bars follow damage and the defeated actor stays where they fell',()=>{
  for(const defend of [true,false]){
    const fight=new CabinFight(),dt=1/60;
    assert.deepEqual([fight.life,fight.curtisLife],[MAX_HP.milo,MAX_HP.curtis]);
    const cues=[];
    for(let i=0;i<60*30&&!fight.result;i++){
      const gap=fight.curtisX-fight.miloX;
      fight.update(dt,{attack:defend&&gap<2.62,right:!defend&&i===0},id=>cues.push(id));
      assert.equal(fight.curtisLife,MAX_HP.curtis-fight.hits);
      assert.ok(fight.life>=0&&fight.curtisLife>=0);
    }
    assert.equal(fight.result,defend?'defeated':'caught');
    if(defend){
      assert.equal(cues.filter(id=>id==='flinch').length,MAX_HP.curtis-1);
      assert.deepEqual(cues.slice(-2),['impact','fall']);
    }else{
      assert.equal(cues.filter(id=>id==='snarl').length,MAX_HP.milo);
      assert.deepEqual(cues.filter(id=>id!=='snarl'),['hurt','hurt','miloFall']);
    }
    assert.equal(defend?fight.curtisLife:fight.life,0);
    assert.equal(fight.finished,false);
    const anchor=[fight.miloX,fight.curtisX];
    fight.update(0);assert.equal(fight.fall,0);
    for(let i=0;i<100;i++)fight.update(dt,{left:true,attack:true});
    assert.deepEqual([fight.miloX,fight.curtisX],anchor);
    assert.equal(fight.finished,true);assert.equal(fight.fall,FALL_SECONDS);
    const frozen={...fight};fight.update(dt,{right:true,attack:true});
    assert.deepEqual({...fight},frozen);
  }
});

test('the three metre check uses both aisle axes and excludes stairs and other decks',()=>{
  const c=createCabin();
  try{
    const {actor,brain,curtis}=c;
    brain.bunkVisit=null;brain.placeAtBunk();   // (up from his bed)
    actor.floor=1;actor.x=700+2/.022;actor.queue=[];
    curtis.position={x:5,y:3.392,z:.78};
    assert.ok(miloNearCurtis(actor,brain,curtis));
    curtis.position.z=1.52;
    assert.ok(!miloNearCurtis(actor,brain,curtis));
    curtis.position.x=4.1;
    assert.ok(miloNearCurtis(actor,brain,curtis));
    actor.queue=[{type:'stairs',entered:true}];
    assert.ok(!miloNearCurtis(actor,brain,curtis));
    actor.queue=[];actor.floor=2;
    assert.ok(!miloNearCurtis(actor,brain,curtis));
  }finally{c.dispose();}
});

test('an uneventful visit leaves everyone alone and the next can invite them',async()=>{
  const c=createCabin();
  try{
    let loads=0;
    const event=new CurtisIncident({...c,prepare:async()=>{loads++;}});
    const {actor,curtis,cat}=c;
    const sit=incident=>{
      curtis.steps=[];curtis.beginVisit({incident});
      curtis.steps.splice(0,curtis.steps.findIndex(s=>s.kind==='relax'));
      curtis.position={...curtis.step.from};curtis.age=2;
      event.gather();
    };
    const version=actor.commandVersion;
    sit(false);
    assert.equal(loads,0);assert.equal(actor.commandVersion,version);
    assert.ok(!event.gathering&&!cat.curtisEncounter.active);
    sit(true);await Promise.resolve();
    assert.equal(loads,1);assert.equal(event.gathering,true);
    assert.equal(cat.curtisEncounter.story,event);
    curtis.time+=CURTIS_CAT.wait;event.gather();
    assert.ok(!event.gathering&&!event.walking&&!cat.curtisEncounter.story);
    event.gather();assert.ok(!event.gathering);
  }finally{c.dispose();}
});

test('he gets up speed and stops as a man does, whichever way he is sent, and is as fast as before',()=>{
  for(const fps of [30,60,120]){
    const f=new CabinFight({x:0,y:-10,z:0}),far=()=>{f.curtisX=f.miloX+6*f.side;f.cooldown=9;};f.miloX=0;
    let last=0,most=0;
    for(const [seconds,input]of [[1,{right:true}],[.6,{}],[1,{left:true}],[.5,{right:true}],[1,{left:true,shift:true}],[.5,{}]]){
      for(let i=0;i<seconds*fps;i++){far();const x=f.miloX;f.update(1/fps,input);const v=(f.miloX-x)*fps;assert.ok(Math.abs(v-last)<=15.1/fps+1e-6,`from ${last.toFixed(2)} to ${v.toFixed(2)} m/s in a frame`);most=Math.max(most,Math.abs(v));last=v;}
      if(!input.left&&!input.right)assert.equal(last,0,'he stands');
    }
    assert.ok(Math.abs(most-2.58)<1e-6);
  }
});
