// Property-based tests for stair and ladder bugs that need the character rigs (Lucy, Milo):
// unit "stairs-ladder", see docs/motion-invariants/stairs-ladder.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {forAll,gen} from './support/property.js';
import {createLucy} from '../src/obs/lucy.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {updateMiloBandage} from '../src/obs/milo-bandage.js';
import {CAT_STAIR_GAIT,poseCatPath,enterCatPath,sampleCatPath,catStudyPath,poseCatStairs} from '../src/obs/cat-stair-gait.js';
import {STAIRS,STAIR_SEGMENTS,STAIR_FLIGHTS,STAIR_ROUTE_LENGTH as L,treadHeight} from '../src/obs/stair-route.js';
import {stairTrip,rightStairTrip} from '../src/obs/stair-trip.js';
import {CabinStairs} from '../src/obs/stair-traffic.js';
import {poseHumanTrip} from '../src/obs/human-stair-gait.js';
import {applyCabinLadder,updateCabinClimb,CABIN_LADDER} from '../src/obs/cabin-ladder.js';
import {LADDER,LADDER_WRIST_OFFSET} from '../src/obs/ladder-pose.js';
import {crewWalkway,actorWalkway} from '../src/obs/cabin-walkway.js';
import {laneOnTrip} from '../src/obs/lane-walk.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {StanceHold} from '../src/obs/stance-hold.js';
import {CrewMotion} from '../src/obs/state.js';
import {positionY,FLOOR_Y} from '../src/obs/ship.js';
import {FLOORS,LADDER_X,CAT_PORT,ACCESS_LADDER,ladderApproachDepth} from '../src/obs/layout.js';

const {Vector3}=THREE;
const glb=fs.readFileSync(new URL('../public/assets/obs/lucy/lucy-cabin.glb',import.meta.url));
const lucy=async()=>createLucy(await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),''),{random:()=>.5});
const cat=await lucy(),catEntry=await lucy(); // (the second one only checks entry poses, so as not to disturb the first one's clip)
await loadMiloBody(`data:application/json;base64,${(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64')}`);
const material=new THREE.MeshStandardMaterial(),milo=()=>createMilo(new Proxy({},{get:()=>material}));
const PAIRS=[[2,1],[1,0],[2,0],[1,2],[0,1],[0,2]];

// ---- Lucy

// bug: MB-01 (after a long cabin walk the walk clip rewound when the stair rig took over)
test('bug: MB-01 - after any cabin walk, on either tower, the walk clip enters a trip in step and keeps running forward',()=>{
  const trips=[...PAIRS.map(p=>()=>stairTrip(...p,{fromZ:CAT_PORT.walkZ})),...[[1,2],[2,1]].map(p=>()=>rightStairTrip(...p,{fromZ:CAT_PORT.walkZ}))];
  forAll(gen.record({trip:gen.int(0,trips.length-1),walked:gen.float(0,400),speed:gen.float(.3,.6),dt:gen.pick([1/30,1/60])}),c=>{
    const path=trips[c.trip](),step=c.speed*c.dt;
    enterCatPath(cat,path,step,c.walked);enterCatPath(catEntry,path,step,c.walked);
    // the entry pose is the last cabin pose, whole cycles apart
    const entry=poseCatPath(catEntry,path,step,step/c.speed,c.dt),cycles=(c.walked-entry.walkDistance)/CAT_STAIR_GAIT.natural;
    assert.ok(Math.abs(cycles-Math.round(cycles))<1e-3,'the entry pose is the last cabin pose');
    const to=path.flights[0].t0+.3;let previous=null;
    // (one rig serves every case: let its clip settle from the last case's pose first)
    for(let i=0;i<60;i++)poseCatPath(cat,path,step,step/c.speed,c.dt);
    for(let t=step;t<=to;t+=step){
      const pose=poseCatPath(cat,path,t,t/c.speed,c.dt);
      if(previous){
        assert.ok(pose.walkDistance>previous.walkDistance,`the walk clip runs backwards at t=${t.toFixed(3)}`);
        // (6 cm in a 60 fps frame: 3.6 m/s)
        pose.feet.forEach((a,i)=>{const b=previous.feet[i];assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<3.6*c.dt,`a paw jumps at t=${t.toFixed(3)}`);});
      }
      previous=pose;
    }
  },{runs:6});
});

