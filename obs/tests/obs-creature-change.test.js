import {HEIGHT} from '../src/obs/figure-size.js';
import {setFigureHeight} from '../src/obs/figure-scale.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {Group,Matrix4,Mesh,MeshStandardMaterial,ShaderLib,SphereGeometry,Vector3} from 'three';
import {crewHead} from './support/head.js';
import {flat} from '../src/obs/creature-match.js';
import {loadActor,surface} from './creature-rig.js';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {incidentFrame,DECK_Y,filmTime,screenTime} from '../src/obs/curtis-incident.js';
import {FRAME,playArms} from './support/arm-play.js';

// Use the same Three installation as Vite for the shared study outside obs.
const hook=registerHooks({resolve(id,context,next){
  return next(id,id==='three'||id.startsWith('three/')?{...context,parentURL:import.meta.url}:context);
}});
const {createCurtisChange,CHANGED_AT}=await import('../src/obs/creature-change.js').finally(()=>hook.deregister());
const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));

async function figure(){
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}));
  // Only the head scan is a placeholder. The body, joints and hide are real.
  const face=new Mesh(new SphereGeometry(),new MeshStandardMaterial());
  face.name='Milo scanned head';face.geometry.morphAttributes={position:[],normal:[]};
  root.userData.head.scale.setScalar(.055);
  root.userData.head.userData.faceForward=0;root.userData.head.add(face);
  const actor=await loadActor(),carrier=new Group();
  carrier.add(root,actor.group);
  setFigureHeight(root,HEIGHT.curtis);
  // Prepared at the origin, then placed in the cabin, as the cast does it.
  const change=createCurtisChange(root,actor);
  carrier.position.set(3.85,DECK_Y,1.4);carrier.rotation.y=-Math.PI/2;carrier.updateMatrixWorld(true);
  return {root,actor,carrier,change};
}
const NAMES=['pelvis','spine2','chest','neck','head','R_shoulder','R_elbow','R_wrist','L_elbow','L_wrist','R_knee','L_knee','R_ankle','L_ankle'];
const action=(frame,t)=>({gait:pursuitGait(frame,t),acts:{toward:1},look:new Vector3(0,1.5,3),menace:0});

test('every joint passes from Curtis to the creature without a jump',async()=>{
  const {root,actor,change}=await figure(),c=actor.creature,fps=60;
  let last=null,handed=false;
  for(let i=0,from=screenTime(7.26);i<=(screenTime(CHANGED_AT)-from+.4)*fps;i++){
    const t=filmTime(from+i/fps),frame=incidentFrame(t);
    if(t<CHANGED_AT)change.render(frame,t,action(frame,t));
    else{change.finish();actor.pose(t,action(frame,t));handed=true;}
    const now=Object.fromEntries(NAMES.map(n=>[n,c.P[n].clone()]));
    for(const n of NAMES)assert.ok(Number.isFinite(now[n].lengthSq()),n+' is lost at '+t.toFixed(2));
    if(last&&frame.phase>.05)for(const n of NAMES){
      const speed=now[n].distanceTo(last[n])*fps;
      assert.ok(speed<4,n+' moves at '+speed.toFixed(1)+' m/s at '+t.toFixed(2));
    }
    last=now;
  }
  assert.ok(handed);
  assert.ok(!root.visible&&actor.group.visible);
});

test('until his own arms are gone they bend only as arms do',async()=>{
  const {root,change}=await figure();
  playArms('the change',root,function*(){
    for(let s=screenTime(7.26);s<screenTime(12.3);s+=FRAME){const t=filmTime(s),frame=incidentFrame(t);if(frame.phase>=1.97)return;change.render(frame,t,action(frame,t));yield t;}
  }());
});

