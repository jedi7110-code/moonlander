// The creature exactly as the cabin loads it, minus the images: Node measures
// the real skinned surface against the deck, the ceiling and the props.
import {readFile} from 'node:fs/promises';
import {Matrix4,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dressCreature} from '../src/obs/creature-model.js';
import {CreatureActor,SCALE} from '../src/obs/creature-motion.js';
import {parseMatch} from '../src/obs/creature-match.js';

export async function loadActor(){
  const file=await readFile(new URL('../public/assets/obs/creature/creature.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  const places=await readFile(new URL('../public/assets/obs/creature/from-curtis.bin',import.meta.url));
  return new CreatureActor(Object.assign(dressCreature(gltf.scene),{data:{match:parseMatch(places.buffer.slice(places.byteOffset,places.byteOffset+places.byteLength))}}));
}

// Every nth skinned vertex, in carrier metres, with the bone that owns it.
export function surface(actor,{step=1,mesh=actor.creature.body}={}){
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes,{bones}=mesh.skeleton;
  actor.group.updateMatrixWorld(true);mesh.skeleton.update();
  const inverse=actor.group.matrixWorld.clone().invert(),matrix=new Matrix4(),points=[],p=new Vector3(),q=new Vector3();
  const palette=bones.map((b,i)=>matrix.clone().multiplyMatrices(b.matrixWorld,mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix).premultiply(mesh.bindMatrixInverse).premultiply(mesh.matrixWorld).premultiply(inverse));
  for(let i=0;i<position.count;i+=step){
    p.fromBufferAttribute(position,i);const out=new Vector3();let best=0,bone='';
    for(let k=0;k<4;k++){
      const w=skinWeight.getComponent(i,k);if(!w)continue;
      const j=skinIndex.getComponent(i,k);out.addScaledVector(q.copy(p).applyMatrix4(palette[j]),w);
      if(w>best){best=w;bone=bones[j].name;}
    }
    out.bone=bone;points.push(out);
  }
  return points;
}
export {SCALE};