// the study cat at route position s
const sampleStudy=(s,direction)=>sampleCatPath(cat,catStudyPath(direction),direction>0?s:L-s);
const nearestFlight=s=>{let flight=null,gap=Infinity;for(const f of STAIR_FLIGHTS){const g=Math.max(f.start-s,0,s-f.end);if(g<gap){gap=g;flight=f;}}return flight;};
const onPose=gen.record({s:gen.float(0,L),direction:gen.pick([1,-1])});

// bug: CATSTAIR-01 (the trunk reared up 45-55 deg and the cat pawed the air)
test('bug: CATSTAIR-01 - on the stairs the trunk pitches no more than 42 deg and every standing paw stands on a tread top',()=>{
  forAll(onPose,({s,direction})=>{
    const a=sampleStudy(s,direction),flight=nearestFlight(s);
    assert.ok(Math.abs(a.body.pitch)<=42*Math.PI/180,`trunk pitched ${(a.body.pitch*180/Math.PI).toFixed(1)} deg at s=${s.toFixed(3)}`);
    for(const f of a.feet){
      if(!f.planted||Math.abs(f.z-flight.a[2])>STAIRS.width/2)continue;
      const d=(f.x-flight.a[0])*flight.sign;if(d<0||d>flight.run)continue;
      assert.ok(Math.abs(f.y-treadHeight(flight,d))<1e-9,`a standing paw is ${((f.y-treadHeight(flight,d))*100).toFixed(1)} cm off its tread at s=${s.toFixed(3)}`);
    }
  },{runs:300});
});

// bug: CATSTAIR-02 (a forepaw popped a full riser in 1-2 frames going up)
test('bug: CATSTAIR-02 - a swinging paw target moves at most 10 m per metre of route (0.8 m/s at the study speed)',()=>{
  forAll(onPose,({s,direction})=>{
    const a=sampleStudy(s,direction),b=sampleStudy(s+direction*.005,direction);
    a.feet.forEach((f,i)=>{const g=b.feet[i];if(f.planted||g.planted)return;
      const rate=Math.hypot(g.x-f.x,g.y-f.y,g.z-f.z)/.005;assert.ok(rate<=10,`a swinging paw moves ${rate.toFixed(1)} m per m at s=${s.toFixed(3)}`);});
  },{runs:300});
});

// bug: CATSTAIR-03 (standing paws rose 5.5-9.1 cm off their tread late in stance, uphill)
// (A late-stance residual remains: see the doc. Before 70 % of stance a standing paw is on its tread.)
test('bug: CATSTAIR-03 - a standing paw is within 1.5 cm of its tread until 70% of its stance and within 7.5 cm until it lifts',()=>{
  forAll(onPose,({s,direction})=>{
    const r=poseCatStairs(cat,{s,direction,wait:0},s,1/60);if(r.stairWeight<1)return;
    for(const {f,error} of cat.userData.stairRequests)if(f.planted)
      assert.ok(error<(f.stance<.7?.015:.075),`a standing paw misses its tread by ${(error*100).toFixed(1)} cm at stance ${f.stance.toFixed(2)}, s=${s.toFixed(3)}`);
  },{runs:150});
});