test('screaming over his arm he holds it as a man can, without a jump, and is bent over it when the change takes him',async()=>{
  const {root,change}=await figure(),{CURTIS_VOICE}=await import('../src/obs/milo-voice.js'),{shoutAt}=await import('../src/obs/crew-speech.js'),{lines}=await import('../src/obs/incident-lines.js');
  const shout=clock=>{const line=lines.find(l=>CURTIS_VOICE[l[5]]&&l[2]==='CURTIS'&&clock>l[0]-.15&&clock<l[1]+.25);return line?shoutAt(CURTIS_VOICE[line[5]].mouth,clock-line[0]):0;};
  const head=root.userData.head;let last=null,least=9,most=-9;
  playArms('the screams',root,function*(){
    for(let s=1;s<screenTime(7.1);s+=FRAME){
      const t=filmTime(s),frame={...incidentFrame(t),shout:shout(s)};change.render(frame,t,action(frame,t));
      const q=head.quaternion.clone();if(last)assert.ok(q.angleTo(last)/FRAME<9,`his head turns at ${(q.angleTo(last)/FRAME).toFixed(1)} rad/s at ${s.toFixed(2)} s`);last=q;
      least=Math.min(least,head.rotation.x);most=Math.max(most,head.rotation.x);yield s;
    }
  }());
  assert.ok(most-least>.5,`he throws his head up to scream (${(most-least).toFixed(2)} rad)`);
  const frame=incidentFrame(7.15);assert.equal(frame.agony,1);assert.equal(frame.swell,0);assert.equal(frame.grip,1);assert.equal(frame.tear,0);
});

test('the growing body stands on the deck, and only the creature is left afterwards',async()=>{
  const {root,actor,change}=await figure();
  for(const t of [10.6,11.0,11.4,11.8,12.3]){
    const frame=incidentFrame(t);change.render(frame,t,action(frame,t));
    if(frame.phase<1.6)continue;
    const y=Math.min(...surface(actor,{step:5}).map(p=>p.y));
    assert.ok(y>-.06&&y<.05,'lowest point '+y.toFixed(3)+' m at '+t);
  }
  // A fight can begin without the film: the preview and a retry both do.
  change.prepare();root.visible=true;change.finish();
  assert.ok(!root.visible&&actor.group.visible);
  for(const n of actor.creature.order)assert.equal(actor.creature.stretch[n],1);
  // A retry of the film brings him back.
  change.render(incidentFrame(7.3),7.3,action(incidentFrame(7.3),7.3));
  assert.ok(root.visible);
  change.finish();assert.ok(!root.visible);
});

const compiled=material=>{
  const shader={uniforms:{},vertexShader:ShaderLib.physical.vertexShader,fragmentShader:ShaderLib.physical.fragmentShader};
  material.onBeforeCompile(shader,{});return shader;
};
test('the change passes over both on one clock and ends at his mouth, leaving the crew alone',async()=>{
  const crew=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),{root,actor,change}=await curtis();
  assert.equal(crew.userData.bodySkin.geometry.attributes.changeAt,undefined,'the shared body was marked');
  const his=compiled(root.userData.bodySkin.material),its=compiled(actor.creature.body.material);
  assert.ok(!compiled(crew.userData.bodySkin.material).uniforms.changePhase,'the crew would change as well');
  assert.equal(his.uniforms.changePhase,its.uniforms.changePhase);
  change.render(incidentFrame(9),9,action(incidentFrame(9),9));assert.ok(his.uniforms.changePhase.value<1);
  change.finish();assert.ok(his.uniforms.changePhase.value>2);
  // Right hand, trunk, crown, then the lips.
  const {position,changeAt}=actor.creature.body.geometry.attributes,when=(x,y,z,r)=>{
    let sum=0,n=0;const p=new Vector3(),q=new Vector3(x,y,z);
    for(let i=0;i<position.count;i++)if(p.fromBufferAttribute(position,i).distanceTo(q)<r){sum+=changeAt.getW(i);n++;}
    assert.ok(n>5,'no skin at '+[x,y,z]);return sum/n;
  };
  const R=actor.creature.rest,order=[when(...R.R_wrist,.14),when(...R.chest,.45),when(0,1.79,.82,.09),when(0,1.47,1.05,.07)];
  for(let i=1;i<order.length;i++)assert.ok(order[i]>order[i-1]+.02,'changed in the order '+order.map(x=>x.toFixed(2)));
  for(let i=0;i<changeAt.count;i++)assert.ok(changeAt.getW(i)<1.86,'done before the shot of his face is over');
});

