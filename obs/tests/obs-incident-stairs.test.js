import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,MeshStandardMaterial,Vector3} from 'three';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {posePursuitStairs} from '../src/obs/incident-stairs.js';
import {stairTrip,rightStairTrip} from '../src/obs/stair-trip.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {treadHeight} from '../src/obs/stair-route.js';
import {CabinFight,MAX_HP,SPRAY,incidentFrame,CREATURE} from '../src/obs/curtis-incident.js';

test('the last step keeps both boots on the destination deck',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  const lane={fromZ:1.52};
  const boots=milo.userData.legs.map(l=>l.boot.getObjectByName('Anatomical combat boot sole'));
  for(const trip of [stairTrip(1,2,lane),rightStairTrip(2,1,lane),stairTrip(1,0,lane)]){
    let toeMin=Infinity,toeMax=-Infinity;
    const fight=new CabinFight();
    fight.side=-trip.side;fight.miloX=trip.from.x;fight.curtisX=fight.miloX+fight.side*5;
    fight.enterStairs(trip);
    const {exit}=fight.stairs;
    assert.ok(exit-trip.length>0&&exit-trip.length<=1);
    for(let i=0;i<=20;i++){
      const at=trip.length+(exit-trip.length)*i/20;
      posePursuitStairs(milo,{trip,at,exit,entry:9.1},20+i/60,true);
      milo.updateMatrixWorld(true);
      const y=trip.to.y;
      const hips=milo.userData.hips.getWorldPosition(new Vector3());
      assert.ok(hips.y-y>.83,'pelvis dropped on '+trip.key+' step '+i);
      const sole=Math.min(...boots.map(boot=>new Box3().setFromObject(boot,true).min.y));
      assert.ok(sole>=y-.005&&sole<=y+.05,'sole height '+(sole-y));
      for(const boot of boots){
        const toe=boot.getWorldPosition(new Vector3()).y;
        toeMin=Math.min(toeMin,toe);toeMax=Math.max(toeMax,toe);
      }
    }
    assert.ok(toeMax-toeMin>.02,'feet should keep walking beyond the stair schedule');
  }
});

test('both actors take the same stairs and retain damage until a knockout',()=>{
  const f=new CabinFight();
  f.life--;f.hits++;
  for(const floor of [2,1,0]){
    const side=f.side;
    for(let n=0;n<700&&!f.stairs;n++)f.update(1/60,{left:side>0,right:side<0,up:floor===0});
    assert.equal(f.stairs.trip.toFloor,floor);
    const before=f.stairs.at;f.update(0);assert.equal(f.stairs.at,before);
    let followed=false;
    for(let i=0;i<780&&f.stairs;i++){
      const {chaser,trip,at}=f.stairs;
      if(chaser>0&&chaser<trip.length){followed=true;assert.ok(chaser<at);}
      f.update(1/60);
    }
    assert.ok(followed);assert.equal(f.floor,floor);assert.equal(f.side,-side);
    assert.ok(f.gap>2);assert.equal(f.result,null);
    assert.deepEqual([f.life,f.curtisLife],[MAX_HP.milo-1,MAX_HP.curtis-1]);
  }
  // The last ascent is still in progress for Curtis when Milo arrives.
  for(let n=0;n<20*60&&f.curtisStairs;n++)f.update(1/60);
  assert.ok(!f.curtisStairs);
  for(let n=0;n<500;n++)f.update(1/60);
  assert.equal(f.result,'caught');assert.ok(f.finished);
});

test('spray interrupts a lunge on contact only and retreats without damage on either side',()=>{
  for(const side of [1,-1]){
    const f=new CabinFight(),cues=[];
    f.side=side;f.floor=side>0?1:2;f.curtisX=f.miloX+side*2.46;f.pounce=.88;
    const start=f.miloX,enemy=f.curtisX;
    for(let i=0;i<60;i++){
      f.update(1/60,{spray:i<50},id=>cues.push(id));
      if(i<10)assert.equal(f.pushed,0);
    }
    assert.equal(f.facing,side);assert.deepEqual(cues,['spray']);
    assert.ok((f.miloX-start)*side<-.6);assert.ok((f.curtisX-enemy)*side>1);
    assert.equal(f.life,MAX_HP.milo);assert.equal(f.curtisLife,MAX_HP.curtis);assert.equal(f.pounce,0);
    const far=new CabinFight();far.curtisX=far.miloX+SPRAY.reach+4;
    for(let i=0;i<60;i++){far.update(1/60,{spray:i<50});assert.equal(far.pushed,0);}
  }
});