// bug: CATSTAIR-04 (the cadence did not follow the ground speed: paws slid on the exit curve and turns)
// Gait cycles per horizontal metre walked: one tread per cycle mid-flight, the cabin stride on the
// landings, turns and the exit curve (the turns between flights also re-phase the gait, up to 12 %).
test('bug: CATSTAIR-04 - the gait keeps one cycle per tread on a flight and per cabin stride on the floor, measured on the ground actually walked',()=>{
  forAll(onPose,({s,direction})=>{
    const seg=STAIR_SEGMENTS.find(g=>s>=g.start&&s<g.end);if(!seg||s<seg.start+.5||s>seg.end-.5)return;
    const path=catStudyPath(direction),travel=direction>0?s:L-s,a=sampleCatPath(cat,path,travel),b=sampleCatPath(cat,path,travel+.01);
    const rate=(b.phase-a.phase)/Math.hypot(b.center.x-a.center.x,b.center.z-a.center.z),want=seg.kind==='flight'?1/STAIRS.tread:1/CAT_STAIR_GAIT.natural;
    assert.ok(Math.abs(rate/want-1)<=(seg.kind==='flight'?1e-6:.12),`${(rate/want).toFixed(3)} x the cadence on a ${seg.kind} at s=${s.toFixed(3)}`);
  },{runs:300});
});

// bug: CATSTAIR-05 (the visible paw came off the leg in the blend zone; the trunk nodded at the flight tops)
// (The trunk still pitches up to ~157 deg/s at the top of a flight: a residual, see the doc.)
test('bug: CATSTAIR-05 - at every blend weight the paw stays on its leg, and the trunk pitches no faster than 170 deg/s at the study speed',()=>{
  forAll(onPose,({s,direction})=>{
    poseCatStairs(cat,{s,direction,wait:0},s,1/60);
    for(const {leg} of cat.userData.stairRequests){
      const gap=leg.foot.getWorldPosition(new Vector3()).distanceTo(leg.effector.getWorldPosition(new Vector3()));
      assert.ok(gap<.005,`the paw is ${(gap*1000).toFixed(1)} mm off its leg at s=${s.toFixed(3)}`);
    }
    const a=sampleStudy(s,direction),b=sampleStudy(s+direction*.005,direction),rate=Math.abs(b.body.pitch-a.body.pitch)/.005*.5;
    assert.ok(rate<=170*Math.PI/180,`trunk pitch changes ${(rate*180/Math.PI).toFixed(0)} deg/s at s=${s.toFixed(3)}`);
  },{runs:150});
});

// ---- Milo on a cabin trip

