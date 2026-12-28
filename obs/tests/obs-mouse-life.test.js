import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createMouseBody} from '../src/obs/mouse-body.js';
import {MouseLife,TWITCH} from '../src/obs/mouse-life.js';

const seeded=seed=>()=>{seed=seed*16807%2147483647;return seed/2147483647;};
async function create(){
  const b=fs.readFileSync(new URL('../public/assets/obs/mouse/mouse.glb',import.meta.url));
  return createMouseBody({gltf:await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''),map:null,normalMap:null},{random:seeded(7)});
}
function watch(life,seconds,{speed=0,upright=0,from=0}={}){
  const rate=60,starts=[],ends=[];let breaths=0,high=false,was=false,step=0,last=null;
  for(let i=0;i<seconds*rate;i++){
    const now=life.update({age:from+i/rate,speed},upright),[breath,,lips]=now;
    if(breath>.5&&!high)breaths++;high=breath>.5;if(lips>0&&!was)starts.push(i/rate);if(!lips&&was)ends.push(i/rate);was=lips>0;
    if(last)step=Math.max(step,...now.map((v,k)=>Math.abs(v-last[k])));last=now;
  }
  return {perMinute:breaths*60/seconds,starts,ends,step};
}

test('at rest she breathes as often as a real mouse, faster when alert, and pants after a run',()=>{
  const rest=watch(new MouseLife(seeded(3)),60).perMinute,alert=watch(new MouseLife(seeded(3)),60,{upright:1}).perMinute;
  assert.ok(rest>=100&&rest<=200,`${rest} breaths a minute at rest`);assert.ok(alert>=180&&alert<=300,`${alert} when she sits up`);
  const life=new MouseLife(seeded(3));watch(life,2,{speed:1.9});const spent=watch(life,3,{from:2}).perMinute;watch(life,10,{from:5});
  assert.ok(spent>rest*1.4,`${spent} after a run`);assert.ok(watch(life,20,{from:15}).perMinute<200,'she gets her breath back');
});
test('her muzzle twitches now and then, at no regular beat, and only while she keeps still',()=>{
  const {starts,ends,step}=watch(new MouseLife(seeded(11)),180),pauses=ends.slice(0,-1).map((t,i)=>starts[i+1]-t);
  assert.ok(starts.length>25&&starts.length<80,`${starts.length} times in three minutes`);
  assert.ok(Math.min(...pauses)>=TWITCH.wait[0]-.05&&Math.max(...pauses)<=TWITCH.wait[1]+.05);assert.ok(Math.max(...pauses)-Math.min(...pauses)>2,'the pauses differ');
  assert.ok(step<.75,`no jump between two pictures: ${step.toFixed(2)}`);
  assert.equal(watch(new MouseLife(seeded(11)),30,{speed:.2}).starts.length,0,'not while she walks');
});
test('a held picture and a jump in time leave her as she was',()=>{
  const life=new MouseLife(seeded(5));watch(life,1);const a=life.update({age:2},0),phase=life.phase;life.update({age:2},0);assert.equal(life.phase,phase);life.update({age:90},0);assert.equal(life.phase,phase);assert.equal(a.length,4);
});
test('flanks, nose and whiskers move by millimetres, and paws, tail and eyes keep still',async()=>{
  const {skin}=await create(),g=skin.geometry,p=g.attributes.position,[breath,nose,lips,whisk]=g.morphAttributes.position,names=skin.skeleton.bones.map(b=>b.name),v=new Vector3();
  const most=a=>{let m=0;for(let i=0;i<a.count;i++)m=Math.max(m,v.fromBufferAttribute(a,i).length()*1000);return m;};
  assert.ok(most(breath)>1.8&&most(breath)<3.5);assert.ok(most(nose)>1&&most(nose)<3);assert.ok(most(lips)>1&&most(lips)<3);assert.ok(most(whisk)>4&&most(whisk)<12);
  assert.equal(skin.morphTargetInfluences.length,4);
  for(let i=0;i<p.count;i++){
    const bone=names[g.attributes.skinIndex.getX(i)],w=g.attributes.skinWeight.getX(i);
    if(w>.95&&/^(paw|foot|tail|ear|shin|fore)/.test(bone))for(const a of [breath,nose,lips,whisk])assert.ok(v.fromBufferAttribute(a,i).length()<2e-4,`${bone} stays`);
    // eyes: wet, but no whisker
    if(g.attributes.color.getW(i)<.5&&Math.abs(p.getX(i))<.0185&&p.getZ(i)<.071)for(const a of [breath,nose])assert.ok(v.fromBufferAttribute(a,i).length()<1e-9);
  }
});
