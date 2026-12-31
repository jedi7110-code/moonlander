// Lucy in Milo's berth: rolled up flat with a fore leg over her eyes (lucy-curl.js), and how she gets down (lucy-descent.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Box3,Line3,MeshStandardMaterial,Raycaster,Scene,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCabinLucy,animateCabinLucy} from '../src/obs/lucy-cabin.js';
import {readGinger,wearGinger,SIZE} from '../src/obs/lucy-ginger.js';
import {BunkVisit,catAtBerth,BUNK_PHASE_SECONDS,CAT_WAKE_RISE} from '../src/obs/bunk-visit.js';
import {CatRoutine,Supplies} from '../src/obs/state.js';
import {DESCENT} from '../src/obs/lucy-descent.js';
import {unpackCraft} from '../src/obs/exterior-craft-body.js';
import {BERTH,createBunk,useBerth} from '../src/obs/bunk.js';
import {useBlanket} from '../src/obs/berth-blanket.js';
import {CAT_BERTH,getStation} from '../src/obs/layout.js';
import {restWeight} from '../src/obs/cat-rest.js';

const asset=name=>fs.readFileSync(new URL('../public/assets/obs/'+name,import.meta.url)),plain=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
const root=createCabinLucy({gltf:await new GLTFLoader().parseAsync(plain(asset('lucy/lucy-cabin.glb')),''),poses:JSON.parse(asset('lucy/lucy-approved.json'))},{random:()=>.5});new Scene().add(root);
const dress=wearGinger(root,readGinger(plain(asset('lucy/lucy-body.bin')))),{cat}=dress,{bones,rest}=cat.rig,at=n=>bones[n].getWorldPosition(new Vector3());
const step=o=>{dress.release();const all={remaining:100,yaw:0,headingControlled:true,walkDistance:0,...o};animateCabinLucy(root,dress.leading(all));const out=dress.update(all);root.updateMatrixWorld(true);return out;};

test('asleep she lies rolled up as flat and round as an ammonite, a fore leg over her eyes',()=>{
  for(let i=0;i<60*8;i++)step({dt:1/60,time:i/60,actionTime:i/60,mode:'sleep',curl:true});
  cat.rig.skeleton.update();const p=new Vector3(),whole=new Box3(),trunk=new Box3(),names=cat.rig.skeleton.bones.map(b=>b.name.replace(/^Lucy /,''));let low=9;
  for(const skin of cat.skins){const {position,skinIndex:si,skinWeight:sw}=skin.geometry.attributes;for(let v=0;v<position.count;v+=2){
    skin.getVertexPosition(v,p);p.applyMatrix4(skin.matrixWorld);assert.ok(Number.isFinite(p.x+p.y+p.z));let b=0;for(let k=1;k<4;k++)if(sw.getComponent(v,k)>sw.getComponent(v,b))b=k;
    whole.expandByPoint(p);if(/^(pelvis|Bone\.00[12]|leg1)/.test(names[si.getComponent(v,b)]))trunk.expandByPoint(p);low=Math.min(low,p.y);}}
  const size=whole.getSize(new Vector3()),across=Math.max(size.x,size.z);
  assert.ok(across>.33&&across<.42,`${(across*100).toFixed(1)} cm across`);assert.ok(Math.min(size.x,size.z)/across>.86,'round');
  assert.ok(trunk.max.y<.142,`her body is ${(trunk.max.y*100).toFixed(1)} cm high`);assert.ok(trunk.max.y/across<.38);assert.ok(whole.max.y<.175,`an ear at ${(whole.max.y*100).toFixed(1)} cm`);assert.ok(low>-.004);
  // The fore arm crosses right over the upper eye, and lies closer to both eyes than the fore paw's own thickness and a skull allow.
  const arm=new Line3(at('paw2_L'),at('palm_L')),eyes=cat.eyes.map(e=>e.getWorldPosition(new Vector3())).sort((a,b)=>b.y-a.y),near=eyes.map(e=>arm.closestPointToPoint(e,true,new Vector3()).distanceTo(e));
  assert.ok(near[0]<.030,`${(near[0]*100).toFixed(1)} cm from the eye`);assert.ok(arm.at(.5,new Vector3()).y>eyes[0].y+.012);
  // The ring is closed: tail, hind paw and nose come together.
  const nose=bones['Bone.004'].localToWorld(cat.nose.clone().sub(rest['Bone.004']));assert.ok(at('feet_L').distanceTo(nose)<.10);assert.ok(at('tail5').distanceTo(nose)<.13);
});

