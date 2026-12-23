import test from 'node:test';
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {droidData} from './support/droid.js';
import * as THREE from 'three';
import {createDroid,DROID_EXPRESSIONS} from '../src/obs/droid-model.js';
import {createCabinToon} from '../src/obs/cabin-toon.js';
import {sampleDroidServicePose,droidLadderContact} from '../src/obs/droid-service.js';

function inventory(root){
  let triangles=0;const meshes=[];
  root.traverse(o=>{if(o.isMesh){meshes.push(o);triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
  return {meshes,triangles};
}

const points=name=>{const {position,vertices}=droidData.parts[name];return Array.from({length:vertices},(_,i)=>new THREE.Vector3().fromArray(position,i*3).multiplyScalar(1/32000));};

test('the head stays clear of the shoulders and breastplate while it turns, nods and hangs at the dock',()=>{
  const droid=createDroid({detail:'obs'}),head=points('head'),chest=points('chassis'),{index}=droidData.parts.chassis,top=new Map();
  const cell=(x,z)=>Math.round(x/.01)+','+Math.round(z/.01);
  // Height of the fixed body under the head. The gaiter and hoses round the neck give way.
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>chest[index[i+k]]);if(Math.max(a.y,b.y,c.y)>.515||Math.max(a.y,b.y,c.y)<.38)continue;
    for(let u=0;u<=1;u+=.1)for(let v=0;u+v<=1.0001;v+=.1){
      const p=a.clone().multiplyScalar(1-u-v).addScaledVector(b,u).addScaledVector(c,v),key=cell(p.x,p.z);top.set(key,Math.max(top.get(key)??-9,p.y));
    }
  }
  const m=new THREE.Matrix4(),p=new THREE.Vector3();
  try{
    for(const mode of ['idle','walk','carry','charging','wake','service'])for(let i=0;i<=30;i++)for(const pose of mode==='service'?[-.20,0,.22,.40,.63].map(nod=>({nod})):[{}]){
      droid.update(i*2,mode,pose);m.copy(droid.chassis.matrixWorld).invert().multiply(droid.head.matrixWorld);
      for(const q of head){
        p.copy(q).applyMatrix4(m);if(Math.hypot(p.x,p.z+.02)<.05)continue;
        const height=top.get(cell(p.x,p.z));if(height!==undefined)assert.ok(p.y-height>.012,`${mode} at ${i*2}s: ${((p.y-height)*1000).toFixed(0)} mm over the body`);
      }
    }
  }finally{droid.dispose();}
});

test('the head is in proportion: a good quarter smaller than the first one, and under a ninth of the height with its hood',()=>{
  const first=createDroid(),droid=createDroid({detail:'obs'});
  try{
    const old=new THREE.Box3().setFromObject(first.head).getSize(new THREE.Vector3());
    // The stub aerial is not part of the head's bulk.
    const now=new THREE.Box3().setFromPoints(points('head').filter(p=>!(p.x>.045&&p.z<-.06&&p.y>.05))).getSize(new THREE.Vector3());
    assert.ok(now.x<old.x*.74&&now.y<old.y*.80&&now.z<old.z*.86,[now,old].map(v=>v.toArray().map(x=>x.toFixed(3))).join(' / '));
    droid.update(0,'idle');const height=new THREE.Box3().setFromObject(droid.skin.mesh,true).max.y;
    assert.ok(now.x/height<.12,'narrow enough for its shoulders');
  }finally{first.dispose();droid.dispose();}
});

test('the guarded body is one skin beside one face image and one battery image, within its budget',()=>{
  const droid=createDroid({detail:'obs',balanceRotor:true});
  const first=createDroid();assert.equal(first.skin,null);assert.equal(first.root.userData.droidDetail,'study','the first body stays the default for the comparison page');first.dispose();
  try{
    assert.equal(droid.root.userData.droidDetail,'obs');
    const {meshes,triangles}=inventory(droid.root),visible=[];droid.root.traverseVisible(o=>{if(o.isMesh)visible.push(o);});
    assert.ok(triangles<100000,`${triangles} triangles`);
    assert.equal(visible.length,3);assert.equal(visible.filter(o=>o.isSkinnedMesh).length,1);assert.ok(visible.every(o=>!o.material.transparent));
    const face=visible.find(o=>o.name==='OBS droid / nixie expression image');assert.equal(face.geometry.attributes.position.count,4);assert.equal(face.material.map.image.width,1024);
    for(const o of meshes)for(const name of ['position','normal','uv'])for(const v of o.geometry.attributes[name].array)assert.ok(Number.isFinite(v));
    const files=['droid.bin','droid-colour.webp','droid-normal.webp','droid-orm.webp'].map(name=>statSync(new URL('../public/assets/obs/droid/'+name,import.meta.url)).size);
    assert.ok(files.reduce((a,b)=>a+b)<3.2e6,'the download stays small');
    const box=new THREE.Box3().setFromObject(droid.skin.mesh,true);assert.ok(box.min.y>=-.001&&box.max.y<1.8);
  }finally{droid.dispose();}
});

test('a pointer finds the droid wherever it stands, without posing its whole skin',()=>{
  const droid=createDroid({detail:'obs',balanceRotor:true}),{mesh}=droid.skin,position=mesh.geometry.attributes.position,p=new THREE.Vector3(),eye=new THREE.Vector3(1.5,2.2,9),ray=new THREE.Raycaster();
  const hit=point=>{ray.set(eye,point.clone().sub(eye).normalize());return ray.intersectObject(droid.root,true).find(h=>h.object===mesh);};
  try{
    for(const [mode,time]of [['idle',0],['walk',1.2],['carry',2],['charging',0]]){
      droid.update(time,mode);droid.root.position.x+=3;droid.root.rotation.y+=.7;droid.root.updateMatrixWorld(true);
      const {x,z}=droid.root.position;let vertices=0;const read=mesh.getVertexPosition;mesh.getVertexPosition=function(...a){vertices++;return read.apply(this,a);};
      for(let i=0;i<position.count;i+=977){
        read.call(mesh,i,p).applyMatrix4(mesh.matrixWorld);const found=hit(p);
        assert.ok(found&&found.distance<=eye.distanceTo(p)+.001,`${mode}: a visible point is not found`);
        assert.ok(found.point.distanceTo(new THREE.Vector3(x,found.point.y,z))<.9);
      }
      for(const dx of [-.62,.62])assert.equal(hit(new THREE.Vector3(x+dx,1.2,z)),undefined,`${mode}: found beside itself`);
      assert.equal(hit(new THREE.Vector3(x,2,z)),undefined,`${mode}: found above itself`);
      assert.equal(vertices,0,'no vertex is posed for a pointer');delete mesh.getVertexPosition;
    }
  }finally{droid.dispose();}
});

test('mirrored limbs keep their faces outward and every ram stays closed over the household jobs',()=>{
  const droid=createDroid({detail:'obs'}),{position,normal}=droid.skin.mesh.geometry.attributes,{index}=droid.skin.mesh.geometry;
  const v=[0,1,2].map(()=>new THREE.Vector3()),n=new THREE.Vector3(),m=new THREE.Vector3();let inward=0;
  for(let i=0;i<index.count;i+=3){
    v.forEach((p,k)=>p.fromBufferAttribute(position,index.getX(i+k)));n.set(0,0,0);for(let k=0;k<3;k++)n.add(m.fromBufferAttribute(normal,index.getX(i+k)));
    const face=v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));if(face.length()>2e-7&&face.dot(n)<-.6*face.length())inward++;
  }
  assert.ok(inward<=20,`${inward} faces turned inward`);
  try{
    for(const action of ['cargo-pick','laundry-load','food-pour','cook-stir','harvest','scrub-shower','waste-insert'])for(let age=0;age<=6;age+=.25){
      droid.update(age,'service',sampleDroidServicePose({action,age,duration:6,rest:0,cargoIndex:0,harvestRow:0,wasteKind:'scraps'}));
      for(const {a,b,barrelLength,rodLength,shaft,housing}of droid.actuators){
        const length=a.getWorldPosition(new THREE.Vector3()).distanceTo(b.getWorldPosition(new THREE.Vector3()));
        assert.ok(barrelLength*housing.scale.y+rodLength*shaft.scale.y>=length-1e-6,`${action}: the rod has left its barrel`);
        assert.ok(shaft.scale.y<1.15&&housing.scale.y>.7,`${action}: a ram is stretched or squeezed (${shaft.scale.y.toFixed(2)}, ${housing.scale.y.toFixed(2)})`);
      }
    }
    // Stepping on and off the ladder reaches furthest: a few frames may stretch a rod, never far.
    let long=0,frames=0;
    for(const [from,to]of [[0,3.392],[3.392,6.784],[6.784,3.392],[3.392,0]])for(let u=0;u<=1.0001;u+=.005){
      const y=from+(to-from)*u;droid.update(u,'service',sampleDroidServicePose({y,climb:{from,to},age:10,duration:100,rest:0}));frames++;
      const most=Math.max(...droid.actuators.map(r=>r.shaft.scale.y));if(most>1.15)long++;
      assert.ok(most<1.5&&droid.actuators.every(r=>r.housing.scale.y>.7),`ladder ${from}-${to} at ${y.toFixed(2)}: ${most.toFixed(2)}`);
    }
    assert.ok(long<frames*.05,`${long} of ${frames} ladder frames stretch a rod`);
  }finally{droid.dispose();}
});

