import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PerspectiveCamera,Raycaster,Scene,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCabinLucy,animateCabinLucy} from '../src/obs/lucy-cabin.js';
import {createLucyRunRig} from '../src/obs/lucy-run-rig.js';
import {poseCatPath} from '../src/obs/cat-stair-gait.js';
import {stairTrip,rightStairTrip} from '../src/obs/stair-trip.js';
import {HeadLookRig} from '../src/obs/first-person-look.js';
import {CAT_PORT} from '../src/obs/layout.js';
import {readGinger,wearGinger,alarmOf,sillOf,stairsAhead,LAYERS,LIGHT,SIZE} from '../src/obs/lucy-ginger.js';
import {cipher} from '../src/obs/lucy-pack.js';

const directory=new URL('../public/assets/obs/lucy/',import.meta.url);
const bytes=name=>{const b=fs.readFileSync(new URL(name,directory));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);};
const poses=JSON.parse(fs.readFileSync(new URL('lucy-approved.json',directory)));
async function create(){
  const root=createCabinLucy({gltf:await new GLTFLoader().parseAsync(bytes('lucy-cabin.glb'),''),poses},{random:()=>.5}),run=createLucyRunRig(root),asset=readGinger(bytes('lucy-body.bin'));
  new Scene().add(root);return {root,run,asset,dress:wearGinger(root,asset)};
}
const point=new Vector3();
function play({root,run,dress},options,seconds,each=()=>{},{rate=60,clock=i=>i/rate}={}){
  for(let i=0;i<seconds*rate;i++){
    const t=i/rate,o={dt:1/rate,time:clock(i),actionTime:t,remaining:100,yaw:0,headingControlled:true,mode:'idle',walkDistance:0,...(typeof options==='function'?options(t):options)};
    dress.release();animateCabinLucy(root,dress.leading(o));if(o.run)run.update({distance:o.walkDistance,speed:2.6});
    dress.update(o);each(t);
  }
}
const places=({dress})=>Object.values(dress.cat.rig.bones).map(b=>b.getWorldPosition(new Vector3()));
const apart=(a,b)=>Math.max(...a.map((p,i)=>p.distanceTo(b[i])))*1000;
function lowest({dress}){
  let low=Infinity;for(const m of dress.cat.skins){m.skeleton.update();const n=m.geometry.attributes.position.count;for(let i=0;i<n;i+=2)low=Math.min(low,m.getVertexPosition(i,point).applyMatrix4(m.matrixWorld).y);}
  return low*1000;
}

