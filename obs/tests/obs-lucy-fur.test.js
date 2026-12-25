import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCabinLucy,animateCabinLucy} from '../src/obs/lucy-cabin.js';
import {createLucyRunRig} from '../src/obs/lucy-run-rig.js';
import {prepareLucyFur,dressLucy,furLayers} from '../src/obs/lucy-fur.js';
import {LUCY_LOOK,lucyLook} from '../src/obs/lucy-look.js';

const directory=new URL('../public/assets/obs/lucy/',import.meta.url);
const parse=name=>{const b=fs.readFileSync(new URL(name,directory));return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
const poses=JSON.parse(fs.readFileSync(new URL('lucy-approved.json',directory)));
async function create(){
  const cat=createCabinLucy({gltf:await parse('lucy-cabin.glb'),poses},{random:()=>.5}),run=createLucyRunRig(cat),asset=prepareLucyFur(await parse('lucy-fur.glb'));
  return {cat,run,asset,dress:dressLucy(cat,asset)};
}
const point=new Vector3();
// Plays an action from standing and hands back the pose at every step.
function play({cat,run,dress},options,seconds,each=()=>{},start=0){
  for(let i=0;i<seconds*60;i++){
    const t=i/60,o={dt:1/60,time:start+t,actionTime:t,remaining:100,yaw:0,headingControlled:true,mode:'idle',...options};
    dress.release();animateCabinLucy(cat,o);
    if(options.run)run.update({distance:t*2.6,speed:2.6});
    dress.update(o);cat.updateMatrixWorld(true);each(t);
  }
}
function heights({dress},only=()=>true){
  const m=dress.skin,a=m.geometry.attributes,out=[];m.skeleton.update();
  for(let i=0;i<a.position.count;i+=3)if(only(a.position.getX(i),a.position.getY(i),a.position.getZ(i)))out.push(m.getVertexPosition(i,point).applyMatrix4(m.matrixWorld).y*1000);
  return out.sort((x,y)=>x-y);
}

test('one word chooses the cat, and the address can bring the first one back',()=>{
  assert.equal(LUCY_LOOK,'ginger');assert.equal(lucyLook(''),'ginger');assert.equal(lucyLook('?cat=fur'),'fur');assert.equal(lucyLook('?cat=toon'),'toon');
  assert.equal(lucyLook('?cat=nonsense'),LUCY_LOOK);
  for(const name of ['lucy-cabin.glb','lucy-groom.bin'])assert.ok(fs.existsSync(new URL(name,directory)),'the first cat stays complete');
});
test('the shapes for sitting, lying, sleeping and shut eyes turn the skin as well as move it',async()=>{
  const {asset,dress}=await create();
  assert.deepEqual(Object.keys(asset.shapes),['Seated','Lying','Sleeping','Blink']);
  for(const [name,i] of Object.entries(asset.shapes)){
    const tilt=dress.skin.geometry.morphAttributes.normal[i].array,moved=dress.skin.geometry.morphAttributes.position[i];
    assert.ok(tilt.reduce((m,v)=>Math.max(m,Math.abs(v)),0)>.5,name+' must relight what it reshapes');
    let far=0;for(let k=0;k<moved.count;k++)far=Math.max(far,point.fromBufferAttribute(moved,k).length());
    assert.ok(far>.003&&far<.12,`${name} moves the skin by ${far}`);
  }
});
test('she stands, lies and sleeps on the floor, neither over it nor in it',async()=>{
  const all=await create();
  play(all,{},1);let y=heights(all);assert.ok(y[0]>-3&&y[0]<4,`standing ${y[0]} mm`);
  play(all,{mode:'prone'},4.5,undefined,10);y=heights(all);assert.ok(y[0]>-14&&y[0]<4,`lying ${y[0]} mm`);
  play(all,{mode:'sleep'},4,undefined,20);y=heights(all);assert.ok(y[0]>-6&&y[0]<6,`asleep ${y[0]} mm`);
  // Her side, not just a paw, bears her: the first cat's pose held this body two centimetres up.
  const flank=heights(all,(x,height,z)=>x<-.02&&height>.10&&z>-.02&&z<.14);assert.ok(flank[0]<12,`flank ${flank[0]} mm`);
  assert.equal(all.dress.skin.morphTargetInfluences[all.asset.shapes.Sleeping],1);
  assert.equal(all.dress.skin.morphTargetInfluences[all.asset.shapes.Blink],1,'asleep her eyes are shut');
  play(all,{},.5,undefined,30);assert.ok(all.dress.skin.morphTargetInfluences[all.asset.shapes.Blink]<1);
});
test('no elbow turns inside out on the way into a pose, and nothing jumps when the posture lets go',async()=>{
  const all=await create();let start=100;
  for(const [mode,limit] of [['groom',20],['look',8],['play',20],['prone',8],['sleep',8],['eat',8]]){
    play(all,{},1,undefined,start);start+=10;const before={},speed={};let worst=0,where='';
    play(all,{mode},5,t=>{for(const name of ['paw2_L','paw2_R','leg2_L','leg2_R','leg3_L','leg3_R','Bone004']){
      const p=all.cat.getObjectByName(name).getWorldPosition(new Vector3());
      if(before[name]){const v=p.clone().sub(before[name]);if(speed[name]){const d=v.distanceTo(speed[name])*1000;if(d>worst){worst=d;where=`${name} ${t.toFixed(2)}`;}}speed[name]=v;}
      before[name]=p;
    }},start);start+=10;
    assert.ok(worst<limit,`${mode}: ${worst.toFixed(1)} mm in one frame at ${where}`);
  }
});
const same=(a,b)=>['x','y','z','w'].every(k=>Math.abs(a[k]-b[k])<1e-9);
test('the posture comes off the bones exactly, and the stair gait keeps its own feet',async()=>{
  const all=await create(),{cat,dress}=all,bones=[];play(all,{mode:'look'},3);
  const o={dt:1/60,time:9,actionTime:3,remaining:100,yaw:0,mode:'look'};dress.release();animateCabinLucy(cat,o);
  cat.traverse(b=>{if(b.isBone)bones.push({b,p:b.position.clone(),q:b.quaternion.clone()});});
  dress.update(o);assert.ok(bones.some(({b,p,q})=>b.position.distanceTo(p)>1e-3||b.quaternion.angleTo(q)>1e-2),'seated, the layer is at work');
  dress.release();for(const {b,p,q} of bones){assert.ok(b.position.distanceTo(p)<1e-9,b.name);assert.ok(same(b.quaternion,q),b.name);}
  animateCabinLucy(cat,{...o,time:9.1,mode:'idle'});const still=bones.map(({b})=>({b,p:b.position.clone(),q:b.quaternion.clone()}));
  dress.update({mode:'idle',onStairs:true});for(const {b,p,q} of still){assert.ok(b.position.distanceTo(p)<1e-9,b.name);assert.ok(same(b.quaternion,q),b.name);}
});
// Poses her for so many seconds, frame by frame, on a clock of its own, and hands back every bone after every frame.
function frames({cat,dress},mode,seconds,clock,rate=60){
  const bones=[],out=[];cat.traverse(b=>{if(b.isBone)bones.push(b);});
  for(let i=0;i<seconds*rate;i++){
    const o={dt:1/rate,time:clock(i),actionTime:i/rate,remaining:Infinity,yaw:0,headingControlled:true,mode};
    dress.release();animateCabinLucy(cat,o);dress.update(o);cat.updateMatrixWorld(true);out.push(bones.map(b=>b.getWorldPosition(new Vector3())));
  }
  return out;
}
const apart=(a,b)=>Math.max(...a.map((p,i)=>p.distanceTo(b[i])))*1000;
test('the posture stays on while the ship\'s clock stands still, and between two of its ticks',async()=>{
  // Curtis's rage stops the clock, but not her: she drops down in hiding while it stands.
  for(const mode of ['idle','look','prone','sleep']){
    const ticking=await create(),standing=await create(),a=frames(ticking,mode,4,i=>50+i*1e-9),b=frames(standing,mode,4,()=>50);
    const worst=Math.max(...a.map((p,i)=>apart(p,b[i])));assert.ok(worst<.01,`${mode}: ${worst.toFixed(1)} mm off with the clock stopped`);
    const {asset,dress}=standing,shape={prone:'Lying',look:'Seated',sleep:'Sleeping'}[mode];if(shape)assert.ok(dress.skin.morphTargetInfluences[asset.shapes[shape]]>.99,shape);
  }
  // A screen of 120 pictures a second shows two for every tick of the clock.
  const all=await create(),quick=frames(all,'look',4,i=>70+Math.floor(i/2)/60,120);let jump=0;
  for(let i=361;i<quick.length;i++)jump=Math.max(jump,apart(quick[i],quick[i-1]));assert.ok(jump<1,`seated, she jumps by ${jump.toFixed(1)} mm from one picture to the next`);
});
test('a pause, or a picture in which no time has passed, leaves her as she is',async()=>{
  for(const mode of ['look','prone','sleep']){
    const all=await create(),{cat,dress}=all,before=frames(all,mode,4,i=>90+i/60).at(-1),bones=[];cat.traverse(b=>{if(b.isBone)bones.push(b);});
    const now=()=>{cat.updateMatrixWorld(true);return bones.map(b=>b.getWorldPosition(new Vector3()));},o={dt:0,time:94,actionTime:4,remaining:Infinity,yaw:0,headingControlled:true,mode};
    for(let i=0;i<3;i++){animateCabinLucy(cat,o);dress.update(o);}assert.ok(apart(now(),before)<.01,`${mode}: paused, she moves by ${apart(now(),before).toFixed(1)} mm`);
    for(let i=0;i<3;i++){dress.release();animateCabinLucy(cat,o);dress.update(o);}assert.ok(apart(now(),before)<.01,`${mode}: with no time gone by, she moves by ${apart(now(),before).toFixed(1)} mm`);
  }
});
test('a gallop keeps back and belly one smooth body',async()=>{
  const all=await create();let low=9,high=0;
  play(all,{moving:true,walkDistance:1,run:true},1.4,t=>{if(t<.7)return;const y=heights(all,(x,h,z)=>Math.abs(x)<.03&&h>.16&&z>.02&&z<.13);low=Math.min(low,y.at(-1)-y[0]);high=Math.max(high,y.at(-1)-y[0]);},200);
  assert.ok(high<75,`the back steps by ${high.toFixed(0)} mm behind the shoulders`);
});
test('a pointer finds her body and not the air beside it, and small pictures get fewer hairs',async()=>{
  const all=await create();play(all,{},.5);const at=(x,y,z)=>{const r=new Raycaster(new Vector3(3,y,z),new Vector3(-1,0,0));return r.intersectObject(all.dress.skin,false).length;};
  assert.equal(at(0,.24,.0),1);assert.equal(at(0,.24,.6),0);assert.equal(at(0,.6,0),0);
  let last=0;for(const px of [20,60,120,250,500,900]){const n=furLayers(px);assert.ok(n>=last);last=n;}assert.ok(furLayers(20)<=3);assert.equal(last,20);
});