test('all bitmap expressions swap UVs without reallocating textures or geometry; charging turns them off',()=>{
  const droid=createDroid({detail:'obs'}),face=droid.root.getObjectByName('OBS droid / nixie expression image');
  try{
    const geometry=face.geometry,map=face.material.map,seen=new Set();
    for(const expression of Object.keys(DROID_EXPRESSIONS)){
      assert.equal(droid.face.setExpression(expression),true);droid.update(1.16,'walk');
      assert.equal(droid.face.expression,expression);assert.equal(face.geometry,geometry);assert.equal(face.material.map,map);
      const uv=geometry.attributes.uv.array;assert.ok([...uv].every(x=>x>=0&&x<=1));seen.add([...uv].join(','));
    }
    assert.equal(seen.size,Object.keys(DROID_EXPRESSIONS).length);assert.equal(droid.face.setExpression('missing'),false);
    droid.update(0,'charging');assert.equal(face.visible,false);droid.update(0,'idle');assert.equal(face.visible,true);
  }finally{droid.dispose();}
});

test('lightweight joints retain the existing motions, grip targets and rigid geometry after root transforms',()=>{
  const low=createDroid({detail:'obs'}),detailed=createDroid();
  const mesh=low.skin.mesh,{bones,boneInverses}=mesh.skeleton,position=mesh.geometry.attributes.position,skinIndex=mesh.geometry.attributes.skinIndex,skinWeight=mesh.geometry.attributes.skinWeight;
  const vertices=new Map();
  for(let i=0;i<position.count;i++){
    assert.deepEqual([skinWeight.getX(i),skinWeight.getY(i),skinWeight.getZ(i),skinWeight.getW(i)],[1,0,0,0]);
    const index=skinIndex.getX(i);
    if(!vertices.has(index))vertices.set(index,{vertex:i,local:new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix).applyMatrix4(boneInverses[index])});
  }
  try{
    for(const mode of ['idle','walk','carry','charging','climb'])for(const time of [0,.19,.7,1.16,3.7,9,0]){
      const y=.75+time*.16,p=mode==='climb'?sampleDroidServicePose({y,climb:{from:0,to:6.784},age:10,duration:100,rest:0}):{};
      const a=low.update(time,mode==='climb'?'service':mode,p),b=detailed.update(time,mode==='climb'?'service':mode,p);
      for(let i=0;i<2;i++){
        for(const key of ['shoulder','elbow','wrist'])assert.ok(a.hands[i][key].distanceTo(b.hands[i][key])<1e-8);
        for(const key of ['hip','knee','hock','local'])assert.ok(a.feet[i][key].distanceTo(b.feet[i][key])<1e-8);
      }
      low.root.position.set(2,mode==='climb'?y:.3,-1);low.root.rotation.y=Math.PI;low.root.updateMatrixWorld(true);
      for(const [bone,{vertex,local}]of vertices){
        const rendered=mesh.getVertexPosition(vertex,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
        const expected=local.clone().applyMatrix4(bones[bone].matrixWorld);
        assert.ok(rendered.distanceTo(expected)<1e-6,`${mode}: visible part must follow its joint`);
      }
      if(mode==='climb')for(const arm of low.arms){
        const contact=droidLadderContact(y,arm.side,true),grip=arm.palm.ladderGrip.getWorldPosition(new THREE.Vector3());
        if(contact.held)assert.ok(Math.abs(grip.y-(.12+contact.rung*.28))<1e-6,'hand stays on the fixed rung');
      }
    }
  }finally{low.dispose();detailed.dispose();}
});