test('the cipher is ChaCha20',()=>{
  // RFC 8439, 2.3.2
  const key=new Uint32Array(Uint8Array.from({length:32},(_,i)=>i).buffer),nonce=new Uint32Array(Uint8Array.from([0,0,0,9,0,0,0,0x4a,0,0,0,0]).buffer);
  assert.equal(Buffer.from(cipher(new Uint8Array(128),nonce,key).slice(64,80)).toString('hex'),'10f1e7e4d13b5915500fdd1fa32071c4');
  const text=Uint8Array.from({length:150},(_,i)=>i*7);assert.deepEqual(cipher(cipher(text,nonce),nonce),text);
});
test('her body lies in the ship as one closed file, not as a model or a picture anyone can open',()=>{
  const b=Buffer.from(bytes('lucy-body.bin'));
  for(const plain of ['glTF','RIFF','WEBP','position','skinIndex','pelvis','Blendkit'])assert.equal(b.indexOf(plain),-1,plain);
  assert.ok(b.length<2.4e6,`${b.length} bytes`);
  const {parts,known}=readGinger(bytes('lucy-body.bin'));
  for(const {geometry:g,near,far,picture} of parts){
    const n=g.attributes.position.count;for(const index of [near,far])assert.ok(index.array.every(i=>i<n));
    assert.ok(far.count<near.count*.45);assert.equal(Buffer.from(picture.slice(8,12)).toString(),'WEBP');
  }
  assert.deepEqual(Object.keys(known.shapes),['Seated','Lying','Bowed','Cowering','Recoiling','Dipped','Sleeping','Blink','Ears']);
});
test('the first cat leads unseen, and the new one hangs on her root',async()=>{
  const all=await create(),{root,dress}=all,camera=new PerspectiveCamera();
  // Set down and never moved, as in a study of the lamps, she stands there in her own size.
  root.position.set(-4,0,1);root.updateMatrixWorld(true);assert.ok(Math.abs(lowest(all))<6);assert.ok(Math.abs(dress.cat.root.getWorldScale(new Vector3()).y-SIZE)<1e-6);
  root.position.set(3,1,2);play(all,{yaw:.8},1);
  let seen=0,hidden=0;root.traverse(m=>{if(m.isMesh)m.layers.test(camera.layers)?seen++:hidden++;});
  assert.equal(seen,dress.cat.skins.length+dress.cat.furs.length+4);assert.ok(hidden>5);
  dress.cat.root.matrixWorld.decompose(point,dress.cat.root.quaternion.clone(),new Vector3());
  assert.ok(point.distanceTo(root.position)<1e-6);assert.ok(Math.abs(dress.cat.root.getWorldScale(new Vector3()).y-SIZE)<1e-6);
  // Whoever looks for a bone of the leader by name still finds hers.
  for(const name of ['pelvis','tail1','Bone004'])assert.ok(root.userData.model.getObjectByName(name)===root.getObjectByName(name),name);
  dress.dispose();assert.equal(dress.cat.root.parent,null);root.traverse(m=>{if(m.isMesh)assert.ok(m.layers.test(camera.layers));});
});
test('whatever she does she is on the floor, neither over it nor in it',async()=>{
  const all=await create(),acts={idle:[{},2],walk:[t=>({moving:true,walkDistance:.26*t}),2],look:[{mode:'look'},4],prone:[{mode:'prone'},4],sleep:[{mode:'sleep'},4],eat:[{mode:'eat'},3],groom:[{mode:'groom'},4],stretch:[{mode:'stretch'},1],fright:[t=>({fright:Math.min(1,t*4)}),1.5]};
  for(const [name,[o,seconds]] of Object.entries(acts)){
    play(all,{},2);play(all,o,seconds);const low=lowest(all);
    assert.ok(low>-6&&low<6,`${name}: her lowest point is ${low.toFixed(1)} mm off the floor`);
    assert.ok(places(all).every(p=>Number.isFinite(p.x+p.y+p.z)),name);
  }
});
test('she keeps her pose while the ship\'s clock stands still, between two of its ticks, and in a pause',async()=>{
  for(const mode of ['idle','look','prone','sleep']){
    const a=[],b=[],ticking=await create(),standing=await create();
    play(ticking,{mode},4,()=>a.push(places(ticking)),{clock:i=>50+i*1e-9});play(standing,{mode},4,()=>b.push(places(standing)),{clock:()=>50});
    const worst=Math.max(...a.map((p,i)=>apart(p,b[i])));assert.ok(worst<.05,`${mode}: ${worst.toFixed(2)} mm off with the clock stopped`);
    const before=places(standing),o={dt:0,time:50,actionTime:4,remaining:100,yaw:0,headingControlled:true,mode,walkDistance:0};
    for(let i=0;i<5;i++){animateCabinLucy(standing.root,o);standing.dress.update(o);}assert.ok(apart(places(standing),before)<.05,`${mode}: paused she moves by ${apart(places(standing),before).toFixed(2)} mm`);
  }
  const all=await create();let jump=0,last=null;play(all,{mode:'look'},4,t=>{const now=places(all);if(last&&t>3)jump=Math.max(jump,apart(now,last));last=now;},{rate:120,clock:i=>70+Math.floor(i/2)/60});
  assert.ok(jump<1.5,`seated, on a screen of 120 pictures a second, she jumps by ${jump.toFixed(1)} mm`);
});
test('Curtis frightens her, and she hides with her ears laid back',async()=>{
  assert.equal(alarmOf(null),undefined);assert.equal(alarmOf({active:false,phase:'flee'}),undefined);assert.equal(alarmOf({active:true,phase:'startle',fear:.4}),.4);assert.equal(alarmOf({active:true,phase:'hide'}),1);assert.equal(alarmOf({active:true,phase:'approach'}),0);
  const all=await create(),{cat}=all.dress,calm=cat.pupil.value;play(all,{mode:'prone',encounter:{active:true,phase:'hide',fear:1}},3);
  assert.ok(cat.pupil.value>calm+.1);assert.ok(cat.skins[1].morphTargetInfluences.at(-1)>.95,'ears');
});
test('a pointer finds her body and not the air beside it, and small pictures get fewer hairs',async()=>{
  const all=await create(),{root,dress}=all;play(all,{},1);root.updateMatrixWorld(true);
  const aim=(x,y,z)=>new Raycaster(new Vector3(x,y,z),new Vector3(-1,0,0)).intersectObject(root,true);
  assert.ok(aim(3,.24,-.05).length>0);assert.equal(aim(3,.80,-.05).length,0);assert.equal(aim(3,.24,1.5).length,0);
  const camera=new PerspectiveCamera(24,1,.1,150),coat=()=>dress.cat.furs[0].geometry;
  camera.position.set(0,.3,1.5);dress.setDetail(camera,1500);assert.equal(coat().instanceCount,LAYERS);assert.equal(coat().index,all.asset.parts[0].near);
  camera.position.z=40;dress.setDetail(camera,900);assert.ok(coat().instanceCount<=8);assert.equal(coat().index,all.asset.parts[0].far);
  camera.position.z=1.5;dress.setDetail(camera,1500,8);assert.equal(coat().instanceCount,8);
});
test('through her own eyes she looks out of the new head, and turns that one',async()=>{
  const all=await create(),{root,dress}=all,middle=()=>{const [a,b]=dress.cat.eyes.map(e=>e.getWorldPosition(new Vector3()));return a.add(b).multiplyScalar(.5);};
  const rig=new HeadLookRig(dress.skull,root,dress.eye);play(all,{},1);root.updateMatrixWorld(true);
  assert.ok(rig.eyePosition().distanceTo(middle())<1e-6);
  const nose=()=>dress.skull.localToWorld(dress.cat.nose.clone().sub(dress.cat.rig.rest['Bone.004'])),before=nose();
  rig.apply(.8,0);const turned=nose();assert.ok(turned.distanceTo(before)>.05,'the head must turn');assert.ok(turned.x<before.x-.04,'to her right');
  assert.ok(rig.eyePosition().distanceTo(middle())<1e-6);rig.restore();root.updateMatrixWorld(true);assert.ok(nose().distanceTo(before)<1e-9);
  assert.ok(dress.face.length===6&&dress.face.every(m=>m.isMesh)&&!dress.face.includes(dress.skin),'what is left out of her own view is the head, not the body');
});
test('a pause holds her in the middle of whatever she does',async()=>{
  const paused=(all,o)=>{const before=places(all);animateCabinLucy(all.root,{...o,dt:0});all.dress.update({...o,dt:0});return apart(places(all),before);};
  for(const [name,act] of Object.entries({groom:t=>({mode:'groom',actionTime:t}),play:t=>({mode:'play',actionTime:t}),sitting:t=>({mode:'look',actionTime:t}),stretch:t=>({mode:'stretch',actionTime:t}),walk:t=>({moving:true,walkDistance:.26*t}),run:t=>({moving:true,walkDistance:2.6*t,run:true})})){
    const all=await create();let worst=0,i=0;play(all,{},1);
    play(all,act,name==='groom'?5:2.5,t=>{if(++i%7===0)worst=Math.max(worst,paused(all,{time:t,remaining:100,yaw:0,headingControlled:true,mode:'idle',walkDistance:0,...act(t)}));});
    assert.ok(worst<.01,`${name}: a pause moves her by ${worst.toFixed(1)} mm`);
  }
});
test('on the stairs of both towers she goes steadily, and a pause holds her there, too',async()=>{
  for(const [name,make,from,to] of [['near, up',stairTrip,2,1],['near, down',stairTrip,1,2],['far, up',rightStairTrip,2,1],['far, down',rightStairTrip,1,2]]){
    const all=await create(),{root,dress}=all,trip=make(from,to,{fromZ:CAT_PORT.walkZ,toZ:CAT_PORT.walkZ});let worst=0,jump=0,last=null,i=0,off=0;
    const step=(t,dt)=>{dress.release();const {poseRoot}=root.userData.cabin;poseRoot.position.set(0,0,0);poseRoot.quaternion.identity();poseCatPath(root,trip,t,t/.5,dt);dress.update({dt,mode:'idle',actionTime:0,onStairs:{trip,t}});};
    for(let t=0;t<Math.min(trip.length,7);t+=.5/60){
      step(t,1/60);const now=places(all);assert.ok(now.every(p=>Number.isFinite(p.x+p.y+p.z)),name);
      if(last&&t>.1)jump=Math.max(jump,apart(now,last));
      for(const n of ['paw3_L','paw3_R','feet_L','feet_R'])off=Math.max(off,dress.cat.rig.bones[n].getWorldPosition(point).distanceTo(root.position));
      if(++i%9===0){step(t,0);worst=Math.max(worst,apart(places(all),now));}last=now;
    }
    assert.ok(worst<.01,`${name}: a pause moves her by ${worst.toFixed(1)} mm`);assert.ok(jump<60,`${name}: a joint jumps by ${jump.toFixed(0)} mm`);assert.ok(off<.75,`${name}: a paw is ${off.toFixed(2)} m from her`);
    assert.equal(stairsAhead(root,{trip,t:1}).up,to<from);
  }
});
test('a page that never lets time pass still shows her at rest where she rests',async()=>{
  const height=async(mode,seconds)=>{const all=await create();if(seconds)play(all,{mode},seconds);else{const o={dt:0,time:5,actionTime:6,remaining:100,yaw:0,headingControlled:true,mode,walkDistance:0};animateCabinLucy(all.root,o);all.dress.update(o);}return all.dress.cat.rig.bones.pelvis.getWorldPosition(new Vector3()).y;};
  for(const mode of ['look','prone']){const still=await height(mode,0),lived=await height(mode,6);assert.ok(Math.abs(still-lived)<.01,`${mode}: hips at ${still.toFixed(3)} m, ${lived.toFixed(3)} m once she has settled`);}
});
test('all her hair and skin goes by the coat\'s share of the ship\'s fixed lamps',async()=>{
  const {cat}=(await create()).dress;assert.equal(cat.coatLight.value,LIGHT);assert.ok(LIGHT<.55,'white hair keeps its shading (it glowed at .58)');
  for(const m of [...cat.skins,...cat.furs])assert.equal(m.material.userData.cabinCoat,true,m.material.name);
  assert.ok(!cat.eyes[0].material.userData.cabinCoat,'the eyes have no such uniform');
});
test('before a wall passage she ducks in her own way',async()=>{
  const {root,dress}=await create(),o={mode:'idle',passage:{crouch:.7,yaw:Math.PI}};
  assert.equal(dress.leading(o).passage.crouch,0);assert.equal(o.passage.crouch,.7);assert.equal(dress.leading({mode:'idle'}).passage,undefined);
  const {low,sill}=sillOf(root,o.passage);assert.equal(low,.7);assert.equal(sill.way,-1);assert.ok(sill.stride>.2&&sill.stride<.5);
});
