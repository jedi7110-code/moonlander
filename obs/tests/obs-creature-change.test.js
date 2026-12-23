import {HEIGHT} from '../src/obs/figure-size.js';
import {setFigureHeight} from '../src/obs/figure-scale.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {Group,Mesh,MeshStandardMaterial,ShaderLib,SphereGeometry,Vector3} from 'three';
import {loadActor,surface} from './creature-rig.js';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {incidentFrame,DECK_Y} from '../src/obs/curtis-incident.js';
import {FRAME,playArms} from './support/arm-play.js';

// Use the same Three installation as Vite for the shared study outside obs.
const hook=registerHooks({resolve(id,context,next){
  return next(id,id==='three'||id.startsWith('three/')?{...context,parentURL:import.meta.url}:context);
}});
const {createCurtisChange}=await import('../src/obs/creature-change.js').finally(()=>hook.deregister());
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
  for(let i=0;i<=5.6*fps;i++){
    const t=7.26+i/fps,frame=incidentFrame(t);
    if(frame.phase<2)change.render(frame,t,action(frame,t));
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
    for(let t=7.26;t<12.3;t+=FRAME){const frame=incidentFrame(t);if(frame.phase>=1.97)return;change.render(frame,t,action(frame,t));yield t;}
  }());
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

test('the front tears both bodies on one clock and ends at his mouth, leaving the crew alone',async()=>{
  const crew=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),{root,actor,change}=await figure();
  assert.equal(crew.userData.bodySkin.geometry.attributes.changeAt,undefined,'the shared body was marked');
  const compiled=material=>{
    const shader={uniforms:{},vertexShader:ShaderLib.physical.vertexShader,fragmentShader:ShaderLib.physical.fragmentShader};
    material.onBeforeCompile(shader,{});return shader;
  };
  const his=compiled(root.userData.bodySkin.material),its=compiled(actor.creature.body.material);
  assert.ok(!compiled(crew.userData.bodySkin.material).uniforms.changePhase,'the crew would tear as well');
  assert.match(his.fragmentShader,/changeAge>[.\d]+\)discard/);assert.match(its.fragmentShader,/changeAge<[.\d]+\)discard/);
  assert.equal(his.uniforms.changePhase,its.uniforms.changePhase);
  change.render(incidentFrame(9),9,action(incidentFrame(9),9));assert.ok(his.uniforms.changePhase.value<1);
  change.finish();assert.ok(his.uniforms.changePhase.value>2);
  // Right hand, trunk, crown, then the lips.
  const {position,changeAt}=actor.creature.body.geometry.attributes,when=(x,y,z,r)=>{
    let sum=0,n=0;const p=new Vector3(),q=new Vector3(x,y,z);
    for(let i=0;i<position.count;i++)if(p.fromBufferAttribute(position,i).distanceTo(q)<r){sum+=changeAt.getW(i);n++;}
    assert.ok(n>5,'no skin at '+[x,y,z]);return sum/n;
  };
  const R=actor.creature.rest,order=[when(...R.R_wrist,.14),when(...R.pelvis,.35),when(0,1.79,.82,.09),when(0,1.47,1.05,.07)];
  for(let i=1;i<order.length;i++)assert.ok(order[i]>order[i-1]+.02,'torn in the order '+order.map(x=>x.toFixed(2)));
  // At the same depth the front runs down his face, from the brow to the lips.
  const face=[when(0,1.68,1.05,.05),when(0,1.50,1.05,.05)];
  assert.ok(face[1]>face[0]+.01,'face torn in the order '+face.map(x=>x.toFixed(3)));
});
