// What he does on the lounge sofa, drawn as the cabin draws it (view.js): the pose, and the net that takes up jumps after it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group,MathUtils,MeshStandardMaterial,Vector3} from 'three';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {createMilo,animateMilo} from '../src/obs/characters.js';
import {MiloPoseBlend} from '../src/obs/milo-pose-blend.js';
import {applyLoungeEntry,LOUNGE_ENTRY_SECONDS} from '../src/obs/lounge-exit.js';
import {spinePoint} from '../src/obs/milo-spine.js';
import {NECK_Y,SHOULDER} from '../src/obs/figure-size.js';
import {createLoungeStudyActors,applyLoungeStudy,LOUNGE_STUDY_ITEMS} from '../studies/milo/lounge-model.js';
import {legExcess} from './support/legs.js';

await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));
const FRAME=1/60,TAKE=LOUNGE_ENTRY_SECONDS,STAND=TAKE+11,materials=new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()});
function setup(){const actors=createLoungeStudyActors(materials,new Group());new Group().add(actors.milo,actors.furniture);return actors;}
const seated=(more={})=>({moving:false,climbing:false,facing:1,dt:FRAME,time:0,action:'lounge',actionTime:5,actionDuration:40,...more});

// Where the skin of his trunk ends at the neck, and where his head sits on it; and the same at the shoulders, which go by the chest.
function tornNeck(root){
  const {spineCurve,head,chest}=root.userData,seat=new Vector3(0,-.030,.009).applyQuaternion(head.quaternion).add(head.position);
  const collar=spineCurve?spinePoint(NECK_Y,0,spineCurve.lean,spineCurve.curl).point:new Vector3(0,NECK_Y,0).applyQuaternion(chest.quaternion).add(chest.position);
  return collar.distanceTo(seat);
}
function tornShoulders({userData:{spineCurve,chest}}){
  if(!spineCurve)return 0;
  return spinePoint(SHOULDER.y,0,spineCurve.lean,spineCurve.curl).point.distanceTo(new Vector3(0,SHOULDER.y,0).applyQuaternion(chest.quaternion).add(chest.position));
}

test('sitting or at work he takes no notice of who goes by: only on his way does he face along the aisle and wait',()=>{
  const root=createMilo(materials);new Group().add(root);
  for(const leisure of ['cat','tablet','music'])for(const walkYaw of [-Math.PI/2,Math.PI/2]){
    root.rotation.y=.15;
    for(let i=0;i<90;i++)animateMilo(root,seated({leisure,waiting:true,walkYaw,time:i*FRAME}));
    assert.ok(Math.abs(root.rotation.y-.15)<1e-9,`${leisure}: turned ${MathUtils.radToDeg(root.rotation.y-.15).toFixed(0)} degrees on the seat`);
  }
  root.rotation.y=Math.PI;
  for(let i=0;i<90;i++)animateMilo(root,seated({action:'plant',waiting:true,walkYaw:Math.PI/2,time:i*FRAME}));
  assert.ok(Math.abs(root.rotation.y-Math.PI)<1e-9,'turned away from the shelf he works at');
  for(let i=0;i<150;i++)animateMilo(root,seated({action:null,moving:true,waiting:true,walkYaw:Math.PI/2,time:i*FRAME}));
  assert.ok(Math.abs(root.rotation.y-Math.PI/2)<1e-6,'held on his way he still faces along it');
});

test('he turns to the seat the short way, however often he has been round before',()=>{
  const root=createMilo(materials);new Group().add(root);
  for(const turns of [-2,-1,0,1,3]){
    let before=null,most=0;
    for(let age=0;age<=1;age+=FRAME){
      applyLoungeEntry(root,{age,startYaw:1.03+turns*2*Math.PI});
      if(before!==null)most=Math.max(most,Math.abs(root.rotation.y-before)/FRAME);before=root.rotation.y;
    }
    assert.ok(most<3.5,`${turns} times round: ${most.toFixed(1)} rad/s`);
  }
});

test('reaching for his things and putting them back is no jump: he is never held back in it, and his neck stays on his trunk',()=>{
  for(const item of Object.keys(LOUNGE_STUDY_ITEMS)){
    const actors=setup(),blend=new MiloPoseBlend(actors.milo);let torn=0;
    for(let time=TAKE-.1;time<STAND+.5;time+=FRAME){
      applyLoungeStudy(actors,item,time);
      assert.equal(blend.apply(FRAME),false,`${item}: taken for a jump at ${time.toFixed(2)} s`);
      torn=Math.max(torn,tornNeck(actors.milo));
    }
    // (nodding to the music he pushes his head forward by some 3 cm: milo-neck.js)
    assert.ok(torn<(item==='music'?.035:.02),`${item}: ${(torn*1000).toFixed(0)} mm between neck and trunk`);
  }
});

