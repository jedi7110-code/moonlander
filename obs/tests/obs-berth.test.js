// Milo's berth in the wall (bunk.js, bunk-visit.js, bunk-pose.js, berth-blanket.js) with the shapes the cabin loads.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {BERTH,animateBunk,createBunk,useBerth} from '../src/obs/bunk.js';
import {blanketGrip,blanketPoint,useBlanket} from '../src/obs/berth-blanket.js';
import {BunkVisit,BUNK_PATIENCE,BUNK_PHASE_SECONDS,BLANKET_TAKEN,catAtBerth} from '../src/obs/bunk-visit.js';
import {CabinBrain} from '../src/obs/brain.js';
import {CrewMotion,Supplies,CatRoutine} from '../src/obs/state.js';
import {BUNK_BED,BUNK_WAY} from '../src/obs/recline.js';
import {CAT_BERTH} from '../src/obs/layout.js';
import {wearClothes} from './support/clothes.js';
import {pullOnBoots} from './support/boots.js';
import {crewHead} from './support/head.js';

const asset=name=>readFile(new URL('../public/assets/obs/'+name,import.meta.url));
wearClothes();pullOnBoots();
await loadMiloBody('data:application/json;base64,'+(await asset('milo/body.json')).toString('base64'));
await useBlanket(await asset('berth/blanket.bin'));
const materials=()=>new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()});
const plain=createBunk(materials());
useBerth(await unpackCraft(await asset('berth/berth.bin')));
const advanceTo=(visit,phase)=>{for(let i=0;i<30&&visit.phase!==phase;i++)visit.update(BUNK_PHASE_SECONDS[visit.phase]);assert.equal(visit.phase,phase);};
const place=o=>o.getWorldPosition(new Vector3());
// The middle of the berth from the station he sleeps at (view.js gives him the same).
const ORIGIN=new Vector3(.10,0,0);

test('he goes to bed step by step under the blanket, and leaves the bed made',()=>{
  let entered=0,exited=0;const visit=new BunkVisit({entered:()=>entered++,exited:()=>exited++});visit.startYaw=Math.PI/2;
  assert.equal(visit.pose.depth,BUNK_WAY.walkDepth);assert.equal(visit.pose.blanket,0);
  advanceTo(visit,'sitting');assert.ok(Math.abs(visit.pose.depth-BUNK_WAY.standingDepth)<1e-6);assert.ok(Math.abs(visit.pose.walk.yaw)<1e-9,'he has turned his back to it');assert.equal(visit.pose.seat,0);
  advanceTo(visit,'unfolding');assert.equal(visit.pose.seat,1);assert.equal(visit.pose.recline,0);assert.equal(visit.pose.blanket,0);
  advanceTo(visit,'lowering');assert.equal(visit.pose.blanket,1,'thrown open before he lies down');
  advanceTo(visit,'covering');assert.equal(visit.pose.recline,1);assert.equal(visit.pose.depth,BUNK_BED.depth);assert.equal(visit.pose.asleep,0);
  advanceTo(visit,'closing');assert.equal(visit.pose.blanket,2,'over him before he shuts his eyes');assert.equal(entered,0);
  advanceTo(visit,'sleeping');assert.equal(entered,1);assert.equal(visit.pose.asleep,1);assert.equal(visit.pose.light,.05);
  visit.update(1000);assert.equal(visit.phase,'sleeping');visit.requestExit();
  advanceTo(visit,'uncovering');assert.equal(visit.pose.asleep,0);assert.equal(visit.pose.blanket,2);
  advanceTo(visit,'rising');assert.equal(visit.pose.blanket,1);advanceTo(visit,'folding');assert.equal(visit.pose.recline,0);
  advanceTo(visit,'standing');assert.equal(visit.pose.blanket,0,'the bed is made again');
  advanceTo(visit,'done');assert.equal(exited,1);assert.equal(visit.pose.depth,BUNK_WAY.walkDepth);assert.equal(visit.pose.occupied,false);
});

test('called away at any moment he finishes the move he is in, and the bed is left empty and made',()=>{
  const back=['waking','leaving','uncovering','rising','seated','folding','standing','departing'];
  for(const phase of Object.keys(BUNK_PHASE_SECONDS)){
    let exited=0;const visit=new BunkVisit({withCat:true,exited:()=>exited++});visit.startYaw=0;
    if(back.includes(phase)){advanceTo(visit,'sleeping');visit.requestExit();}
    advanceTo(visit,phase);visit.update(BUNK_PHASE_SECONDS[phase]*.4);
    const before=visit.pose;visit.requestExit();assert.deepEqual(visit.pose,before,phase);
    let last=visit.pose;for(let i=0;i<60*60&&visit.phase!=='done';i++){visit.update(1/60);assert.ok(Math.abs(visit.pose.blanket-last.blanket)<.06&&Math.abs(visit.pose.depth-last.depth)<.05,`${phase}: jump in ${visit.phase}`);last=visit.pose;}
    assert.equal(visit.phase,'done');assert.equal(exited,1);assert.equal(visit.pose.blanket,0);assert.equal(visit.pose.occupied,false);
  }
});

