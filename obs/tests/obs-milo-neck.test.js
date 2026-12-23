import {character,MILO_MOTIONS} from './support/arm-motions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group,Mesh,MeshStandardMaterial,Vector3,Quaternion,Box3,MathUtils} from 'three';
import {crewHead} from './support/head.js';
import {loadMiloBody} from '../src/obs/milo-body.js';
import {animateMilo} from '../src/obs/characters.js';
import {createMiloToon} from '../src/obs/milo-toon.js';
import {createLoungeStudyActors,applyLoungeStudy} from '../studies/milo/lounge-model.js';
import {HeadLookRig} from '../src/obs/first-person-look.js';
import {updateMiloNeck} from '../src/obs/milo-neck.js';

await loadMiloBody('data:application/json;base64,'+(await readFile(new URL('../public/assets/obs/milo/body.json',import.meta.url))).toString('base64'));
function setup(){
  const material=new MeshStandardMaterial(),head=crewHead();
  const actors=createLoungeStudyActors(new Proxy({},{get:()=>material}),head);new Group().add(actors.milo,actors.furniture);return actors;
}

test('first-person looking anchors the standing neck to its collar and restores the normal animation',()=>{
  const {milo}=setup(),{body,head,spine,neckProtraction:fit}=milo.userData;
  animateMilo(milo,{time:0,moving:false});
  const rig=new HeadLookRig(head,body,new Vector3(0,1.69,2.55),{neckAnchor:new Vector3(0,-.03,.009)});
  const samples=fit.vertices.filter(v=>fit.restPosition[v.i*3+1]<=-1.35).filter((_,i)=>i%17===0);
  assert.ok(samples.length>5);
  for(const [yaw,pitch]of [[1.3,.7],[-1.3,-.87],[0,0]]){
    rig.restore();animateMilo(milo,{time:0,moving:false});rig.apply(yaw,pitch);updateMiloNeck(milo,{attached:true});milo.updateMatrixWorld(true);
    for(const {i,spineMix}of samples){
      const bind=new Vector3().fromArray(fit.restPosition,i*3).applyMatrix4(fit.restMatrix);
      const expected=bind.clone().applyMatrix4(spine.drivers.at(-2).matrix).lerp(bind.clone().applyMatrix4(spine.drivers.at(-1).matrix),spineMix);
      const actual=body.worldToLocal(fit.mesh.getVertexPosition(i,new Vector3()).applyMatrix4(fit.mesh.matrixWorld));
      assert.ok(actual.distanceTo(expected)<1e-7,'POV neck stays attached at the largest look angles');
    }
  }
  rig.restore();animateMilo(milo,{time:0,moving:false});
  assert.deepEqual(fit.mesh.geometry.attributes.position.array,fit.restPosition);
  assert.deepEqual(fit.mesh.geometry.attributes.normal.array,fit.restNormal);
});

test('after lifting, Milo follows the moving rod tip from the actual eyes with an anchored, continuous neck',()=>{
  const actors=setup(),{head}=actors.milo.userData,toy=actors.furniture.userData.loungeProps.toy;
  const eyes=[];head.traverse(mesh=>{if(mesh.name==='Fitted Milo eye surface')eyes.push(mesh);});
  const eyePosition=()=>eyes.reduce((sum,eye)=>sum.add(eye.localToWorld(new Vector3().fromBufferAttribute(eye.geometry.attributes.position,0))),new Vector3()).multiplyScalar(1/eyes.length);
  let previous=null,first=null,maxTurn=0;
  for(let frame=0;frame<=11*60;frame++){
    const time=8+frame/60;applyLoungeStudy(actors,'cat',time);
    const rotation=head.getWorldQuaternion(new Quaternion());
    if(previous)assert.ok(rotation.angleTo(previous)<MathUtils.degToRad(8),`gaze jumps at ${time}`);
    previous=rotation;
    if(time<11.1||time>15.6)continue;
    const target=toy.localToWorld(new Vector3(.38,.008,0)),direction=target.sub(eyePosition()).normalize();
    const forward=new Vector3(0,0,1).applyQuaternion(rotation);
    assert.ok(forward.angleTo(direction)<MathUtils.degToRad(2),`eyes miss the rod tip at ${time}`);
    first??=rotation.clone();maxTurn=Math.max(maxTurn,first.angleTo(rotation));
  }
  assert.ok(maxTurn>MathUtils.degToRad(5),'the head follows the swing instead of holding one fixed pose');
  applyLoungeStudy(actors,'cat',13.45);const reference=head.quaternion.clone();
  applyLoungeStudy(actors,'cat',9.3);applyLoungeStudy(actors,'cat',13.45);
  assert.ok(head.quaternion.angleTo(reference)<1e-7,'backward scrubbing reproduces the gaze');
});