test('where a jump is taken up while he is bent over the table, the bend of his back goes with the rest of him',()=>{
  const actors=setup(),{milo}=actors,blend=new MiloPoseBlend(milo);
  for(const [from,to]of [[TAKE+.1,TAKE+1.3],[TAKE+1.3,TAKE+4],[TAKE+1.3,TAKE-.05]]){
    blend.reset();for(let i=0;i<4;i++){applyLoungeStudy(actors,'cat',from+i*1e-4);blend.apply(FRAME);}
    let taken=false,torn=0;
    for(let i=0;i<60;i++){applyLoungeStudy(actors,'cat',to+i*1e-4);taken=blend.apply(FRAME)||taken;torn=Math.max(torn,tornNeck(milo),tornShoulders(milo));}
    assert.ok(taken,'the jump is seen');
    assert.ok(torn<.10,`from ${from} to ${to}: ${(torn*1000).toFixed(0)} mm between neck or shoulders and trunk`);
  }
});

test('his feet stay where they stand as he slides forward on the seat, his legs within what legs can do',()=>{
  for(const item of Object.keys(LOUNGE_STUDY_ITEMS)){
    const actors=setup(),{milo}=actors,toe=({boot})=>boot.localToWorld(new Vector3(0,-.107,.175));let stood=null,before=null;
    for(let time=TAKE+FRAME;time<STAND-FRAME;time+=FRAME){
      applyLoungeStudy(actors,item,time);
      const {legs}=milo.userData,at=legs.map(toe);stood??=at;
      const joints=legs.flatMap(l=>[l.leg,l.knee,l.boot]).map(j=>j.quaternion.clone());
      legs.forEach((leg,i)=>{
        const where=`${item} at ${time.toFixed(2)} s`;
        assert.ok(at[i].distanceTo(stood[i])<.012,`${where}: a foot slid ${(at[i].distanceTo(stood[i])*1000).toFixed(0)} mm`);
        for(const p of [[-.04,-.09],[.04,-.09],[-.055,.105],[.055,.105],[0,.183]])assert.ok(leg.boot.localToWorld(new Vector3(p[0],-.107,p[1])).y>-.001,`${where}: a sole in the floor`);
        for(const [joint,over]of Object.entries(legExcess(leg)))assert.ok(over<.5,`${where}: ${joint} ${over.toFixed(1)} degrees past its range`);
      });
      if(before)joints.forEach((q,i)=>assert.ok(q.angleTo(before[i])/FRAME<4,`${item} at ${time.toFixed(2)} s: a leg jerks`));before=joints;
    }
  }
});

test('a screen quicker or less even than the cabin draws some moments twice: that is no jump either',async()=>{
  const actors=setup(),blend=new MiloPoseBlend(actors.milo);
  for(const steps of [[0,1],[1,0,2],[0,0,1]]){
    blend.reset();let time=TAKE-.1;
    for(let i=0;time<TAKE+4;i++){
      const on=steps[i%steps.length];time+=on*FRAME;applyLoungeStudy(actors,'cat',time);
      assert.equal(blend.apply(on*FRAME),false,`taken for a jump at ${time.toFixed(2)} s, the cabin going ${steps} steps a picture`);
    }
  }
  // (so both men are to be given the time the cabin went on by, not the screen's own)
  for(const [file,call]of [['view.js','miloPoseBlend.apply(paused?0:passed,'],['curtis-view.js','poseBlend.apply(passed,']])
    assert.ok((await readFile(new URL('../src/obs/'+file,import.meta.url),'utf8')).includes(call),file);
});

test('on his feet, on his way to the seat, nothing moves the feet he has placed',()=>{
  const legs=leisure=>{
    const root=createMilo(materials);new Group().add(root);
    return Array.from({length:60},(_,i)=>{animateMilo(root,seated({leisure,loungeEntry:{age:i*FRAME,startYaw:1.5},actionTime:0,time:i*FRAME}));return root.userData.legs.flatMap(l=>[l.leg,l.knee,l.boot]).map(j=>j.quaternion.clone());});
  };
  const plain=legs(null);legs('cat').forEach((frame,i)=>frame.forEach((q,j)=>assert.ok(q.angleTo(plain[i][j])<1e-6,`${(i*FRAME).toFixed(2)} s`)));
});