test('planted limbs stay in place through the ready shot, pursuit and knockback',()=>{
  const f=new CabinFight(),end=incidentFrame(17.8);
  let last,steps=0;
  const sample=(frame,t,fight)=>{
    const pose=pursuitGait(frame,t,fight);
    const current=[...pose.hands,...pose.feet];
    if(last){
      const dx=(frame.advance+(fight?.stride??0))-last.distance;
      let supports=0;
      current.forEach(({z,lift},i)=>{
        if(lift===0&&last.limbs[i].lift===0){
          assert.ok(Math.abs(dx+(z-last.limbs[i].z)*CREATURE.depth)<1e-6);
          supports++;
        }
        if(lift>0&&last.limbs[i].lift===0)steps++;
      });
      assert.ok(supports>0);
    }
    last={limbs:current,distance:frame.advance+(fight?.stride??0)};
  };
  for(let i=16.3*60;i<=17.8*60;i++)sample(incidentFrame(i/60),i/60);
  assert.ok(steps>=2);steps=0;
  for(let i=0;i<60;i++){
    const x=f.curtisX,stride=f.stride;
    if(i===30){assert.ok(steps>=2);steps=0;f.stun=.92;}
    f.update(1/60,{left:true});
    assert.ok(Math.abs(f.stride-stride-(x-f.curtisX))<1e-6);
    sample(end,17.8+f.time,f);
  }
  assert.ok(steps>=2);
});

test('Curtis descends more slowly than Milo and plants his feet on the treads',()=>{
  const f=new CabinFight(),frame=incidentFrame(17.8);
  for(let i=0;i<400&&!f.stairs;i++)f.update(1/60,{left:true});
  const s=f.stairs,{trip}=s;
  assert.ok(s.exit-trip.length<=1);
  let samples=0,planted=0;
  let landed=false;
  for(let i=0;i<780&&f.curtisStairs;i++){
    const before=s.chaser;
    f.update(1/60);
    if(!f.stairs&&!landed){
      assert.ok(f.gap>5&&f.curtisStairs);
      landed=true;
    }
    const span=trip.flights.find(({t0,t1})=>before>t0+.4&&s.chaser<t1-.4);
    if(!span)continue;
    const speed=60*(s.chaser-before);
    assert.ok(speed>1.5&&speed<1.9);
    // (not in the frame that takes him onto the flight: that is part landing)
    if(trip.flightGap(s.at)===0&&trip.flightGap(s.at-.06)===0)assert.ok(f.velocity>speed);
    samples++;
    const x=(s.chaser-span.t0)*span.flight.cos;
    const gait=pursuitGait(frame,17.8+f.time,f);
    for(const foot of gait.feet){
      const d=span.flight.run-x-foot.z*CREATURE.depth;
      const height=trip.frame(s.chaser).y+foot.lift*CREATURE.height;
      if(Math.abs(height-treadHeight(span.flight,d))<1e-6)planted++;
    }
  }
  assert.ok(samples>140&&planted>=samples);
  assert.ok(landed&&!f.curtisStairs);
  assert.ok(f.gap>=CREATURE.contact-1e-6);
  assert.equal(f.floor,2);
});

test('only open valve time uses the 14 seconds, including after releasing and changing floors',()=>{
  for(const fps of [30,60,120]){
    const f=new CabinFight(),cues=[];
    let open=0;
    const tick=(spray,input={})=>{
      f.update(1/fps,{spray,...input},id=>cues.push(id));
      if(f.jet)open++;
    };
    tick(true);tick(false);
    assert.equal(f.remaining,14);assert.equal(f.sprayAlarm,false);
    for(let i=0;i<2*fps;i++)tick(true);
    const left=f.remaining;
    assert.ok(left>12&&left<12.25);
    f.update(0,{spray:true});assert.equal(f.remaining,left);
    tick(false);assert.ok(!f.jet);assert.equal(f.remaining,left);
    for(let i=0;i<20*fps&&f.floor===1;i++)tick(false,{left:true});
    assert.equal(f.floor,2);assert.equal(f.remaining,left);
    for(let i=0;i<13*fps;i++)tick(true);
    assert.equal(open,14*fps);assert.equal(f.remaining,0);assert.equal(f.jet,false);
    assert.equal(cues.filter(id=>id==='spray').length,2);
    tick(true,{attack:true});assert.ok(f.swing<.1);
    assert.equal(new CabinFight(f.guard).remaining,SPRAY.capacity);
  }
});

test('Milo regains control after one step on each landing while Curtis follows at his own pace',()=>{
  for(const fps of [30,60,120])for(const trip of [stairTrip(1,2,{fromZ:1.52}),rightStairTrip(2,1,{fromZ:1.52}),stairTrip(1,0,{fromZ:1.52})]){
    const f=new CabinFight({x:0,y:-10,z:0}),dt=1/fps;
    Object.assign(f,{floor:trip.fromFloor,side:-trip.side,miloX:trip.from.x,curtisX:trip.from.x-trip.side*6,time:1});
    f.enterStairs(trip);
    let flight=0;
    for(let i=0;i<15*fps&&f.stairs;i++){
      const {at}=f.stairs;
      f.update(dt);
      if(trip.flightGap(at)===0){
        flight++;
        assert.ok(trip.direction>0?f.velocity>1.2&&f.velocity<1.5:f.velocity>1.9&&f.velocity<2.1);
      }
    }
    assert.ok(flight>2*fps);
    assert.equal(f.floor,trip.toFloor);
    assert.ok(!f.stairs&&f.curtisStairs);
    const x=f.miloX,behind=f.curtisStairs.chaser;
    assert.ok(Math.abs(x-trip.to.x)<1);
    f.update(dt);
    assert.equal(f.miloX,x,'no automatic travel');
    f.update(dt,{left:trip.side===1,right:trip.side===-1});
    assert.ok((x-f.miloX)*trip.side>0);
    assert.ok(f.curtisStairs.chaser>behind);
    for(let i=0;i<fps/3;i++)f.update(dt,{spray:true});
    assert.ok(f.jet&&f.curtisStairs&&!f.pushed);
    assert.equal(f.life,MAX_HP.milo);
    f.update(0);
    for(let i=0;i<10*fps&&f.curtisStairs;i++)f.update(dt);
    assert.ok(!f.curtisStairs);
    assert.ok(f.gap>=CREATURE.contact-1e-6);
  }
});