// Curtis himself: his own head and body, as the cabin has them.
async function curtis(){
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),crewHead('curtis'),{build:{lean:true}}),actor=await loadActor(),carrier=new Group();
  carrier.add(root,actor.group);setFigureHeight(root,HEIGHT.curtis);carrier.updateMatrixWorld(true);
  return {root,actor,carrier,change:createCurtisChange(root,actor)};
}
// The sums of the graphics card (creature-change.js), done here: where the hide is drawn before any of it has taken its own
// form, and where his own skin is.
function skins({root,actor}){
  const hide=actor.creature.body,g=hide.geometry,{changeBones,hisFace}=compiled(hide.material).uniforms,data=changeBones.value.image.data;
  const row=k=>new Matrix4().fromArray(data,k*16),sum=(point,bones,weights,i,rows)=>{const out=new Vector3(),q=new Vector3();for(let k=0;k<4;k++){const w=weights.array[i*4+k];if(w)out.addScaledVector(q.copy(point).applyMatrix4(rows[bones.array[i*4+k]]),w);}return out;};
  const rows=Array.from({length:data.length/16},(_,k)=>row(k)),B={array:flat(g.attributes.skinIndex)},W={array:flat(g.attributes.skinWeight)},{hisPosition:P,hisBones,hisWeights,hisBlink:L,hisJaw:J}=g.attributes,{x:blink,y:jaw}=hisFace.value;
  const hidden=i=>{const p=new Vector3().fromBufferAttribute(P,i).addScaledVector(new Vector3().fromBufferAttribute(L,i),blink).addScaledVector(new Vector3().fromBufferAttribute(J,i),jaw);return sum(sum(p,hisBones,hisWeights,i,rows),B,W,i,rows);};
  const into=actor.creature.group.matrixWorld.clone().invert(),own=mesh=>i=>{const {carryBones,carryWeights}=mesh.geometry.attributes;return sum(mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld).applyMatrix4(into),carryBones,carryWeights,i,rows);};
  return {hide,hidden,own,body:root.userData.bodySkin,face:root.userData.head.userData.face};
}
test('the hide begins as his own skin, one unbroken surface laid on him point by point',async()=>{
  const it=await curtis(),f=incidentFrame(7.25);it.change.render(f,7.25,action(f,7.25));
  const {hide,hidden}=skins(it),{index}=hide.geometry,at=new Map(),place=i=>at.get(i)??at.set(i,hidden(i)).get(i),long=[];
  for(let t=0;t<index.count;t+=21){const [a,b]=[index.getX(t),index.getX(t+1)];long.push(place(a).distanceTo(place(b))*1120);}
  long.sort((a,b)=>a-b);
  // (made from other skins than these the places would lie all over him: run human-state.mjs and from-curtis.py again)
  assert.ok(long[Math.floor(long.length*.99)]<60,`neighbours lie up to ${long[Math.floor(long.length*.99)].toFixed()} mm apart`);
  assert.ok(long[long.length>>1]<9,`${long[long.length>>1].toFixed(1)} mm from point to point`);
  // most of it knows its place on him: all but his feet, which are in his boots
  const {hisBones}=hide.geometry.attributes,rest=2*it.actor.creature.order.length;let known=0;for(let i=0;i<hisBones.count;i++)if(hisBones.getX(i)>=rest)known++;
  assert.ok(known/hisBones.count>.95,`${(known/hisBones.count*100).toFixed()} %`);
});
test('where the change arrives the hide lies on his own skin, on his arm, his trunk and his face: nothing gapes or stands off',async()=>{
  const it=await curtis();
  for(const t of [8.05,8.6,10.2,10.6,10.86,10.95]){
    const f=incidentFrame(t);it.change.render(f,t,action(f,t));it.root.updateMatrixWorld(true);
    const {hide,hidden,own,body,face}=skins(it),points=[],off=[];
    for(let i=0;i<hide.geometry.attributes.changeAt.count;i++)if(Math.abs(f.phase-hide.geometry.attributes.changeAt.getW(i))<.05)points.push(hidden(i));
    for(const mesh of [body,face]){
      const place=own(mesh),{changeAt}=mesh.geometry.attributes,drawn=new Set(mesh.geometry.index.array),near=[];for(const i of drawn)if(Math.abs(f.phase-changeAt.getW(i))<.02)near.push(i);
      const step=Math.max(1,Math.floor(near.length/160));for(let k=0;k<near.length;k+=step){const p=place(near[k]);let least=9;for(const q of points)least=Math.min(least,q.distanceToSquared(p));off.push(Math.sqrt(least)*1120);}
    }
    off.sort((a,b)=>a-b);if(off.length<20)continue;
    // (from a point to the nearest point of a mesh of some 8 mm)
    assert.ok(off[Math.floor(off.length*.9)]<16,`${off[Math.floor(off.length*.9)].toFixed(1)} mm off his skin at ${t}`);
  }
  // The one is given up only where the other is there already, and along no ragged edge.
  const his=compiled(it.root.userData.bodySkin.material).fragmentShader.match(/if\(vChange\.w>([-.\d]+)\)discard/),its=compiled(it.actor.creature.body.material).fragmentShader.match(/if\(vChange\.w<([-.\d]+)\)discard/);
  assert.ok(his&&its&&+its[1]<+his[1]-.02,'a gap between the two');
});
test('his eyes are shut before the change comes to them, and it is not his that open again',async()=>{
  const it=await curtis(),{head}=it.root.userData,c=it.actor.creature,lid=()=>{const q=c.D.L_up.clone().premultiply(c.D.head.clone().invert());return 2*Math.acos(Math.min(1,Math.abs(q.w)))*180/Math.PI;};
  const at=t=>{const f=incidentFrame(t);it.change.render(f,t,action(f,t));return f.shot;};
  at(10.6);assert.equal(head.userData.growth.blink,1,'shut as it reaches his face');
  at(11.6);assert.ok(lid()>30,`its own lids are down as well (${lid().toFixed()} degrees)`);
  assert.equal(at(CHANGED_AT-.05),'face');assert.ok(lid()<20,`and open at last, while one looks at his face (${lid().toFixed()} degrees)`);
});
test('boils come up all over him, on his own skin before it goes and on what follows, and are gone when it is done',async()=>{
  const it=await curtis(),{root,actor}=it,his=[root.userData.bodySkin,root.userData.head.userData.face].map(m=>compiled(m.material)),its=compiled(actor.creature.body.material);
  const boils=shader=>shader.vertexShader.match(/vec2 changeBoils[\s\S]*?\n  }/)[0];
  for(const shader of [...his,its]){assert.equal(boils(shader),boils(its),'the same on both, or they would jump as the one takes over');assert.match(shader.fragmentShader,/changeBoils\(vChange\.xyz,vBoilAge\)/);assert.match(shader.fragmentShader,/dFdx\(boilHigh\)/);}
  // The place in the skin they hang on is the same as well: a point of the hide and the place of him it lies on.
  const {hisPosition,hisBones,changeAt}=actor.creature.body.geometry.attributes,head=2*actor.creature.order.length+root.userData.bodySkin.skeleton.bones.length;let most=0;
  for(let i=0;i<changeAt.count;i+=7){const unit=hisBones.getX(i)===head?.055:1;most=Math.max(most,Math.hypot(changeAt.getX(i)-hisPosition.getX(i)*unit,changeAt.getY(i)-hisPosition.getY(i)*unit,changeAt.getZ(i)-hisPosition.getZ(i)*unit));}
  assert.ok(most<.032,`${(most*1000).toFixed()} mm apart`);   // (but for the walls of the mouth, behind the lips)
});