// bug: STAIR-03 (the cabin walk and the stair walk swapped limbs in one frame instead of blending)
// (posed as the cabin's view does it: he walks as planned, and what the two walks differ by where they meet is taken up)
test('bug: STAIR-03 - Milo walks into, over and out of any trip at any health speed without a jump in any limb',()=>{
  const px=x=>(x-700)*.022,py=y=>(870-y)*.016;
  forAll(gen.record({pair:gen.pick(PAIRS),from:gen.int(380,620),to:gen.int(380,620),factor:gen.pick([1,.92,.85,.68,.48])}),c=>{
    const stairs=new CabinStairs({quickest:false}),actor=new CrewMotion({floor:c.pair[0],x:c.from,planned:true});actor.stairs=stairs;actor.walkSpeed*=c.factor;
    const root=milo(),blend=new MiloPoseBlend(root),stance=new StanceHold(root);root.rotation.y=actor.viewYaw=-Math.PI/2;
    actor.goTo({floor:c.pair[1],x:c.to});
    const rows=[];let time=0,blended=0;
    for(let i=0;i<60*120&&actor.busy;i++){
      stairs.update(1/60);actor.update(1/60);time+=1/60;
      const walkway=actorWalkway(actor),stair=actor.onStairs,f=stair?.trip.frame(stair.t);let deck=null;stance.release();
      root.position.set(f?.x??px(actor.x),f?.y??py(actor.y),f?.z??walkway.z);
      const pose={gait:actor.walkPose,moving:actor.busy&&!actor.climbing,waiting:Boolean(actor.turn),climbing:false,facing:actor.facing,walkYaw:f?.yaw??walkway.yaw,time,dt:1/60,standing:!stair};
      if(stair){const {handover:h}=poseHumanTrip(root,stair.trip,stair.t,time,{arrival:stair.arrival,lane:ahead=>laneOnTrip(actor,stair,ahead),cabinPose:(walkDistance,walkStride,gait,walkYaw)=>animateMilo(root,{...pose,gait,walkYaw,walkDistance,walkStride})});if(h>0&&h<1)blended++;if(h<1)deck=f.y;}
      else animateMilo(root,pose);
      actor.viewYaw=root.rotation.y;if(actor.poseSeam){actor.poseSeam=false;blend.begin({walking:true});}
      blend.apply(1/60,{detect:!stair});stance.apply(1/60,{floor:deck,walking:Boolean(stair||actor.gait)});
      root.updateMatrixWorld(true);
      const u=root.userData,at=o=>o.getWorldPosition(new Vector3());
      rows.push({stair:Boolean(stair),climbing:actor.climbing,parts:{root:root.position.clone(),'left boot':at(u.legs[0].boot),'right boot':at(u.legs[1].boot),'left hand':at(u.arms[0].hand),'right hand':at(u.arms[1].hand),head:at(u.head)}});
    }
    if(!rows.some(r=>r.stair))return; // (it took the ladder)
    assert.ok(blended>10,'both walks are mixed for a while');
    // (the trip and two seconds of cabin walk on either side; the cabin walk itself stays under ~90 m/s^2, a pop is 300+)
    const first=rows.findIndex(r=>r.stair),last=rows.findLastIndex(r=>r.stair);
    for(let k=Math.max(2,first-120);k<Math.min(rows.length,last+120);k++){
      for(const [name,p] of Object.entries(rows[k].parts)){
        const a=p.clone().sub(rows[k-1].parts[name]).sub(rows[k-1].parts[name].clone().sub(rows[k-2].parts[name])).length()*3600;
        assert.ok(a<200,`${name} jumps (${a.toFixed(0)} m/s^2) at frame ${k}`);
      }
    }
  },{runs:5});
});

// ---- Milo on the central ladder
const bootYaw=boot=>{const f=new Vector3(0,0,1).applyQuaternion(boot.getWorldQuaternion(boot.quaternion.clone()));return Math.atan2(f.x,f.z);};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const BOOT_OUTLINE=[[0,-.098],[.04,-.08],[.06,.02],[.068,.05],[.05,.13],[.01,.177],[-.03,.165],[-.063,.105],[-.065,.03],[-.048,-.047],[-.02,-.094]];
const solidDeck=(level,x,z)=>level===2||Math.abs(x)>=.545||z>=ACCESS_LADDER.wellEdge;
// A climb between two decks the way the cabin drives it, sampled every 60 fps frame: transfers
// at both ends (stepping turns, well-deck stances, landings and arrivals) from any heading.
function climb(root,{from,to,startYaw,endYaw}){
  const actor=new CrewMotion({floor:from,x:LADDER_X}),startHeight=positionY(FLOORS[from].y),endHeight=positionY(FLOORS[to].y),frames=[];
  actor.goTo({floor:to,x:LADDER_X});
  for(let i=0;i<2400&&actor.climbing;i++){
    const height=positionY(actor.y);
    root.position.set(0,height,ladderApproachDepth(from));animateMilo(root,{time:0,moving:false,dt:0});
    const sample=applyCabinLadder(root,{height,startHeight,endHeight,startYaw,endYaw,startDepth:ladderApproachDepth(from),endDepth:ladderApproachDepth(to)});
    root.updateMatrixWorld(true);
    const {arms,legs,body}=root.userData;
    frames.push({height,transfer:Boolean(sample.entry||sample.landing||sample.arrival),body:body.getWorldPosition(new Vector3()),
      boots:legs.map(rig=>({side:rig.side,yaw:bootYaw(rig.boot),outline:BOOT_OUTLINE.map(([x,z])=>rig.boot.localToWorld(new Vector3(x*rig.side,-.107,z)))})),
      reach:arms.map(a=>a.hand.getWorldPosition(new Vector3()).distanceTo(a.arm.getWorldPosition(new Vector3()))-(a.elbow.position.length()+a.hand.position.length()))});
    actor.update(1/60);
  }
  return {frames,startHeight,endHeight};
}
const climbGen=gen.map(gen.record({pair:gen.pick(PAIRS),startYaw:gen.float(-Math.PI,Math.PI),endYaw:gen.float(-Math.PI,Math.PI)}),c=>({from:c.pair[0],to:c.pair[1],startYaw:c.startYaw,endYaw:c.endYaw}));