test('she gets down without a leap: her weight only sinks, the fore paws come down first and the hind paws softly after them',async()=>{
  await useBlanket(asset('berth/blanket.bin'));useBerth(await unpackCraft(asset('berth/berth.bin')));
  const bunk=createBunk(new Proxy({},{get:()=>new MeshStandardMaterial()})),bed=[];bunk.blanket.userData.setState(2);for(const part of [bunk.root,bunk.fixed]){part.updateMatrixWorld(true);part.traverse(o=>{if(o.isMesh)bed.push(o);});}
  const ray=new Raycaster(),down=new Vector3(0,-1,0),ground=p=>{ray.set(new Vector3(p.x,p.y+.06,p.z),down);return Math.max(0,ray.intersectObjects(bed,false)[0]?.point.y??0);};
  const x=(getStation('bunk').x+CAT_BERTH.x-700)*.022-BERTH.x,paws=['paw3_L','paw3_R','feet_L','feet_R'],joints=[...paws,'paw2_L','paw2_R','palm_L','palm_R','leg2_L','leg2_R','leg3_L','leg3_R','pelvis','Bone.002','Bone.004'];
  const dt=1/120,touch={};let last=null,lowest=9,start=null,T=-.5;
  for(let f=0;f<(DESCENT.seconds+.8)*120;f++,T+=dt){
    const visit=T<0?{phase:'waking',age:BUNK_PHASE_SECONDS.waking+T}:T<DESCENT.over?{phase:'leaving',age:T}:{phase:'uncovering',age:T-DESCENT.over},here=T>DESCENT.seconds?{y:0,z:CAT_BERTH.land}:catAtBerth(visit); // (from then on where her own motion has her, state.js)
    root.position.set(x,here.y,here.z);const out=step({dt,time:9+T,actionTime:0,mode:'idle',curl:true,descent:here.descent??null}),now=Object.fromEntries(joints.map(n=>[n,at(n)]));
    if(T<-.3){last=now;continue;}
    for(const n of joints){const v=now[n].distanceTo(last[n])/dt;assert.ok(v<6,`${n} at ${v.toFixed(1)} m/s, ${T.toFixed(2)} s`);}last=now;
    const middle=(now.pelvis.y+now['Bone.002'].y)/2;start??=middle;assert.ok(middle<start+.006,`she rises ${((middle-start)*100).toFixed(1)} cm at ${T.toFixed(2)} s`);
    if(T<1.95){assert.ok(middle<lowest+.004,`up again at ${T.toFixed(2)} s`);lowest=Math.min(lowest,middle);}
    for(const n of paws){const over=now[n].y-rest[n].y*SIZE-ground(now[n]);assert.ok(over>-.03,`${n} ${(-over*100).toFixed(1)} cm in the bed at ${T.toFixed(2)} s`);if(now[n].y-rest[n].y*SIZE<.004)touch[n]??=T;}
    assert.ok((out.descent?.over??0)*SIZE<.03,'no leg is asked to be longer than it is');
  }
  const fore=[touch.paw3_L,touch.paw3_R].sort(),hind=[touch.feet_L,touch.feet_R].sort();
  assert.ok(fore[1]-fore[0]>.01&&fore[1]-fore[0]<.05,'one fore paw a moment before the other');
  assert.ok(hind[0]-fore[0]>.06&&hind[0]-fore[0]<.15,`the hind paws ${((hind[0]-fore[0])*1000).toFixed(0)} ms after them`);
  for(const n of paws)assert.ok(Math.abs(at(n).y-rest[n].y*SIZE)<.004,'and she stands');
  assert.match(fs.readFileSync(new URL('../src/obs/view.js',import.meta.url),'utf8'),/const catPose=\{[^\n]*descent:atBerth\?\.descent/,'and the cabin draws her so');
});

test('woken she unrolls evenly, over all of her time, and does not spring to her feet',()=>{
  const visit=new BunkVisit({startAsleep:true}),routine=new CatRoutine(new Supplies(),{random:()=>.5,turns:true}),dt=1/60,joints=['pelvis','Bone.002','Bone.004','paw3_L','paw3_R','feet_L','feet_R'];
  routine.beginBunkWake(visit);const pose=()=>{const here=catAtBerth(visit);root.position.set(0,here.y,here.z);step({dt,time:routine.modeTime,actionTime:routine.modeTime,remaining:routine.remaining,mode:routine.mode,yaw:routine.poseYaw,turn:routine.motion.turnPose,curl:true});};
  for(let i=0;i<60*4;i++){routine.update(dt);pose();}
  const up=()=>(at('pelvis').y+at('Bone.002').y)/2-CAT_BERTH.y,places=()=>Object.fromEntries(joints.map(n=>[n,at(n)])),low=up();visit.requestExit();
  let last=places(),lids=1;const heights=[];
  for(let i=0;i<CAT_WAKE_RISE*60;i++){
    visit.update(dt);routine.update(dt);pose();const now=places();heights.push(up());
    // (seen through her own eyes the lids open by the same measure)
    const shut=restWeight(9,routine.remaining,2.2);assert.ok(lids-shut<.015&&shut<=lids+1e-9,`her lids go from ${lids.toFixed(3)} to ${shut.toFixed(3)} in a frame`);lids=shut;
    for(const n of joints){const v=now[n].distanceTo(last[n])/dt;assert.ok(v<1.1,`${n} at ${v.toFixed(2)} m/s, ${visit.age.toFixed(2)} s`);}last=now;
  }
  const high=heights.at(-1),share=t=>(heights[Math.round(t*60)]-low)/(high-low);
  assert.ok(high-low>.08,'she stands');assert.ok(share(.3)<.12&&share(.6)<.45&&share(1.4)>.75&&share(1.4)<.99,[.3,.6,1.4].map(t=>share(t).toFixed(2)).join(' '));
});
