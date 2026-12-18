import test from 'node:test';
import assert from 'node:assert/strict';
import {CabinSoundEvents} from '../src/obs/sound-events.js';
import {CURTIS_CAT,LUCY_REFUGE} from '../src/obs/curtis-cat-encounter.js';
import {createCabin} from '../scripts/motion-soak.mjs';
import {CurtisIncident,miloNearCurtis,CabinFight,MEET_X,CONTROL_AT,incidentFrame,MAX_HP,FALL_SECONDS} from '../src/obs/curtis-incident.js';

test('a passing Milo triggers the film only after Lucy has turned to Curtis',async()=>{
  for(const seed of [80,135]){
    const c=createCabin({seed});
    try{
      const event=new CurtisIncident({...c,prepare:async()=>{}});
      c.incident=event;
      let matched=false;
      while(!event.active&&c.elapsed<1200){
        const e=c.cat.curtisEncounter;
        if(e.phase==='notice'&&!e.story&&!c.cat.motion.turn){
          assert.equal(event.gathering,false);
          assert.ok(miloNearCurtis(c.actor,c.brain,c.curtis));
          matched=true;
        }
        c.step();
        if(!matched)assert.ok(!event.walking&&!event.gathering&&!event.loading);
        if(event.loading&&!event.ready)await Promise.resolve();
      }
      assert.ok(matched);
      assert.ok(event.active,'meet on seed '+seed+' at '+c.elapsed+' '+c.cat.curtisEncounter.phase+' '+c.brain.state+' '+c.actor.x);
      assert.equal(c.curtis.visits,2);assert.equal(c.actor.floor,c.cat.motion.floor);
      assert.ok(Math.abs((c.actor.x-700)*.022-MEET_X)<.01);
      assert.equal(c.cat.curtisEncounter.phase,'notice');
      const sounds=[],cries=[];
      const audio=new CabinSoundEvents({play(id,options){cries.push({id,options,shot:incidentFrame(event.time).shot,phase:c.cat.curtisEncounter.phase});}});
      for(let i=0;i<CONTROL_AT*60+2;i++){
        event.tick(1/60,{},id=>sounds.push(id));
        audio.startledCat(c.cat);
        if(i===380)assert.equal(c.cat.curtisEncounter.phase,'flee');
      }
      assert.ok(event.fight);assert.ok(c.cat.motion.x<500);
      const {x,y,z}=c.droid.position;
      assert.deepEqual(event.fight.guard,{x,y,z});
      assert.notEqual(event.guard,c.droid.position);
      assert.equal(cries.length,1);
      assert.equal(cries[0].id,'catChirp');assert.equal(cries[0].phase,'flee');
      assert.equal(cries[0].shot,'cat');assert.equal(cries[0].options.position,null);
      assert.deepEqual(sounds,['pain','change','lunge','pickup']);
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
      assert.equal(cries.length,1);
      event.fight=new CabinFight();
      for(let i=0;i<12*60;i++)event.tick(1/60,{},()=>{});
      assert.equal(escape.phase,'hide');assert.equal(motion.z,LUCY_REFUGE.z);
    }finally{c.dispose();}
  }
});
test('backpedal preserves facing, a forward hit interrupts a pounce once, a miss does not',()=>{
  const f=new CabinFight(),advance=(n,input)=>{for(let i=0;i<n;i++)f.update(1/60,input);};
  advance(10,{left:true,shift:true});assert.equal(f.facing,1);assert.ok(f.miloX<.3);
  advance(10,{left:true});assert.equal(f.facing,-1);
  f.curtisX=f.miloX+2.36;f.update(1/60,{attack:true});advance(40,{});assert.equal(f.hits,0);
  f.update(1/60,{shift:true,attack:true});advance(20,{});assert.equal(f.hits,1);assert.ok(f.stun>0);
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

test('a missed meeting ends quietly and a later visit gets a fresh proximity check',async()=>{
  const c=createCabin();
  try{
    const {actor,brain,cat,curtis}=c;
    let loads=0;
    const incident=new CurtisIncident({...c,prepare:async()=>{loads++;}});
    cat.finishBunkWake();brain.openingWake=null;
    actor.floor=1;actor.x=700+9/.022;actor.queue=[];
    Object.assign(cat.motion,{floor:1,x:700+CURTIS_CAT.x/.022,z:2.2,queue:[],turn:null,heading:Math.PI});
    cat.mode='idle';cat.remaining=600;cat.hunger=100;
    const encounter=cat.curtisEncounter;
    function approach(visit){
      curtis.visits=visit;curtis.active=true;curtis.age=0;curtis.steps=[];
      curtis.position={x:CURTIS_CAT.x,y:3.392,z:CURTIS_CAT.z};
      curtis.hold('catEncounter',CURTIS_CAT.wait);
      for(let i=0;i<360;i++){
        cat.update(1/60);
        if(encounter.phase==='notice'&&!cat.motion.turn)return;
      }
      assert.fail('no approach on visit '+visit);
    }
    const before=actor.commandVersion;
    approach(2);incident.gather();
    assert.equal(encounter.calm,true);
    actor.x=700+MEET_X/.022;
    for(let i=0;i<180&&!encounter.completed;i++){
      incident.gather();cat.update(1/60);
      assert.ok(['notice','done'].includes(encounter.phase));
    }
    assert.equal(loads,0);assert.equal(actor.commandVersion,before);
    assert.equal(encounter.completed,true);assert.equal(curtis.step.duration,curtis.age);
    approach(3);incident.gather();await Promise.resolve();
    assert.equal(loads,1);assert.equal(incident.gathering,true);
    assert.equal(encounter.story,incident);assert.equal(encounter.calm,false);
  }finally{c.dispose();}
});