test('the lower neck follows the shirt collar throughout the deep cat-teaser reach',()=>{
  const actors=setup(),{body,head,spine,neckProtraction:fit}=actors.milo.userData,mesh=fit.mesh;
  const samples=[];
  for(let i=0;i<fit.restPosition.length/3;i++)if(fit.restPosition[i*3+1]<=-1.35)samples.push(i);
  assert.ok(samples.length>40,`${samples.length} points at the collar`);
  for(const item of ['cat','tablet','music'])for(const time of [8,8.8,9.05,9.3,10.21,12.57,15.4,17.6,18.9]){
    applyLoungeStudy(actors,item,time);
    const top=spine.drivers.at(-1),lower=spine.drivers.at(-2);
    for(const i of samples){
      const bind=new Vector3().fromArray(fit.restPosition,i*3).applyMatrix4(fit.restMatrix);
      const blend=MathUtils.clamp((bind.y-spine.levels.at(-2))/(spine.levels.at(-1)-spine.levels.at(-2)),0,1);
      const attached=bind.clone().applyMatrix4(lower.matrix).lerp(bind.clone().applyMatrix4(top.matrix),blend);
      const actual=body.worldToLocal(mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
      assert.ok(actual.distanceTo(attached)<5e-4,`${item} neck leaves its collar at ${time}`);
      const normal=new Vector3().fromBufferAttribute(mesh.geometry.attributes.normal,i);
      assert.ok(Math.abs(normal.length()-1)<1e-4,'bent neck normals remain finite and normalized');
    }
    assert.ok(top.rotation.x-head.rotation.x<=.550001,'deep reaches do not hyperextend the neck to keep the face upright');
  }
});

test('neck bending preserves the face and tattoo coordinates, clears the table, and resets outside the lounge',()=>{
  const actors=setup(),{neckProtraction:fit}=actors.milo.userData,mesh=fit.mesh;
  const toon=createMiloToon(actors.milo),outline=mesh.parent.children.find(child=>child.name==='Milo toon outline');
  actors.furniture.updateMatrixWorld(true);const table=new Box3().setFromObject(actors.furniture.getObjectByName('Tabletop'));
  for(const time of [9.05,9.3,10.21,17.6]){
    applyLoungeStudy(actors,'cat',time);toon.update();
    const {position,headRestPosition}=mesh.geometry.attributes;
    assert.deepEqual(headRestPosition.array,fit.restPosition,'skin markings remain in the original scan coordinates');
    for(let i=0;i<position.count;i+=13){
      const rest=new Vector3().fromArray(fit.restPosition,i*3);
      if(rest.y>.7)assert.ok(new Vector3().fromBufferAttribute(position,i).distanceTo(rest)<1e-8,'face stays rigid');
      const point=mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
      if(point.x>table.min.x&&point.x<table.max.x&&point.z>table.min.z&&point.z<table.max.z)assert.ok(point.y>table.max.y,'head stays above the tabletop');
      assert.ok(outline.getVertexPosition(i,new Vector3()).applyMatrix4(outline.matrixWorld).distanceTo(point)<1e-7,'outline follows the connected neck');
    }
  }
  // Upright and looking straight ahead he has the neck as it was modelled.
  animateMilo(actors.milo,{moving:false,time:0,facing:1});
  assert.deepEqual(mesh.geometry.attributes.position.array,fit.restPosition);
  assert.deepEqual(mesh.geometry.attributes.normal.array,fit.restNormal);
  toon.dispose();
});

test('turning toward the rod keeps the neck cross-sections rounded instead of collapsing into a thin crease',()=>{
  const actors=setup(),{neckProtraction:fit}=actors.milo.userData,rest=fit.restPosition;
  const a=new Vector3(),b=new Vector3(),across=[];
  // The two sides of the neck, straight across, at heights from the collar to under the ears.
  for(let y=-.8;y<.35;y+=.1){
    let m=-1,n=-1;for(let i=0;i<rest.length/3;i++){if(Math.abs(rest[i*3+1]-y)>.03||rest[i*3+2]>.5)continue;if(m<0||rest[i*3]<rest[m*3])m=i;if(n<0||rest[i*3]>rest[n*3])n=i;}
    if(m>=0)across.push({m,n,length:a.fromArray(rest,m*3).distanceTo(b.fromArray(rest,n*3))});
  }
  assert.ok(across.length>=10,'measure actual neck surface sections');
  for(const time of [9.3,10.02,10.5,11.1,13.45,16.27,17.5]){
    applyLoungeStudy(actors,'cat',time);
    const position=fit.mesh.geometry.attributes.position;
    for(const {m,n,length}of across){
      const ratio=a.fromBufferAttribute(position,m).distanceTo(b.fromBufferAttribute(position,n))/length;
      assert.ok(ratio>.90&&ratio<1.12,`neck pinches or bulges at ${time}: ${ratio}`);
    }
  }
});

test('however he turns his head, the root of the neck stays on the shoulders under the collar',()=>{
  const {milo}=setup(),{head,body,spine,neckProtraction:fit}=milo.userData,root=[];
  for(let i=0;i<fit.restPosition.length/3;i+=5)if(fit.restPosition[i*3+1]<-1.45)root.push([i,new Vector3().fromArray(fit.restPosition,i*3).applyMatrix4(fit.restMatrix)]);
  assert.ok(root.length>8);
  for(const turn of [[.45,0],[-.35,0],[0,.7],[.2,-.7]]){
    animateMilo(milo,{moving:false,time:0,facing:1});head.rotation.x=turn[0];head.rotation.y=turn[1];updateMiloNeck(milo);milo.updateMatrixWorld(true);
    for(const [i,bind]of root){
      const at=body.worldToLocal(fit.mesh.getVertexPosition(i,new Vector3()).applyMatrix4(fit.mesh.matrixWorld));
      assert.ok(at.distanceTo(bind.clone().applyMatrix4(spine.drivers.at(-1).matrix))<.004,`the neck lifts out of the collar with the head at ${turn}`);
    }
  }
});

test('on the stairs, on the ladder, at the counter, in talk and at the mirror the neck stays on the shoulders',()=>{
  for(const name of ['stairs, up','stairs, down','ladder, down to a well','harvest','grooming','conversation','lounge, getting up']){
    const root=character(),{body,neckProtraction:fit}=root.userData,base=[];
    for(let i=0;i<fit.restPosition.length/3;i+=9)if(fit.restPosition[i*3+1]<-1.35)base.push([i,new Vector3().fromArray(fit.restPosition,i*3).applyMatrix4(fit.restMatrix)]);
    let frame=0,worst=0;
    for(const t of MILO_MOTIONS[name](root,1/12)){
      if(frame++%3)continue;
      root.updateMatrixWorld(true);const top=root.userData.spine.drivers.at(-1).matrix;
      for(const [i,bind]of base)worst=Math.max(worst,body.worldToLocal(fit.mesh.getVertexPosition(i,new Vector3()).applyMatrix4(fit.mesh.matrixWorld)).distanceTo(bind.clone().applyMatrix4(top)));
      assert.ok(worst<.008,`${name}: the root of the neck is ${(worst*1000).toFixed(0)} mm off the shoulders at ${t.toFixed(1)} s`);
    }
    assert.ok(frame>10,name);
  }
});
