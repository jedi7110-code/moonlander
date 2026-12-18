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

test('the landing and run-out keep both boots on the destination deck',async()=>{
  const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
  await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
  const milo=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  const lane={fromZ:1.52};
  const boots=milo.userData.legs.map(l=>l.boot.getObjectByName('Anatomical combat boot sole'));
  for(const trip of [stairTrip(1,2,lane),rightStairTrip(2,1,lane),stairTrip(1,0,lane)]){
    let toeMin=Infinity,toeMax=-Infinity;
    for(let i=0;i<=65;i++){
      const at=trip.length+i*.05;
      posePursuitStairs(milo,{trip,at,entry:9.1},20+i/60,true);
      milo.updateMatrixWorld(true);
      const y=trip.to.y;
      const hips=milo.userData.hips.getWorldPosition(new Vector3());
      assert.ok(hips.y-y>.83,'pelvis dropped on '+trip.key+' step '+i);
      const sole=Math.min(...boots.map(boot=>new Box3().setFromObject(boot,true).min.y));
      assert.ok(sole>=y-.005&&sole<=y+.05,'sole height '+(sole-y));
      if(i>40){
        const toe=boots[0].getWorldPosition(new Vector3()).y;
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
    for(let i=0;i<600&&f.stairs;i++){
      const {chaser,trip,at}=f.stairs;
      if(chaser>0&&chaser<trip.length){followed=true;assert.ok(chaser<at);}
      f.update(1/60);
    }
    assert.ok(followed);assert.equal(f.floor,floor);assert.equal(f.side,-side);
    assert.ok(f.gap>2);assert.equal(f.result,null);
    assert.deepEqual([f.life,f.curtisLife],[MAX_HP.milo-1,MAX_HP.curtis-1]);
  }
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
  let samples=0,planted=0;
  for(let i=0;i<600&&f.stairs;i++){
    const before=s.chaser;
    f.update(1/60);
    const span=trip.flights.find(({t0,t1})=>before>t0+.4&&s.chaser<t1-.4);
    if(!span)continue;
    const speed=60*(s.chaser-before);
    assert.ok(speed>1.5&&speed<1.9);
    if(trip.flightGap(s.at)===0)assert.ok(f.velocity>speed);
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