// bug: MB-27 (turning to face the ladder skated, feet went through the deck at the well, boots spun a full turn), LADDER-01
test('bug: MB-27, LADDER-01 - from any heading, boots turn the short way, no sole goes into a deck slab and no hand outruns its arm',()=>{
  const root=milo();
  forAll(climbGen,c=>{
    const {frames}=climb(root,c);
    assert.ok(frames.length>60,'climbs');
    for(const side of [-1,1]){
      let total=0;
      for(let i=1;i<frames.length;i++){
        const step=Math.abs(wrap(frames[i].boots.find(b=>b.side===side).yaw-frames[i-1].boots.find(b=>b.side===side).yaw));
        assert.ok(step<.6,`boot ${side} turns ${(step*180/Math.PI).toFixed(0)} deg in one frame`);
        total+=step;
      }
      // (the approach heading to the rungs and the rungs to the departure heading: at most a half turn each)
      assert.ok(total<=2*Math.PI*1.05,`boot ${side} turns ${(total*180/Math.PI).toFixed(0)} deg in all`);
    }
    for(const f of frames){
      for(const b of f.boots)for(const p of b.outline)for(const [level,y] of FLOOR_Y.entries())
        assert.ok(!(p.y<y-.002&&p.y>y-.33&&solidDeck(level,p.x,p.z)),`a boot is ${((y-p.y)*100).toFixed(1)} cm inside deck ${level}`);
      f.reach.forEach(r=>assert.ok(r<=.002,`a hand reaches ${(r*100).toFixed(1)} cm beyond its arm`));
    }
  },{runs:10});
});

// bug: LADDER-01 (the torso dipped between support changes)
test('bug: LADDER-01 - between the deck transfers the body only moves in the climbing direction',()=>{
  const root=milo();
  forAll(climbGen,c=>{
    const {frames,startHeight,endHeight}=climb(root,c),sign=Math.sign(endHeight-startHeight),mid=frames.filter(f=>!f.transfer);
    assert.ok(mid.length>30,'climbs between the transfers');
    for(let i=1;i<mid.length;i++)assert.ok((mid[i].body.y-mid[i-1].body.y)*sign>-1e-4,`the body moves ${((mid[i].body.y-mid[i-1].body.y)*1000).toFixed(1)} mm against the climb at ${mid[i].height.toFixed(2)}`);
  },{runs:6});
});