test('the lightweight outline shares the animated skeleton and releases only its own resources',()=>{
  const droid=createDroid({detail:'obs'}),geometry=droid.skin.mesh.geometry;
  const room=new THREE.Group(),actor=new THREE.Group(),fixture=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial());
  actor.add(droid.root);room.add(actor,fixture);
  const effect=createCabinToon([room]);
  try{
    effect.setStyle('cartoon');effect.update(800,600,2,10);
    const shell=droid.root.children.find(o=>o.name==='Cabin toon outline');assert.ok(shell?.isSkinnedMesh);assert.equal(shell.skeleton,droid.skin.skeleton);assert.equal(shell.geometry,geometry);
    const fixtureShell=room.children.find(o=>o.name==='Cabin toon outline');
    assert.equal(shell.material.uniforms.width.value,1.2);assert.equal(fixtureShell.material.uniforms.width.value,1);
    droid.update(1.16,'walk');droid.root.updateMatrixWorld(true);
    for(const i of [0,900,4500])assert.ok(shell.getVertexPosition(i,new THREE.Vector3()).distanceTo(droid.skin.mesh.getVertexPosition(i,new THREE.Vector3()))<1e-8);
    effect.setStyle('flat');assert.equal(shell.visible,false);effect.setStyle('cartoon');effect.update(1200,900,10,10);
    assert.equal(shell.visible,true,'the droid keeps its character outline at full view');assert.equal(shell.material.uniforms.width.value,1.2);
    assert.deepEqual(shell.material.uniforms.viewport.value.toArray(),[1200,900]);assert.equal(fixtureShell.visible,false,'the cabin still fades to zero at full view');
    effect.setStyle('current');assert.equal(shell.visible,false);
    let disposed=false,inkDisposed=false;geometry.addEventListener('dispose',()=>disposed=true);shell.material.addEventListener('dispose',()=>inkDisposed=true);
    effect.dispose();assert.equal(disposed,false);assert.equal(inkDisposed,true);assert.equal(shell.parent,null);
  }finally{droid.dispose();fixture.geometry.dispose();fixture.material.dispose();}
});
