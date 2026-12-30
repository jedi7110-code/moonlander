// Curtis and what he becomes in one pose, joint on joint: the first half of making `from-curtis.bin`.
//   node studies/curtis-creature/human-state.mjs WORK
// Writes the points of both skins, in the sculpt's own space, for from-curtis.py.
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {mkdirSync,writeFileSync} from 'node:fs';
import {Group,MeshStandardMaterial,Vector3,Matrix4,Matrix3} from 'three';
import {loadActor} from '../../tests/creature-rig.js';
import {flat} from '../../src/obs/creature-match.js';
import {crewHead} from '../../tests/support/head.js';
import {wearClothes} from '../../tests/support/clothes.js';
import {createMilo} from '../../src/obs/characters.js';
import {loadMiloBody} from '../../src/obs/milo-body.js';
import {setFigureHeight} from '../../src/obs/figure-scale.js';
import {HEIGHT} from '../../src/obs/figure-size.js';

const OUT=process.argv[2];mkdirSync(OUT,{recursive:true});
const hook=registerHooks({resolve(id,context,next){return next(id,id==='three'||id.startsWith('three/')?{...context,parentURL:import.meta.url}:context);}});
const {createCurtisChange}=await import('../../src/obs/creature-change.js').finally(()=>hook.deregister());
const bytes=await readFile(new URL('../../public/assets/obs/milo/body.json',import.meta.url));
await loadMiloBody('data:application/json;base64,'+bytes.toString('base64'));wearClothes();
const root=createMilo(new Proxy({},{get:(o,k)=>o[k]??=new MeshStandardMaterial()}),crewHead('curtis'),{wear:{shirt:'#fff',trousers:'#678',boots:'black',openShirt:null},build:{lean:true,palms:0}});
setFigureHeight(root,HEIGHT.curtis);
const actor=await loadActor(),carrier=new Group();carrier.add(root,actor.group);carrier.updateMatrixWorld(true);
const change=createCurtisChange(root,actor),c=actor.creature;
// Standing, the arms a little away from him, before anything has begun to change.
change.stand();
const into=c.group.matrixWorld.clone().invert(),save=(name,a)=>writeFileSync(`${OUT}/${name}.bin`,Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const info={bones:c.body.skeleton.bones.map(b=>b.name),meshes:{}};
// ---- his skin
const {bodySkin,head}=root.userData,face=head.userData.face,p=new Vector3(),n=new Vector3();
{
  const g=bodySkin.geometry,count=g.attributes.position.count,P=new Float32Array(count*3),main=new Uint16Array(count),{skinIndex,skinWeight}=g.attributes;
  bodySkin.updateWorldMatrix(true,false);bodySkin.skeleton.update();const m=into.clone().multiply(bodySkin.matrixWorld);
  for(let i=0;i<count;i++){bodySkin.getVertexPosition(i,p).applyMatrix4(m);P.set([p.x,p.y,p.z],i*3);let b=0;for(let k=1;k<4;k++)if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,b))b=k;main[i]=skinIndex.getComponent(i,b);}
  save('body-position',P);save('body-main',main);save('body-rest',Float32Array.from(g.attributes.position.array));save('body-index',Uint32Array.from((bodySkin.userData.wholeBody??g.index).array));
  info.body={count,bones:bodySkin.skeleton.bones.map(b=>b.name)};
}
{
  const g=face.geometry,count=g.attributes.position.count,P=new Float32Array(count*3);face.updateWorldMatrix(true,false);const m=into.clone().multiply(face.matrixWorld);
  // (his eyes shut: that is how it takes him)
  const blink=g.morphAttributes.position[0].array;
  for(let i=0;i<count;i++){p.fromBufferAttribute(g.attributes.position,i);p.x+=blink[i*3];p.y+=blink[i*3+1];p.z+=blink[i*3+2];p.applyMatrix4(m);P.set([p.x,p.y,p.z],i*3);}
  save('head-position',P);save('head-rest',Float32Array.from(g.attributes.position.array));save('head-index',Uint32Array.from(g.index.array));save('head-uv',Float32Array.from(g.attributes.uv.array));
  info.head={count,matrix:m.toArray(),eyes:head.userData.eyes.map(e=>e.getWorldPosition(new Vector3()).applyMatrix4(into).toArray())};
}
// ---- the hide, on his joints
{
  const g=c.body.geometry,rest=flat(g.attributes.position),B=flat(g.attributes.skinIndex),V=flat(g.attributes.skinWeight),count=rest.length/3,P=new Float32Array(count*3),q=new Vector3();
  const M=c.body.skeleton.bones.map(b=>c.matrix(b.name).clone());
  for(let i=0;i<count;i++){p.set(0,0,0);for(let k=0;k<4;k++){const w=V[i*4+k];if(w)p.addScaledVector(q.fromArray(rest,i*3).applyMatrix4(M[B[i*4+k]]),w);}P.set([p.x,p.y,p.z],i*3);}
  save('hide-position',P);save('hide-rest',rest);save('hide-normal',flat(g.attributes.normal));save('hide-index',Uint32Array.from(g.index.array));save('hide-bones',Uint16Array.from(B));save('hide-weights',V);
  info.hide={count};
}
// The place of a point of the face scan on his own head, in the sculpt's space.
info.scan=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(a=>head.localToWorld(change.onHim(new Vector3(...a))).applyMatrix4(into).toArray());
info.fingers=change.fingers;
writeFileSync(`${OUT}/state.json`,JSON.stringify(info));console.log('body',info.body.count,'head',info.head.count,'hide',info.hide.count,'scale',root.scale.x);
