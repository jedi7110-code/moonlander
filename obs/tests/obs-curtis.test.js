import test from 'node:test';
import assert from 'node:assert/strict';
import {CurtisRoutine,CURTIS,CURTIS_TIMING,CURTIS_WALK_SPEED} from '../src/obs/curtis-routine.js';
import {CrewMotion,Supplies,advanceCabinTraffic} from '../src/obs/state.js';
import {DroidRoutine} from '../src/obs/droid-routine.js';
import fs from 'node:fs';

test('Curtis walks at Milo\'s normal speed without speeding up ladder transfers',()=>{
  for(const tickSeconds of [1/30,1/60,.05]){
    const actor=new CrewMotion({floor:1,x:700+3/.022});actor.goTo({floor:1,x:700+10/.022});
    const curtis=new CurtisRoutine();curtis.active=true;curtis.position={x:3,y:3.392,z:.78};curtis.walk(10,3.392,.78);
    assert.equal(CURTIS_WALK_SPEED,actor.walkSpeed*.022);
    assert.equal(curtis.step.duration,7/CURTIS_WALK_SPEED);
    for(let frame=0;frame<3/tickSeconds;frame++){actor.update(tickSeconds);curtis.update(tickSeconds);}
    assert.ok(Math.abs(curtis.position.x-(actor.x-700)*.022)<1e-8);
    curtis.steps=[];curtis.climbTo(0);assert.equal(curtis.step.duration,3.392/.46+2.4);
  }
});

test('Curtis loads once, as soon as the lights are on, waits for his model, and pauses with simulation time',async()=>{
  let calls=0,release;
  const c=new CurtisRoutine({random:()=>0,prepare:()=>{calls++;return new Promise(resolve=>release=resolve);}});
  c.update(0);await Promise.resolve();assert.equal(calls,0);assert.equal(c.active,false);
  c.update(1/60);await Promise.resolve();assert.equal(calls,1);
  c.update(100);assert.equal(c.active,false);assert.equal(calls,1);
  release();await new Promise(resolve=>setImmediate(resolve));
  c.update(1/60);assert.equal(c.active,true);assert.equal(c.step.kind,'climb');
  const before=JSON.stringify({position:c.position,age:c.age,time:c.time});
  c.update(0);assert.equal(JSON.stringify({position:c.position,age:c.age,time:c.time}),before);
});

test('Curtis first comes down 5 to 10 s after Milo has got out of bed, however long that takes',()=>{
  assert.deepEqual(CURTIS_TIMING.first,[5,10]);
  for(const [roll,wait] of [[0,5],[.5,7.5],[.9999,10]])for(const asleep of [0,3,16.5,90]){
    const c=new CurtisRoutine({random:()=>roll}),brain={openingWake:{}};c.ready=true;
    let time=0;for(;time<asleep;time+=1/60){c.update(1/60,{brain});assert.equal(c.active,false,'not while he is in bed');}
    brain.openingWake=null;let after=0;while(!c.active&&after<20){c.update(1/60,{brain});after+=1/60;}
    assert.ok(Math.abs(after-wait)<.05,`${after.toFixed(2)} s after he is up, not ${wait}`);
  }
  // later visits do not wait for anything of the opening
  const c=new CurtisRoutine({random:()=>0});c.ready=true;c.visits=1;c.due=2;for(let i=0;i<125;i++)c.update(1/60,{brain:{openingWake:{}}});assert.equal(c.active,true);
});