// bug: MB-24 (after a mid-ladder reversal both pose bounds could sit on one deck: the gait froze while the root moved)
test('bug: MB-24 - under any sequence of retargets mid-climb, the pose bounds keep the height between them and the held limbs stay on rungs',()=>{
  const root=milo();
  forAll(gen.record({from:gen.int(0,2),targets:gen.array(gen.tuple(gen.int(0,2),gen.float(.1,2.2)),1,4)}),c=>{
    const actor=new CrewMotion({floor:c.from,x:LADDER_X});let route=null,climbed=false;
    const render=()=>{
      const height=positionY(actor.y),walkway=actorWalkway(actor),segment=actor.climbing?actor.queue[0]:null;
      root.position.set(0,height,walkway.z);
      route=updateCabinClimb(route,segment?{height,startHeight:positionY(FLOORS[actor.floor].y),startYaw:root.rotation.y,startDepth:walkway.z,
        endHeight:positionY(segment.y),endYaw:Math.PI,endDepth:ladderApproachDepth(segment.floor)}:null);
      animateMilo(root,{time:0,moving:actor.busy&&!actor.climbing,dt:0});
      if(!route)return;
      climbed=true;
      const lo=Math.min(route.startHeight,route.endHeight),hi=Math.max(route.startHeight,route.endHeight);
      assert.ok(route.height>=lo-1e-9&&route.height<=hi+1e-9,`height ${route.height.toFixed(3)} outside the pose bounds ${lo.toFixed(3)}..${hi.toFixed(3)}`);
      assert.ok(hi-lo>=2*CABIN_LADDER.transfer-1e-9,'the pose bounds span a climb');
      const sample=applyCabinLadder(root,route);root.updateMatrixWorld(true);
      if(sample.entry||sample.landing||sample.arrival||sample.weight<1)return; // (the climbing gait proper)
      for(const contact of sample.contacts.filter(k=>!k.moving)){
        const point=root.localToWorld(contact.point.clone()),rung=(point.y-CABIN_LADDER.rungBase)/LADDER.spacing;
        assert.ok(Math.abs(rung-Math.round(rung))<1e-6,'a held limb slides along the ladder');
      }
    };
    for(const [floor,metres] of c.targets){
      actor.goTo({floor,x:LADDER_X+(floor===actor.floor?60:-60)});
      for(let i=0;i<4000&&actor.busy;i++){actor.update(1/60);if(i%3===0)render();if(actor.climbing&&Math.abs(actor.y-FLOORS[actor.floor].y)*.016>metres)break;}
    }
    for(let i=0;i<8000&&actor.busy;i++){actor.update(1/60);if(i%3===0)render();}
    assert.equal(actor.busy,false,'arrives');void climbed;
  },{runs:8});
});

// bug: MB-36 (a late ladder refit left the bandage at the old arm pose)
test('bug: MB-36 - on the ladder at any height and heading, and back in the cabin, the bandage stays on the forearm',()=>{
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new THREE.MeshStandardMaterial()}));
  const fit=()=>{
    const {bodySkin:skin,bandage}=root.userData;updateMiloBandage(root);root.updateMatrixWorld(true);skin.skeleton.update();
    const {position}=bandage.geometry.attributes;
    for(let i=0;i<position.count;i+=7){
      const j=bandage.userData.skinVertices[i];
      const surface=skin.applyBoneTransform(j,new Vector3().fromBufferAttribute(skin.geometry.attributes.position,j)).applyMatrix4(skin.matrixWorld);
      const cloth=bandage.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i)).applyMatrix4(bandage.matrixWorld);
      const gap=cloth.distanceTo(surface);assert.ok(gap>.001&&gap<.003,`the bandage is ${(gap*1000).toFixed(2)} mm from the arm`);
    }
  };
  forAll(gen.record({pair:gen.pick(PAIRS),u:gen.float(0,1),startYaw:gen.float(-Math.PI,Math.PI),endYaw:gen.float(-Math.PI,Math.PI),bandageTime:gen.float(1,300),walk:gen.float(0,5)}),c=>{
    const [s,e]=c.pair.map(f=>positionY(FLOORS[f].y)),height=s+(e-s)*c.u;
    animateMilo(root,{time:height,moving:true,climbing:true,health:{bandageTime:c.bandageTime}});
    applyCabinLadder(root,{height,startHeight:s,endHeight:e,startYaw:c.startYaw,endYaw:c.endYaw});fit();
    animateMilo(root,{time:c.walk,moving:c.walk>2,dt:1/60,walkDistance:c.walk,health:{bandageTime:c.bandageTime}});fit();
  },{runs:25});
});
void STAIRS;