test('a second flight cannot overwrite the route of a distant pursuer',()=>{
  const f=new CabinFight(),trips=[],completed=[];
  for(let i=0;i<160*60&&trips.length<8;i++){
    const previous=f.curtisStairs,entered=f.stairs;
    f.update(1/60,{left:f.side===1,right:f.side===-1});
    if(!entered&&f.stairs)trips.push(f.stairs);
    if(previous&&f.curtisStairs!==previous)completed.push(previous);
    assert.ok(f.gap>0);
  }
  assert.ok(f.pursuit.length>=2);
  for(let i=0;i<60*60&&f.curtisStairs;i++){
    const previous=f.curtisStairs,x=f.curtisX;
    f.update(1/60);
    assert.ok(Math.abs(x-f.curtisX)<.08,'continuous pursuit');
    if(f.curtisStairs!==previous)completed.push(previous);
  }
  assert.equal(completed.length,8);
  trips.forEach((s,i)=>assert.equal(completed[i],s));
});

test('Curtis crawls down with alternating hand plants below the hips, then rises at the exit',()=>{
  for(const side of [-1,1]){
    const f=new CabinFight({x:0,y:-30,z:0});
    Object.assign(f,{side,curtisX:side*3});
    let previous,exit=false;
    const plants=[[0,0],[0,0]],shoulders=new Set();
    for(let i=0;i<1400;i++){
      f.update(1/60,{left:side===1,right:side===-1});
      const s=f.curtisStairs;
      if(!s){if(f.floor===2)break;continue;}
      const {trip,chaser,point}=s;
      const pose=pursuitGait(incidentFrame(17.8),17.8+f.time,f);
      if(chaser>=s.end-.04){assert.ok(pose.hip<.1&&pose.bob>-.08);exit=true;}
      const index=trip.flights.findIndex(a=>chaser>=a.t0&&chaser<a.t1-1.4);
      if(index<0)continue;
      assert.ok(pose.hip>1/3&&pose.bob<-.10&&pose.headPitch<-.2);
      shoulders.add(Math.sign(pose.lean));
      const {flight,t0}=trip.flights[index];
      const current=pose.hands.map((hand,j)=>{
        const reach=((j===0?.72:.68)+hand.z)*CREATURE.depth;
        const d=flight.run-(chaser-t0)*flight.cos-reach;
        const height=point.y+hand.lift*CREATURE.height;
        if(Math.abs(height-treadHeight(flight,d))<1e-6&&Math.abs(previous?.[j]-d)<1e-6){
          assert.ok(height<point.y);
          plants[index][j]++;
        }
        return d;
      });
      previous=current;
    }
    assert.ok(exit&&shoulders.has(-1)&&shoulders.has(1));
    for(const count of plants.flat())assert.ok(count>6);
  }
});

test('the last landing restores the walking elbows and swing even beside furniture',()=>{
  const frame=incidentFrame(17.8);
  for(const [floor,side,up] of [[1,1,false],[1,-1,false],[2,-1,true],[1,1,true]]){
    const f=new CabinFight({x:0,y:-30,z:0});
    Object.assign(f,{floor,side,curtisX:side*3,miloX:0});
    let checked=false;
    for(let i=0;i<1700;i++){
      f.update(1/60,{left:side>0,right:side<0,up});
      const route=f.curtisStairs;
      if(!route||route.chaser<route.end-.08)continue;
      const {time,stride,stepWeight}=f;
      const pose=pursuitGait(frame,17.8+time,f);
      const flat=pursuitGait(frame,17.8+time,{time,stride,stepWeight});
      assert.equal(pose.armTuck,0);
      assert.equal(pose.lean,flat.lean);
      for(const [j,hand] of pose.hands.entries()){
        assert.ok(!hand.rail);
        assert.equal(hand.z,flat.hands[j].z);
        assert.equal(hand.lift,flat.hands[j].lift);
        if(j===(route.trip.side===1?1:0))assert.equal(hand.x,undefined);
      }
      checked=true;
      break;
    }
    assert.ok(checked);
  }
});