test('a visit descends, visits all four activities through the room portal, leaves, and returns later',()=>{
  for(const random of [()=>0,()=>.99]){
    const c=new CurtisRoutine({random,firstDelay:0});c.ready=true;
    const activities=new Set(),positions=[];
    for(let i=0;i<60000;i++){
      c.update(1/60);
      assert.ok(Object.values(c.position).every(Number.isFinite));assert.ok(Number.isFinite(c.walkDistance));
      if(c.step){activities.add(c.step.kind);positions.push({...c.position});}
      if(c.visits===1&&!c.active)break;
    }
    assert.equal(c.visits,1);assert.equal(c.active,false);assert.equal(c.ladderClaim,false);
    for(const a of ['climb','relax','coffee','work','window'])assert.ok(activities.has(a),a);
    assert.equal(activities.has('brew'),false);
    assert.ok(positions.some(p=>p.x===CURTIS.roomX&&p.z<-4));
    assert.equal(c.position.y,CURTIS.top);
    const until=c.due-c.time;assert.ok(until>=180-1e-9&&until<=360+1e-9);
    c.update(until-.01);assert.equal(c.active,false);c.update(.02);assert.equal(c.visits,2);
  }
});

test('Curtis waits for an occupied ladder and reserves it through his landing',()=>{
  const c=new CurtisRoutine({firstDelay:0});c.ready=true;
  const actor=new CrewMotion({floor:0,x:700});actor.goTo({floor:1,x:900});
  c.update(.1,{actor});assert.equal(c.waiting,true);assert.equal(c.ladderClaim,false);
  const droid={ladderClaim:true,ladderPath:{from:6.784,to:3.392}};
  c.update(.1,{droid});assert.equal(c.waiting,true);
  c.update(.1);assert.equal(c.ladderClaim,true);
  const passer=new CrewMotion({floor:1,x:760});passer.goTo({floor:1,x:600});
  assert.equal(c.blocksCrew(passer),true);
  passer.waitingForVisitor=true;
  const x=passer.x;advanceCabinTraffic(passer,{motion:{blocksCrew:()=>false},update(){}},.1);
  assert.equal(passer.x,x);
  for(let i=0;i<6000&&c.step.kind==='climb';i++)c.update(1/60);
  assert.equal(c.ladderClaim,true);
  for(let i=0;i<6000&&c.ladderClaim;i++)c.update(1/60);
  assert.equal(c.ladderClaim,false);assert.ok(Math.abs(c.position.x)>1.5);
});

test('droid does not take a shaft reserved by the visitor',()=>{
  const d=new DroidRoutine({care:new Supplies()});d.job='laundry';d.visitor={ladderClaim:true,ladderPath:{from:13.4,to:3.392}};
  d.steps=[{kind:'walk',ladderEntry:true,ladderPath:{from:6.784,to:3.392},duration:2}];
  d.update(.1);assert.equal(d.waiting,true);assert.equal(d.age,0);assert.equal(d.ladderClaim,false);
});

test('failed loading retries later, and disposing during a load cannot activate Curtis',async()=>{
  const oldWarn=console.warn;console.warn=()=>{};
  try{
    let calls=0;
    const c=new CurtisRoutine({firstDelay:0,prepare:async()=>{calls++;if(calls===1)throw Error('offline');}});
    c.update(.1);await new Promise(resolve=>setImmediate(resolve));
    assert.equal(c.active,false);assert.equal(c.loading,false);assert.equal(c.ready,false);
    c.update(24);assert.equal(calls,1);
    c.update(2);await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,2);assert.equal(c.ready,true);
    let release;const pending=new CurtisRoutine({firstDelay:0,prepare:()=>new Promise(r=>release=r)});
    pending.update(.1);await Promise.resolve();pending.dispose();release();
    await new Promise(resolve=>setImmediate(resolve));pending.update(100);
    assert.equal(pending.ready,false);assert.equal(pending.active,false);
  }finally{console.warn=oldWarn;}
});

test('Curtis appearance stays behind a dynamic import, with no initial preload',()=>{
  const read=name=>fs.readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
  assert.match(read('obs/view.js'),/await import\('\.\/curtis-view.js'\)/);
  assert.doesNotMatch(read('obs.html'),/curtis/);
  assert.doesNotMatch(read('obs/main.js'),/import .*from '\.\/curtis-(view|model).js'/);
  assert.ok(fs.existsSync(new URL('../public/assets/obs/curtis-space-print.png',import.meta.url)));
});