test('without Lucy on him nobody waits for her to jump down; before he walks out he lets pass who is there, for a while',()=>{
  const alone=new BunkVisit();advanceTo(alone,'sleeping');alone.requestExit();advanceTo(alone,'waking');alone.update(BUNK_PHASE_SECONDS.waking);assert.equal(alone.phase,'uncovering');
  const both=new BunkVisit({startAsleep:true});both.requestExit();both.update(BUNK_PHASE_SECONDS.waking);assert.equal(both.phase,'leaving');
  let free=false;const visit=new BunkVisit({startAsleep:true,clear:()=>free});visit.requestExit();advanceTo(visit,'departing');
  for(let i=0;i<120;i++)visit.update(1/60);assert.equal(visit.age,0);assert.equal(visit.pose.depth,BUNK_WAY.standingDepth);
  free=true;visit.update(.5);assert.ok(visit.age>.4);
  const stuck=new BunkVisit({startAsleep:true,clear:()=>false});stuck.requestExit();advanceTo(stuck,'departing');
  for(let i=0;i<(BUNK_PATIENCE+BUNK_PHASE_SECONDS.departing+1)*60;i++)stuck.update(1/60);assert.equal(stuck.phase,'done','never for good');
});

// The whole visit once, frame by frame, as it is drawn.
const milo=createMilo(materials(),crewHead(),{wear:true});milo.userData.berth=ORIGIN;
const {arms,legs,head,hips}=milo.userData,joints={head,hips};
for(const a of arms)Object.assign(joints,{[`hand ${a.side}`]:a.hand,[`elbow ${a.side}`]:a.elbow});for(const l of legs)Object.assign(joints,{[`knee ${l.side}`]:l.knee,[`foot ${l.side}`]:l.boot});
const shown=mesh=>{for(let o=mesh;o;o=o.parent)if(!o.visible)return false;return true;},p=new Vector3();
const visible=[];milo.traverse(o=>{if(o.isMesh&&o.geometry.attributes.position)visible.push(o);});
const seen={fast:{},low:0,out:0,holds:{fold:[],wall:[],front:[]},over:[],tips:[]};
{
  const visit=new BunkVisit({withCat:true}),dt=1/60;visit.startYaw=Math.PI/2;let last=null;
  for(let f=0;f<60*60&&visit.phase!=='done';f++){
    animateMilo(milo,{moving:false,action:'bunk',time:f*dt,dt,bunkVisit:visit});milo.position.set(0,0,visit.pose.depth);milo.updateMatrixWorld(true);
    const {phase,pose}=visit,u=visit.age/(BUNK_PHASE_SECONDS[phase]??1),now=Object.fromEntries(Object.entries(joints).map(([k,o])=>[k,place(o)]));
    if(last)for(const k in now){const v=now[k].distanceTo(last[k])/dt;if(v>(seen.fast[k]?.v??0))seen.fast[k]={v,at:`${phase} ${u.toFixed(2)}`};}last=now;
    for(const [key,c,side,from,to]of [['fold',pose.opening,1,BLANKET_TAKEN,.45],['wall',pose.covering,1,BLANKET_TAKEN,.40],['front',pose.covering,-1,.49,.82]])if(c!==null&&c>=from&&c<=to){
      const at=new Vector3();blanketGrip(key,pose.blanket,at);at.add(ORIGIN);const rig=arms.find(a=>a.side===side);
      seen.holds[key].push(rig.hand.localToWorld(rig.pinch.clone().divide(rig.hand.scale)).distanceTo(at));
    }
    // (his hands on the bed: the finger ends lie on it, neither in it nor over its edge)
    if(pose.seat===1&&pose.opening===null&&pose.covering===null&&pose.recline<.6)for(const rig of arms)if(rig.propped>.2)for(const finger of rig.held.fingers){
      const end=finger[2].localToWorld(finger[2].userData.along.clone().multiplyScalar(.015));seen.tips.push([end.y-BUNK_BED.top,end.z,`${phase} ${u.toFixed(2)}`]);
    }
    if(f%10===0&&phase!=='sleeping')for(const mesh of visible){
      if(!shown(mesh))continue;if(mesh.isSkinnedMesh)mesh.skeleton.update();const n=mesh.geometry.attributes.position.count,step=n>4000?11:1;
      for(let i=0;i<n;i+=step){
        mesh.getVertexPosition(i,p);p.applyMatrix4(mesh.matrixWorld);
        if(p.z<BERTH.front-.01&&p.y>1.3&&p.y>(p.z>-1.664?BERTH.lintel:BERTH.ceiling))seen.over.push(`${mesh.name} at ${p.toArray().map(v=>v.toFixed(2))} in ${phase} ${u.toFixed(2)}`);
        seen.low=Math.min(seen.low,p.y);seen.out=Math.max(seen.out,Math.abs(p.x-ORIGIN.x)*(p.z<-1.67?1:0));
      }
    }
    if(phase==='sleeping')visit.requestExit();visit.update(dt);
  }
  seen.end=visit.phase;
}
test('no joint of his jumps on the way into bed and out of it',()=>{
  assert.equal(seen.end,'done');
  const most={head:1.4,hips:1.6,hand:3.2,elbow:3.8,knee:2.8,foot:3.6};
  for(const [k,{v,at}]of Object.entries(seen.fast))assert.ok(v<most[k.split(' ')[0]],`${k}: ${v.toFixed(2)} m/s in ${at}`);
});
test('he keeps clear of the frame, the ceiling and both ends of the berth',()=>{
  assert.deepEqual(seen.over,[]);assert.ok(seen.low>-.012,`${seen.low.toFixed(3)} m under the deck`);assert.ok(seen.out<BERTH.halfLength,`${seen.out.toFixed(2)} m from the middle`);
});
test('leaning on his hands he lies with the fingers on the bed, not in it and not over its edge',()=>{
  assert.ok(seen.tips.length>500);
  for(const [height,z,at]of seen.tips){assert.ok(height>-.02,`a finger ${(-height*100).toFixed(1)} cm in the bed in ${at}`);assert.ok(z<BUNK_BED.edge+.01,`a finger over the edge, z=${z.toFixed(2)}, in ${at}`);}
});
test('the blanket goes with the hand that holds it',()=>{
  for(const [key,gaps]of Object.entries(seen.holds)){
    assert.ok(gaps.length>30,key);const off=gaps.filter(d=>d>.02);
    assert.ok(off.length<=2,`${key}: ${off.length} frames of ${gaps.length} off the cloth`);assert.ok(Math.max(...gaps)<.12,`${key}: ${Math.max(...gaps).toFixed(3)} m`);
  }
});

