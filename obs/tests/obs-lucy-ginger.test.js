import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Euler,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCabinLucy,animateCabinLucy} from '../src/obs/lucy-cabin.js';
import {createLucyRunRig} from '../src/obs/lucy-run-rig.js';
import {poseCatPath,enterCatPath} from '../src/obs/cat-stair-gait.js';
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
test('the lamps come back green out of her pupils only where that is asked for, as in the observation mode',async()=>{
  const {root,asset,dress}=await create(),plain=dress.cat.eyes[0].material;assert.ok(!('TAPETUM' in plain.defines),'the cabin keeps her eyes as they were');
  dress.dispose();const shining=wearGinger(root,asset,{eyeshine:true}).cat.eyes[0].material;assert.ok('TAPETUM' in shining.defines);
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <lights_pars_begin>\n#include <map_fragment>\n#include <lights_fragment_end>'};
  shining.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/vec3 tapetum\(IncidentLight lamp/);assert.match(shader.fragmentShader,/totalEmissiveRadiance\+=\d+\.\d+\*back\*hole/,'a number GLSL reads as a float');
  assert.match(fs.readFileSync(new URL('../src/obs/character-cast.js',import.meta.url),'utf8'),/wearGinger\(root,asset,\{[^}]*eyeshine:true/);
});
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
  assert.deepEqual(Object.keys(known.shapes),['Seated','Lying','Bowed','Cowering','Recoiling','Dipped','Stretched','Sleeping','Blink','Ears']);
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
test('her head stays as small as it was made beside photographs of cats, and her mouth finds the food',async()=>{
  // From the joint of the skull to the nose, as a share of the way from there to the root of the tail: .32 when her head was a third too large.
  const all=await create(),{dress}=all,{cat}=dress,{'Bone.004':joint,tail1}=cat.rig.rest,share=cat.nose.distanceTo(joint)/joint.distanceTo(tail1);
  assert.ok(share>.26&&share<.295,`her head is ${share.toFixed(3)} of her trunk`);
  play(all,{},1);play(all,{mode:'eat'},3);all.root.updateMatrixWorld(true);
  const mouth=dress.skull.localToWorld(cat.nose.clone().sub(joint)),food=dress.update({dt:0}).driver.nose.p.clone().add(all.root.position),off=Math.hypot(mouth.y-food.y,mouth.z-food.z)*1000;
  assert.ok(off<6,`her mouth is ${off.toFixed(0)} mm off the food`);
});
test('stretched out, her throat runs straight from the chin to the breast, with no hollow and no slit',async()=>{
  const all=await create(),{cat}=all.dress,mid=cat.rig.rest.pelvis.x;play(all,{},1);
  play(all,t=>({mode:'stretch',actionTime:t,remaining:8-t}),3.6);cat.rig.skeleton.update();
  // The lowest skin along the middle of her, every 5 mm of the model, from just before the wall of the breast to the chin.
  const heights=m=>{const low=new Map();for(let i=0;i<m.geometry.attributes.position.count;i++){m.getVertexPosition(i,point);if(Math.abs(point.x-mid)<.012){const k=Math.round(point.z/.005);low.set(k,Math.min(low.get(k)??9,point.y));}}return low;};
  const face=heights(cat.skins[cat.face]),wall=Math.max(...heights(cat.skins[1-cat.face]).keys()),tip=Math.max(...face.keys()),low=[];for(let k=wall+1;k<=tip-3;k++)low.push(face.get(k));
  assert.ok(low.length>=4&&low.every(Number.isFinite),`${low.length} heights`);
  low.forEach((y,k)=>{const line=low[0]+(low.at(-1)-low[0])*k/(low.length-1);assert.ok((y-line)*SIZE<.005,`${(k*5*SIZE).toFixed(0)} mm before the breast her throat is hollow by ${((y-line)*SIZE*1000).toFixed(0)} mm`);});
});
test('stretched out, she reaches far ahead with straight fore legs and draws her head in, over a hollow back, as cats do',async()=>{
  // On 31 photographs from the side the paws are 19 to 32 % of her length, paw to rump, ahead of the nose; on 56 the chin is 12 to 30 % of the
  // rump's height off the floor and the crown 40 to 60 %, but for the few who look up.
  const all=await create(),{cat,skull}=all.dress,mid=cat.rig.rest.pelvis.x;play(all,{},1);let from=0;
  for(const at of [1.6,3.6]){
    play(all,t=>({mode:'stretch',actionTime:from+t,remaining:8-from-t}),at-from);from=at;all.root.updateMatrixWorld(true);
    const nose=skull.localToWorld(cat.nose.clone().sub(cat.rig.rest['Bone.004'])).z,skin=[];
    cat.skins.forEach((m,part)=>{m.skeleton.update();const {position,skinIndex,skinWeight}=m.geometry.attributes,names=m.skeleton.bones.map(b=>b.name);
      for(let i=0;i<position.count;i++){const p=m.getVertexPosition(i,new Vector3()).applyMatrix4(m.matrixWorld),name=names[skinIndex.getX(i)];if(!/tail/.test(name))skin.push({p,name,mid:Math.abs(position.getX(i)-mid)<.012,skull:part===cat.face&&skinWeight.getX(i)>.98&&/Bone\.?004$/.test(name)});}});
    const most=(list,f)=>list.reduce((a,v)=>Math.max(a,f(v)),-9),head=skin.filter(v=>v.skull),paw=most(skin.filter(v=>/paw3/.test(v.name)),v=>v.p.z),back=-most(skin,v=>-v.p.z),rump=most(skin.filter(v=>v.mid),v=>v.p.y);
    const ahead=(paw-nose)/(paw-back),chin=-most(head,v=>-v.p.y)/rump,crown=most(head.filter(v=>v.mid),v=>v.p.y)/rump,part=x=>`${(x*100).toFixed(0)} %`;
    assert.ok(ahead>.18&&ahead<.30,`${at} s: her paws are ${part(ahead)} ahead of her nose`);
    assert.ok(chin>.10&&chin<.30&&crown>.40&&crown<.60,`${at} s: chin at ${part(chin)}, crown at ${part(crown)} of her rump`);
    // The line of her back, every 2 cm from behind the ears to the loin: never over the straight one, and nowhere a notch.
    const top=[];for(const v of skin)if(v.mid){const k=Math.round((nose-v.p.z)*50);if(k>0)top[k]=Math.max(top[k]??0,v.p.y*1000);}
    const ears=5,loin=13;for(let k=ears;k<=loin;k++){const line=top[ears]+(top[loin]-top[ears])*(k-ears)/(loin-ears);assert.ok(top[k]<line+4,`${at} s: ${k*2} cm behind her nose her back stands ${(top[k]-line).toFixed(0)} mm out`);assert.ok(top[k]>top[k-1]-14,`${at} s: ${k*2} cm behind her nose the line of her back falls by ${(top[k-1]-top[k]).toFixed(0)} mm`);}
    // Fore legs: the elbow lies near the floor, and the leg rises only behind it.
    const {paw1_L:s,paw2_L:e,palm_L:w}=Object.fromEntries(['paw1_L','paw2_L','palm_L'].map(n=>[n,cat.rig.bones[n].position])),straight=w.y+(s.y-w.y)*(w.z-e.z)/(w.z-s.z);
    assert.ok(e.y<straight-.010,`${at} s: her elbow is ${((e.y-straight)*1000).toFixed(0)} mm over the line from wrist to shoulder`);
  }
});
test('across her breast, where the head goes over into the body, the hair does not grow short in a line',async()=>{
  const {cat}=(await create()).dress,{position,coat}=cat.skins[cat.face].geometry.attributes,rows=new Map();
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i)-.165,z=position.getZ(i)-.030,s=y*.685+z*.728;if(Math.abs(x)>.02||z*.685-y*.728<.02||s<.028||s>.064)continue;
    const row=Math.floor((s-.028)/.006);(rows.get(row)??rows.set(row,[]).get(row)).push(coat.getX(i));
  }
  const hair=[...rows].sort((a,b)=>a[0]-b[0]).map(([,r])=>r.reduce((a,b)=>a+b,0)/r.length);
  assert.equal(hair.length,6);assert.ok(Math.min(...hair)>.85*Math.max(...hair),`hair from the breast up: ${hair.map(h=>h.toFixed(2)).join(' ')}`);
});
test('no fold runs across her neck where the head goes over into the breast, half way down the stretch or right down in it',async()=>{
  const all=await create(),{cat}=all.dress,mesh=cat.skins[cat.face],pos=mesh.geometry.attributes.position,tri=mesh.geometry.index.array;play(all,{},1);
  // The skin between breast and jaw, as the shape was drawn: neighbouring facets there share one direction, but for the soft crease behind a skull that is drawn in.
  const along=new Vector3(0,.685,.728).normalize(),root=new Vector3(0,.165,.030),key=i=>[pos.getX(i),pos.getY(i),pos.getZ(i)].map(v=>Math.round(v*1e5)).join();
  for(const at of [.95,3.6]){
    play(all,t=>({mode:'stretch',actionTime:t,remaining:8-t}),at);cat.rig.skeleton.update();
    const skin=Array.from({length:pos.count},(_,i)=>mesh.getVertexPosition(i,new Vector3())),edges=new Map();
    for(let t=0;t<tri.length;t+=3){
      const f=[tri[t],tri[t+1],tri[t+2]],s=f.map(i=>new Vector3().fromBufferAttribute(pos,i).sub(root)),far=s.map(q=>q.dot(along));if(Math.min(...far)<.062||Math.max(...far)>.090)continue;
      const n=skin[f[1]].clone().sub(skin[f[0]]).cross(skin[f[2]].clone().sub(skin[f[0]])).normalize();
      for(let k=0;k<3;k++){const e=[key(f[k]),key(f[(k+1)%3])].sort().join('|');(edges.get(e)??edges.set(e,[]).get(e)).push(n);}
    }
    const bends=[...edges.values()].filter(e=>e.length===2).map(([a,b])=>a.angleTo(b)*180/Math.PI),worst=Math.max(...bends);
    assert.ok(bends.length>2000,`only ${bends.length} edges looked at`);assert.ok(worst<50,`${at} s into the stretch her neck is folded by ${worst.toFixed(0)} degrees`);
  }
});
test('on level floor she takes long steps, and a planted paw stays where it is',async()=>{
  const all=await create(),{dress}=all,{bones}=dress.cat.rig,far={},paws=['paw3_L','paw3_R','feet_L','feet_R'];let last=null,slide=0,rump=[9,-9];
  play(all,{},1);play(all,t=>({moving:true,walkDistance:.26*t}),6,t=>{
    if(t<2)return;const now=Object.fromEntries(paws.map(n=>[n,bones[n].position.clone().multiplyScalar(SIZE)]));
    for(const n of paws){const z=now[n].z,f=far[n]??=[9,-9];f[0]=Math.min(f[0],z);f[1]=Math.max(f[1],z);if(last&&now[n].y<.0125&&last[n].y<.0125)slide=Math.max(slide,Math.abs(z-last[n].z+.26/60)*1000);}
    const y=bones.pelvis.position.y*SIZE;rump=[Math.min(rump[0],y),Math.max(rump[1],y)];last=now;
  });
  assert.ok(slide<.6,`a planted paw slides ${slide.toFixed(2)} mm in one picture`);
  for(const n of paws)assert.ok(far[n][1]-far[n][0]>.24,`${n} goes only ${((far[n][1]-far[n][0])*1000).toFixed(0)} mm to and fro`);
  assert.ok(dress.cat.rig.rest.pelvis.y*SIZE-rump[0]<.024&&rump[1]-rump[0]<.010,'she must not crouch as she walks, nor bounce');
});
test('walking she sets left and right almost on one line, carries her head straight along it, and her back hangs a little',async()=>{
  const all=await create(),{dress}=all,{cat}=dress,{bones,rest}=cat.rig,mid=rest.pelvis.x,mm=x=>x*SIZE*1000,paws=['paw3_L','paw3_R','feet_L','feet_R'],E=new Euler();
  const beside=n=>Math.abs(mm(bones[n].position.x-mid));let head=0,look=0,off=0,near=99;play(all,{},1);
  assert.ok(paws.every(n=>beside(n)>45),'standing from the first she has her paws under her shoulders and hips');
  play(all,t=>({moving:true,walkDistance:.26*t}),6,t=>{
    if(t<2)return;
    for(const n of ['Bone.002','neck','Bone.004'])head=Math.max(head,beside(n));
    E.setFromQuaternion(bones['Bone.004'].quaternion,'YXZ');look=Math.max(look,Math.abs(E.y),Math.abs(E.z));
    for(const n of paws)if(bones[n].position.y*SIZE<.0125)off=Math.max(off,beside(n));
    // Where one swings past the other that stands there, it goes round it.
    for(const [a,b] of [paws.slice(0,2),paws.slice(2)])if(Math.abs(bones[a].position.z-bones[b].position.z)*SIZE<.02)near=Math.min(near,mm(bones[a].position.x-bones[b].position.x));
  });
  assert.ok(head<1,`breast, neck or head go ${head.toFixed(1)} mm to the side`);assert.ok(look<.01,`her head turns by ${(look*57.3).toFixed(1)} degrees`);
  assert.ok(off<14,`a paw stands ${off.toFixed(0)} mm beside the line`);assert.ok(near>42,`two paws pass each other ${near.toFixed(0)} mm apart, from middle to middle`);
  // The line of her back between the rump and the shoulder blades, and under the straight one that joins them.
  const skin=cat.skins[1-cat.face],top=[];skin.skeleton.update();
  for(let i=0;i<skin.geometry.attributes.position.count;i++){skin.getVertexPosition(i,point);if(Math.abs(point.x-mid)<.02&&point.z>-.15&&point.z<.045){const k=Math.round((point.z+.15)/.0075);top[k]=Math.max(top[k]??0,mm(point.y));}}
  const [rump,blades]=[Math.max(...top.slice(0,8)),Math.max(...top.slice(18))],low=Math.min(...top.slice(8,18));
  assert.ok(low<Math.min(rump,blades)-5&&low>Math.min(rump,blades)-25,`rump at ${rump.toFixed(0)}, loin at ${low.toFixed(0)}, blades at ${blades.toFixed(0)} mm`);
  // She stops, and leaves her paws where they came down.
  play(all,{walkDistance:.26*6},1.5);assert.ok(paws.every(n=>beside(n)<42),`stopped, her paws stand ${paws.map(n=>beside(n).toFixed(0)).join(', ')} mm beside the line`);
});
test('walking, her head goes down as a fore paw comes to stand and up as the other passes it, a centimetre in all',async()=>{
  // Measured on a film of a cat walking towards the camera: 1 to 2 cm, lowest .07 s after the paw is down, once with every step.
  const all=await create(),{dress}=all,{bones}=dress.cat.rig,mm=n=>bones[n].position.y*SIZE*1000,down={},rows=[];play(all,{},1);
  play(all,t=>({moving:true,walkDistance:.26*t}),7,t=>{
    if(t<2)return;let landed=false;for(const n of ['paw3_L','paw3_R']){const on=bones[n].position.y*SIZE<.0150;landed||=on&&down[n]===false;down[n]=on;}
    rows.push({t,y:mm('Bone.004'),landed});
  });
  const high=Math.max(...rows.map(r=>r.y)),low=Math.min(...rows.map(r=>r.y));assert.ok(high-low>8&&high-low<12,`her head goes ${(high-low).toFixed(1)} mm up and down`);
  const lows=rows.filter((r,i)=>i>5&&i<rows.length-6&&rows.slice(i-5,i+6).every(o=>o.y>=r.y)),steps=rows.filter(r=>r.landed);
  assert.ok(lows.length>=5&&lows.length<=7,`${lows.length} dips in 5 s`);
  for(const s of steps.slice(0,-1)){const after=lows.find(l=>l.t>=s.t-.05);assert.ok(after&&after.t-s.t<.2,`the paw is down at ${s.t.toFixed(2)} s, her head at ${after?.t.toFixed(2)}`);}
  // Standing again she holds it still.
  const held=[];play(all,{walkDistance:.26*7},4,t=>{if(t>3)held.push(mm('Bone.004'));});assert.ok(Math.max(...held)-Math.min(...held)<1,`standing, her head still goes ${(Math.max(...held)-Math.min(...held)).toFixed(1)} mm`);
});
test('on the floor before the stairs she walks as she does elsewhere: on one line, her head straight along it and dipping',async()=>{
  const all=await create(),{root,dress}=all,{bones,rest}=dress.cat.rig,mid=rest.pelvis.x,trip=stairTrip(1,2,{fromZ:CAT_PORT.walkZ,toZ:CAT_PORT.walkZ}),dt=1/60,step=.4*dt;let off=0,head=0,time=0;const height=[];
  for(let t=step;t<trip.flights[0].t0-1;t+=step){
    dress.release();const {poseRoot}=root.userData.cabin;poseRoot.position.set(0,0,0);poseRoot.quaternion.identity();const {stairWeight}=poseCatPath(root,trip,t,time+=dt,dt);dress.update({dt,time,mode:'idle',moving:true,actionTime:time,onStairs:{trip,t}});
    if(t<.8||stairWeight)continue;height.push(bones['Bone.004'].position.y*SIZE*1000);head=Math.max(head,Math.abs(bones['Bone.004'].position.x-mid)*SIZE*1000);
    for(const n of ['paw3_L','paw3_R','feet_L','feet_R'])if(bones[n].position.y*SIZE<.0125)off=Math.max(off,Math.abs(bones[n].position.x-mid)*SIZE*1000);
  }
  const dip=Math.max(...height)-Math.min(...height);
  assert.ok(height.length>100);assert.ok(off<20,`a paw stands ${off.toFixed(0)} mm beside the line`);assert.ok(head<1,`her head goes ${head.toFixed(1)} mm to the side`);assert.ok(dip>7&&dip<12,`her head goes ${dip.toFixed(1)} mm up and down`);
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
test('she steps on to the stairs and off them in the middle of a stride, and no paw jumps',async()=>{
  // Whatever paw is in the air as she comes; the flight up starts 1.2 m from there, the one down 3.2 m.
  for(const [from,to] of [[1,0],[1,2]])for(const start of [0,.13,.26]){
    const all=await create(),{root,dress}=all,trip=stairTrip(from,to,{fromZ:CAT_PORT.walkZ,toZ:CAT_PORT.walkZ}),f=trip.frame(0),yaw=Math.atan2(f.dx,f.dz),dt=1/60,step=.26*dt;let time=0,way=start,last=null,most=0,where=0;
    const see=t=>{const now=['paw3_L','paw3_R','feet_L','feet_R'].map(n=>dress.cat.rig.bones[n].getWorldPosition(new Vector3()));if(last)now.forEach((p,i)=>{const d=p.distanceTo(last[i])*1000;if(d>most){most=d;where=t;}});last=now;};
    for(let x=-.9+step;x<1e-9;x+=step){
      dress.release();root.position.set(f.x+f.dx*x,f.y,f.z+f.dz*x);const o={dt,time:time+=dt,actionTime:time,remaining:100,yaw,headingControlled:true,mode:'idle',moving:true,walkDistance:way+=step};
      animateCabinLucy(root,dress.leading(o));dress.update(o);if(x>-.3)see(x);
    }
    enterCatPath(root,trip,step,dress.led(way+step),dress.fading());
    for(let t=step;t<trip.length;t+=step){
      if(start&&t>trip.flights[0].t0+.6)break;
      dress.release();const {poseRoot}=root.userData.cabin;poseRoot.position.set(0,0,0);poseRoot.quaternion.identity();poseCatPath(root,trip,t,time+=dt,dt);dress.update({dt,time,mode:'idle',moving:true,actionTime:time,onStairs:{trip,t}});see(t);
    }
    assert.ok(most<34,`${from} to ${to}, ${start} m into her stride: a paw goes ${most.toFixed(0)} mm in one picture at ${where.toFixed(2)} m`);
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
