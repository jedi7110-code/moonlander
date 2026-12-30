// Curtis in the observation room: into the creature at the press of a key, and back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {Group,Mesh,MeshStandardMaterial,PerspectiveCamera,SphereGeometry} from 'three';
import {loadActor} from './creature-rig.js';
import {createMilo} from '../src/obs/characters.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {pursuitGait} from '../src/obs/incident-gait.js';
import {createCrewIdle} from '../src/obs/crew-idle.js';
import {HEIGHT} from '../src/obs/figure-size.js';
import {setFigureHeight} from '../src/obs/figure-scale.js';
import {CHANGE,createCreatureIdle,createCurtisForm,snapshot} from '../src/obs/curtis-form.js';

const hook=registerHooks({resolve(id,context,next){return next(id,id==='three'||id.startsWith('three/')?{...context,parentURL:import.meta.url}:context);}});
const {createCurtisChange}=await import('../src/obs/creature-change.js').finally(()=>hook.deregister());
const bytes=await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));
const dice=(seed=7)=>()=>(seed=(seed*16807)%2147483647)/2147483647;
const NAMES=['pelvis','spine2','chest','neck','head','R_shoulder','R_elbow','R_wrist','L_elbow','L_wrist','R_knee','L_knee','R_ankle','L_ankle'];

async function stand({load}={}){
  const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()})),face=new Mesh(new SphereGeometry(),new MeshStandardMaterial());
  face.name='Milo scanned head';face.geometry.morphAttributes={position:[],normal:[]};
  root.userData.head.scale.setScalar(.055);root.userData.head.userData.faceForward=0;root.userData.head.add(face);
  setFigureHeight(root,HEIGHT.curtis);
  const neutral=snapshot(root),idle=createCrewIdle(root,{random:dice()}),stage=new Group(),camera=new PerspectiveCamera(),states=[];stage.add(root);camera.position.set(1.4,1.2,3.4);
  let actor=null,fetched=0,moved=0;
  const form=createCurtisForm({stage,root,man:{update:dt=>{moved++;return idle.update(dt);}},neutral,createChange:createCurtisChange,onForm:s=>states.push(s),
    async loadCreature(){fetched++;await load?.(fetched);actor=await loadActor();return {actor,idle:createCreatureIdle(actor,{pursuitGait,random:dice(3)})};}});
  const run=(seconds,each)=>{for(let i=0;i<seconds*60;i++){form.update(1/60,camera);stage.updateMatrixWorld(true);if(each?.(i)===false)return;}};
  return {root,form,run,states,get actor(){return actor;},get fetched(){return fetched;},get moved(){return moved;}};
}
const ends=root=>[root.userData.head,...root.userData.arms.flatMap(a=>[a.arm,a.elbow,a.hand]),...root.userData.legs.map(l=>l.boot)];
const places=root=>ends(root).map(o=>o.getWorldPosition(o.position.clone()));

test('he becomes the creature and himself again, as often as the key is pressed, fetching it once',async()=>{
  const f=await stand();f.run(2);assert.equal(f.fetched,0,'not fetched before it is asked for');
  for(let round=0;round<2;round++){
    const watch=f.root.userData.watch?.group?.visible;
    await f.form.toggle();assert.equal(f.form.state,'becoming');assert.ok(f.form.busy&&f.form.creature);
    await f.form.toggle();assert.equal(f.form.state,'becoming','a second press meanwhile does nothing');
    f.run(CHANGE.lead+CHANGE.takes+.1);
    assert.equal(f.form.state,'creature');assert.equal(f.form.grown,1);assert.ok(!f.form.busy&&!f.root.visible&&f.actor.group.visible);
    f.run(3);await f.form.toggle();assert.equal(f.form.creature,false);
    f.run(12,()=>f.form.state!=='man');
    assert.equal(f.form.state,'man');assert.equal(f.form.grown,0);assert.ok(!f.form.busy&&f.root.visible&&!f.actor.group.visible);
    assert.equal(f.root.userData.watch?.group?.visible,watch,'his watch is on his wrist again');
  }
  assert.equal(f.fetched,1);assert.deepEqual(f.states,['becoming','returning','becoming','returning']);
  // And he is the man he was: to the millimetre where he would stand who had never been anything else.
  f.run(1);const other=await stand();other.run(f.moved/60);assert.equal(other.moved,f.moved);
  const now=places(f.root),was=places(other.root);now.forEach((p,i)=>assert.ok(p.distanceTo(was[i])<.002,`${ends(f.root)[i].name||i}: ${p.distanceTo(was[i])} m`));
});
test('nothing jumps on the way there or back, whatever he was doing when it was pressed',async()=>{
  for(const after of [.5,7.7]){
    const f=await stand();f.run(after);await f.form.toggle();
    let man=places(f.root),creature=null,state='man';
    const watch=()=>{
      if(f.root.visible){
        // Only until the front has left him his own arms: afterwards they are the creature's to move.
        const now=places(f.root),mine=f.form.grown===0;
        if(man&&mine)now.forEach((p,i)=>assert.ok(p.distanceTo(man[i])*60<4.2,`${f.form.state}: part ${i} at ${(p.distanceTo(man[i])*60).toFixed(1)} m/s`));
        man=mine?now:null;
      }else man=null;
      if(f.actor.group.visible){
        const {P}=f.actor.creature,now=NAMES.map(n=>P[n].clone());
        if(creature)now.forEach((p,i)=>{const v=p.distanceTo(creature[i])*60;assert.ok(v<(f.form.state==='returning'?4*CHANGE.back:4),`${state} > ${f.form.state}: ${NAMES[i]} at ${v.toFixed(1)} m/s`);});
        creature=now;
      }else creature=null;
      state=f.form.state;
    };
    f.run(CHANGE.lead+CHANGE.takes+1.5,watch);assert.equal(f.form.state,'creature');
    await f.form.toggle();f.run(9,watch);assert.equal(f.form.state,'man');
  }
});
test('if the creature cannot be fetched he stays himself, and the key works the next time',async()=>{
  const f=await stand({load:n=>{if(n===1)throw new Error('offline');}});
  const asked=f.form.toggle();assert.ok(f.form.loading&&f.form.busy);await assert.rejects(asked,/offline/);
  assert.equal(f.form.state,'man');assert.ok(!f.form.busy);f.run(.2);
  await f.form.toggle();assert.equal(f.form.state,'becoming');
});
test('left alone the creature glares and strikes only now and then',async()=>{
  const f=await stand();await f.form.toggle();f.run(CHANGE.lead+CHANGE.takes+.2);const seen=new Map();let n=0;
  for(let i=0;i<180*10;i++){const now=f.form.update(.1,new PerspectiveCamera());seen.set(now.gesture,(seen.get(now.gesture)??0)+1);n++;}
  assert.ok(seen.get(null)/n>.55,JSON.stringify([...seen]));assert.ok(seen.has('menace'));assert.ok(seen.has('swipe')||seen.has('smash'));
});