test('asleep he has his boots, his legs and his hips under the blanket',()=>{
  const visit=new BunkVisit();advanceTo(visit,'sleeping');visit.startYaw=0;
  for(let i=0;i<3;i++)animateMilo(milo,{moving:false,action:'bunk',time:9,dt:1/60,bunkVisit:visit});milo.position.set(0,0,visit.pose.depth);milo.updateMatrixWorld(true);
  const bunk=createBunk(materials());animateBunk(bunk,visit.pose);bunk.root.position.copy(ORIGIN);bunk.root.updateMatrixWorld(true);
  const wool=[];bunk.blanket.traverse(o=>{if(o.isMesh)wool.push(o);});const ray=new Raycaster(),down=new Vector3(0,-1,0);
  let looked=0;const bare=[];
  for(const mesh of visible){
    if(!shown(mesh)||!/boot|trousers/i.test(mesh.name))continue;if(mesh.isSkinnedMesh)mesh.skeleton.update();const n=mesh.geometry.attributes.position.count,step=Math.max(1,Math.floor(n/160));
    for(let i=0;i<n;i+=step){mesh.getVertexPosition(i,p);p.applyMatrix4(mesh.matrixWorld);if(p.x<.02)continue;
      looked++;ray.set(new Vector3(p.x,1.5,p.z),down);const hit=ray.intersectObjects(wool,false)[0];if(!hit||hit.point.y<p.y-.012)bare.push(`${mesh.name} ${p.toArray().map(v=>v.toFixed(2))}${hit?` over the wool at ${hit.point.y.toFixed(3)}`:''}`);}
  }
  assert.ok(looked>300,`${looked} points`);assert.ok(bare.length<=looked*.004,`${bare.length} of ${looked}: ${bare.slice(0,5).join(' | ')}`);
});

test('Lucy lies on the blanket over him, neither in the air nor in it',()=>{
  const heights=[];for(let i=0;;i++){let ok;try{ok=blanketPoint(i,2,p);}catch{break;}if(ok===false||!Number.isFinite(p.x))break;if(Math.hypot(p.x+ORIGIN.x-CAT_BERTH.x*.022,p.z-CAT_BERTH.z)<.10)heights.push(p.y);}
  assert.ok(heights.length>8);const top=Math.max(...heights);assert.ok(CAT_BERTH.y-top<.03&&CAT_BERTH.y-top>-.005,`${((CAT_BERTH.y-top)*100).toFixed(1)} cm over the wool`);
});

test('from asleep on him to walking off Lucy is never drawn anywhere but on her way',()=>{
  const actor=new CrewMotion(),care=new Supplies(),cat=new CatRoutine(care,{random:()=>.5,turns:true}),brain=new CabinBrain({obsUI:{hideWant(){}}},actor,{care,random:()=>.5});
  brain.catRoutine=cat;brain.beginWakeUp();let last=null,flown=0,walked=0;
  for(let i=0;i<60*24;i++){
    brain.update(1/60);cat.update(1/60,actor);const m=cat.motion,at=cat.bunkWake&&catAtBerth(cat.bunkWake.visit);   // (as view.js places her)
    const now=new Vector3((m.x-700)*.022,at?at.y:m.elevation,at?at.z:m.z);if(last)assert.ok(now.distanceTo(last)<.075,`${(now.distanceTo(last)*100).toFixed(0)} cm in a frame in ${brain.bunkVisit?.phase}`);
    if(at&&brain.bunkVisit.phase==='leaving')flown++;if(!cat.bunkWake&&m.z>.5)walked++;last=now;
  }
  assert.ok(flown>50&&walked>50);
});

test('the lamp turns up as he comes and down as he goes, never at a stroke',()=>{
  const bunk=createBunk(materials()),visit=new BunkVisit();visit.startYaw=0;animateBunk(bunk,null);let last=bunk.power.value;
  for(let i=0;i<60*60&&visit.phase!=='done';i++){if(visit.phase==='sleeping')visit.requestExit();visit.update(1/60);animateBunk(bunk,visit.pose);assert.ok(Math.abs(bunk.power.value-last)<.02,`${visit.phase} ${visit.age}`);last=bunk.power.value;}
  animateBunk(bunk,null);assert.ok(Math.abs(bunk.power.value-last)<.02);
});

test('he does not walk out in front of somebody who is coming along the aisle',()=>{
  const actor=new CrewMotion({planned:true}),care=new Supplies(),brain=new CabinBrain({obsUI:{hideWant(){}}},actor,{care,random:()=>.5});brain.beginWakeUp();
  const visitor={active:true},droid={disabled:true,visitor},x=(actor.x-700)*.022,y=(870-actor.y)*.016;brain.droidRoutine=droid;
  const at=(from,to)=>{visitor.position=visitor.trafficPosition={x:x+from,y,z:.78};visitor.step=to===null?{kind:'relax'}:{kind:'walk',to:{x:x+to,y,z:.78}};return brain.bunkLaneClear();};
  assert.equal(at(3.5,3.2),false,'coming');assert.equal(at(3.5,3.8),true,'going');assert.equal(at(3.5,null),true,'standing further off');assert.equal(at(.8,null),false,'standing there');assert.equal(at(-6,-5.7),true,'still far');
  visitor.active=false;assert.equal(at(.5,.2),true);
});

test('the plain berth stands in the same place, and both leave room for the feet under the drawers',()=>{
  const built=createBunk(materials());for(const bunk of [plain,built]){
    bunk.fixed.updateMatrixWorld(true);const box=new Box3().setFromObject(bunk.fixed),meshes=[];bunk.fixed.traverse(o=>{if(o.isMesh)meshes.push(o);});
    assert.ok(box.min.z>-2.90&&box.min.z<-2.60,`rear ${box.min.z.toFixed(2)}`);assert.ok(box.max.z<-1.50);assert.ok(box.max.x<1.30&&box.min.x>-1.30);
    const ray=new Raycaster(),look=(x,y,z,way)=>{ray.set(new Vector3(x,y,z),way);return ray.intersectObjects(meshes,false)[0]?.point;};
    for(const x of [-.6,0,.6]){assert.ok(look(x,.07,-1,new Vector3(0,0,-1)).z<-2.38,'open to the back');assert.ok(Math.abs(look(x,.09,-2.1,new Vector3(0,-1,0)).y)<.006,'a floor in it');}
    for(const x of [-.5,.4])assert.ok(Math.abs(look(x,1.5,BUNK_BED.depth,new Vector3(0,-1,0)).y-BUNK_BED.top)<.045,'the bed is as high as he lies');
  }
});
